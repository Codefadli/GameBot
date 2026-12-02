// Uji integrasi: bundel game dengan STUB three (tanpa WebGL) lalu jalankan di Chromium headless via Playwright.
// Yang diuji: wiring modul, state machine, UI/DOM, input, simpan/muat, alur 4 area + boss + ending, disposal.
// Yang TIDAK diuji: rendering WebGL nyata, shader, FPS/memori GPU, `vite build`.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const tryReq = (n) => { try { return require(n); } catch { return require(require.resolve(n, { paths: [process.env.NODE_PATH || '/opt/npm-tools/node_modules', process.cwd()] })); } };
const esbuild = tryReq('esbuild');
const { chromium } = tryReq('playwright');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = resolve(root, 'tests/integration/.out'); mkdirSync(outDir, { recursive: true });
const stub = resolve(root, 'tests/integration/three-stub.js'), addons = resolve(root, 'tests/integration/addons-stub.js');

const bundle = await esbuild.build({
  entryPoints: [resolve(root, 'src/main.js')], bundle: true, format: 'iife', write: false, target: 'es2020',
  plugins: [{ name: 'three-stub', setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: stub }));
    b.onResolve({ filter: /^three\/addons\// }, () => ({ path: addons }));
  } }]
});
const js = bundle.outputFiles[0].text; writeFileSync(resolve(outDir, 'bundle.js'), js);
let html = readFileSync(resolve(root, 'index.html'), 'utf8');
const css = readFileSync(resolve(root, 'src/styles.css'), 'utf8');
html = html.replace(/<link rel="stylesheet"[^>]*>/, `<style>${css}</style>`).replace(/<script type="module"[^>]*><\/script>/, '<script src="/bundle.js"></script>');

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
async function newPage(viewport = { width: 1280, height: 720 }, opts = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: !!opts.touch, isMobile: !!opts.touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  await page.route('http://game.local/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/bundle.js') return r.fulfill({ contentType: 'text/javascript', body: js });
    return r.fulfill({ contentType: 'text/html', body: html });
  });
  return { ctx, page, errors };
}
const URL_ = 'http://game.local/?test=1';
const adv = (page, sec) => page.evaluate((s) => { const g = window.__game; const n = Math.round(s * 60); for (let i = 0; i < n; i++) g.tick(1 / 60); }, sec);
const st = (page) => page.evaluate(() => { const g = window.__game; return { state: g.state, level: g.levelIndex, hp: g.phys.hp, pos: { ...g.phys.pos }, seeds: g.level.seedsCollected, score: g.score, screen: g.ui.current }; });
async function skipDialogue(page, max = 40) {
  for (let i = 0; i < max; i++) {
    const s = await st(page);
    if (s.state !== 'DIALOGUE') return;
    await page.keyboard.press('Enter'); await adv(page, 0.2);
  }
}

try {
  /* 1. Boot & menu */
  let { ctx, page, errors } = await newPage();
  await page.goto(URL_);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 8000 }).catch(() => {});
  const booted = await page.evaluate(() => !!window.__game);
  check('Boot: game terbentuk tanpa error fatal', booted && errors.length === 0, errors.join(' | ').slice(0, 400));
  if (!booted) throw new Error('boot gagal: ' + errors.join('\n'));
  await adv(page, 1);
  check('Menu: layar judul aktif', (await st(page)).state === 'TITLE' && await page.locator('#screen-title.active').count() === 1);
  check('Menu: tombol Lanjutkan nonaktif/tersembunyi tanpa simpanan', await page.evaluate(() => { const b = document.getElementById('btn-continue'); return b.disabled || b.classList.contains('hidden') || getComputedStyle(b).display === 'none' || b.getAttribute('aria-disabled') === 'true'; }));
  for (const [btn, scr] of [['btn-open-controls', 'screen-controls'], ['btn-open-credits', 'screen-credits'], ['btn-areas', 'screen-areas'], ['btn-open-settings-title', 'screen-settings']]) {
    await page.click('#' + btn); await adv(page, 0.1);
    check(`Menu: ${btn} membuka ${scr}`, await page.locator(`#${scr}.active`).count() === 1);
    await page.evaluate(() => window.__game.ui.showScreen('screen-title'));
  }

  /* 2. Permainan baru + dialog */
  await page.click('#btn-new'); await adv(page, 0.2);
  check('New Game: masuk DIALOGUE', (await st(page)).state === 'DIALOGUE');
  await skipDialogue(page);
  let s = await st(page);
  check('New Game: dialog selesai → PLAYING di Area 1', s.state === 'PLAYING' && s.level === 0, JSON.stringify(s));

  /* 3. Gerak, lompat, kamera */
  const p0 = s.pos;
  await page.keyboard.down('KeyW'); await adv(page, 1.0); await page.keyboard.up('KeyW');
  s = await st(page);
  check('Gerak: W memindahkan pemain', Math.hypot(s.pos.x - p0.x, s.pos.z - p0.z) > 2, `jarak=${Math.hypot(s.pos.x - p0.x, s.pos.z - p0.z).toFixed(2)}`);
  await adv(page, 0.5);
  await adv(page, 1.5); // pastikan mendarat dan diam
  const yBefore = (await st(page)).pos.y;
  await page.keyboard.down('Space');
  const peak = await page.evaluate(() => { const g = window.__game; let m = -1e9; for (let i = 0; i < 40; i++) { g.tick(1 / 60); m = Math.max(m, g.phys.pos.y); } return m; });
  await page.keyboard.up('Space'); await adv(page, 1.5);
  const g1 = await page.evaluate(() => window.__game.phys.grounded);
  check('Lompat: Spasi menaikkan pemain lalu mendarat', peak > yBefore + 1 && g1, `puncak=+${(peak - yBefore).toFixed(2)} grounded=${g1}`);
  check('Fixed-step tidak menyebabkan NaN', await page.evaluate(() => [window.__game.phys.pos.x, window.__game.phys.pos.y, window.__game.phys.pos.z].every(Number.isFinite)));

  /* 4. Pause / resume / restart */
  await page.keyboard.press('Escape'); await adv(page, 0.1);
  check('Pause: Esc → PAUSED + layar jeda', (await st(page)).state === 'PAUSED' && await page.locator('#screen-pause.active').count() === 1);
  const tBefore = await page.evaluate(() => window.__game.runTime); await adv(page, 1);
  check('Pause: waktu permainan berhenti', await page.evaluate((t) => Math.abs(window.__game.runTime - t) < 1e-6, tBefore));
  await page.click('#btn-resume'); await adv(page, 0.1);
  check('Pause: Lanjutkan → PLAYING', (await st(page)).state === 'PLAYING');
  await page.keyboard.press('KeyP'); await adv(page, 0.1);
  const pausedP = (await st(page)).state === 'PAUSED';
  await page.click('#btn-restart-checkpoint'); await adv(page, 0.1);
  check('Pause: P menjeda; Ulangi Checkpoint kembali bermain', pausedP && (await st(page)).state === 'PLAYING');
  await page.keyboard.press('Escape'); await adv(page, 0.1); await page.click('#btn-restart-level'); await adv(page, 0.1);
  s = await st(page);
  check('Pause: Ulangi Area mereset level', s.state === 'PLAYING' && s.seeds === 0 && s.level === 0);

  /* 5. Jatuh → damage + respawn */
  await page.evaluate(() => { window.__game.phys.pos.y = -40; window.__game.phys.prevPos.y = -40; window.__game.phys.invuln = 0; });
  await adv(page, 0.3);
  s = await st(page);
  check('Jatuh: HP berkurang 1 & respawn di atas dunia', s.hp === 4 && s.pos.y > -5 && s.state === 'PLAYING', JSON.stringify({ hp: s.hp, y: s.pos.y }));

  /* 6. Game over & retry */
  await page.evaluate(() => { const g = window.__game; g.phys.hp = 1; g.phys.invuln = 0; g.phys.pos.y = -40; });
  await adv(page, 0.3);
  check('Game Over: HP habis → layar game over', (await st(page)).state === 'GAMEOVER' && await page.locator('#screen-gameover.active').count() === 1);
  await page.click('#btn-retry'); await adv(page, 0.2);
  s = await st(page);
  check('Game Over: Coba Lagi memulihkan HP & bermain', s.state === 'PLAYING' && s.hp === 5, JSON.stringify(s));

  /* 7. Koleksi benih → portal → area berikutnya (Area 1–3) */
  for (let lv = 0; lv < 3; lv++) {
    const info = await page.evaluate(() => { const g = window.__game; return { seeds: g.level.seeds.map((x) => [x.x, x.y, x.z]), portal: [g.level.portal.x, g.level.portal.y, g.level.portal.z], lvl: g.levelIndex }; });
    if (info.lvl !== lv) { check(`Area ${lv + 1}: urutan level`, false, `level=${info.lvl}`); break; }
    for (const [x, y, z] of info.seeds) { await page.evaluate(([x, y, z]) => { const p = window.__game.phys; p.pos.x = x; p.pos.y = y; p.pos.z = z; p.prevPos.x = x; p.prevPos.y = y; p.prevPos.z = z; p.vel.x = p.vel.y = p.vel.z = 0; }, [x, y, z]); await adv(page, 0.15); }
    s = await st(page);
    check(`Area ${lv + 1}: 3 Benih Cahaya terkumpul`, s.seeds === 3, `seeds=${s.seeds}`);
    const saved = await page.evaluate((l) => window.__game.save.seedsOf(l).filter(Boolean).length, lv);
    check(`Area ${lv + 1}: benih tersimpan ke save`, saved === 3);
    await page.evaluate(([x, y, z]) => { const p = window.__game.phys; p.pos.x = x; p.pos.y = y; p.pos.z = z; p.prevPos.x = x; p.prevPos.y = y; p.prevPos.z = z; p.vel.x = p.vel.y = p.vel.z = 0; }, info.portal);
    await adv(page, 0.3);
    s = await st(page);
    check(`Area ${lv + 1}: portal → dialog penutup`, s.state === 'DIALOGUE', s.state);
    await skipDialogue(page);
    s = await st(page);
    check(`Area ${lv + 1}: lanjut ke Area ${lv + 2}`, s.level === lv + 1 && s.state === 'PLAYING', JSON.stringify(s));
  }

  /* 8. Boss */
  const bossInfo = await page.evaluate(() => ({ hasBoss: !!window.__game.boss, hp: window.__game.boss && window.__game.boss.hp }));
  check('Boss: Area 4 memiliki Baron Jelaga', bossInfo.hasBoss, JSON.stringify(bossInfo));
  await adv(page, 5);
  const phases = [];
  for (let i = 0; i < 7; i++) {
    await page.evaluate(() => { const b = window.__game.boss; b.invuln = 0; if (b.state === 'transition' || b.state === 'intro') { b.state = 'idle'; b.timer = 1; } b._hit(); });
    await adv(page, 2.0);
    phases.push(await page.evaluate(() => ({ hp: window.__game.boss.hp, phase: window.__game.boss.phase, state: window.__game.state })));
    if (phases[i].state !== 'PLAYING') break;
  }
  check('Boss: 3 fase tercapai sebelum kalah', new Set(phases.map((p) => p.phase)).size === 3, JSON.stringify(phases.map((p) => p.phase)));
  await adv(page, 5);
  s = await st(page);
  check('Boss: dikalahkan → cutscene → dialog/ending', ['DIALOGUE', 'VICTORY', 'CUTSCENE'].includes(s.state), s.state);
  await skipDialogue(page);
  await adv(page, 1);
  s = await st(page);
  check('Ending: layar kemenangan tampil', s.state === 'VICTORY' && await page.locator('#screen-victory.active').count() === 1, JSON.stringify(s));
  const seedsTotal = await page.evaluate(() => window.__game.save.totalSeeds());
  check('Ending: total benih tersimpan = 9', seedsTotal === 9, `total=${seedsTotal}`);
  check('Ending: layar menampilkan statistik', (await page.locator('#screen-victory').innerText()).match(/\d/) !== null);
  await page.click('#btn-victory-title'); await adv(page, 0.3);
  check('Ending: Menu Utama kembali ke TITLE', (await st(page)).state === 'TITLE');
  check('Tidak ada error JS selama alur penuh', errors.length === 0, errors.join(' | ').slice(0, 600));

  /* 9. Continue setelah reload */
  await page.reload(); await page.waitForFunction(() => !!window.__game); await adv(page, 0.5);
  const contVisible = await page.evaluate(() => { const b = document.getElementById('btn-continue'); return !(b.disabled || b.classList.contains('hidden') || getComputedStyle(b).display === 'none'); });
  check('Continue: tombol aktif setelah ada simpanan (reload)', contVisible);
  await page.click('#btn-continue'); await adv(page, 0.2); await skipDialogue(page);
  s = await st(page);
  check('Continue: melanjutkan ke level terakhir', s.state === 'PLAYING' && s.level === 3, JSON.stringify(s));

  /* 10. Pengaturan persisten */
  await page.keyboard.press('Escape'); await adv(page, 0.1);
  await page.click('#btn-open-settings-pause'); await adv(page, 0.1);
  await page.click('#quality-group [data-q="low"]'); await adv(page, 0.1);
  const q1 = await page.evaluate(() => window.__game.save.settings.quality);
  await page.click('#btn-close-settings'); await adv(page, 0.1);
  const stored = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage)[0]));
  check('Pengaturan: kualitas Rendah diterapkan & disimpan', q1 === 'low' && /"quality":"low"/.test(stored || ''), `q=${q1}`);
  await page.reload(); await page.waitForFunction(() => !!window.__game);
  check('Pengaturan: bertahan setelah reload', await page.evaluate(() => window.__game.save.settings.quality) === 'low');

  /* 11. Save rusak → fallback aman */
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) localStorage.setItem(k, '{rusak!!'); });
  await page.reload(); await page.waitForFunction(() => !!window.__game, null, { timeout: 5000 }).catch(() => {});
  check('Save rusak: game tetap berjalan (default aman)', await page.evaluate(() => !!window.__game && window.__game.state === 'TITLE'));

  /* 12. Disposal / kebocoran */
  const cycle = (n) => page.evaluate((n) => { const g = window.__game; for (let i = 0; i < n; i++) { g.startLevel(i % 4, { skipIntro: true }); for (let k = 0; k < 20; k++) g.tick(1 / 60); } const S = window.__threeStats; return { liveGeo: S.geometries - S.disposedGeo, liveMat: S.materials - S.disposedMat, liveTex: S.textures - S.disposedTex }; }, n);
  const perLevel = await page.evaluate(() => { const g = window.__game, S = window.__threeStats, out = []; for (let L = 0; L < 4; L++) { const run = (n) => { for (let i = 0; i < n; i++) { g.startLevel(L, { skipIntro: true }); g.tick(1 / 60); } return [S.geometries - S.disposedGeo, S.materials - S.disposedMat]; }; run(3); const a = run(1); const b = run(10); out.push({ L, geo: b[0] - a[0], mat: b[1] - a[1] }); } return out; });
  const sites = await page.evaluate(() => { const g = window.__game, L = window.__live; const snap = () => new Set([...L.geo, ...L.mat]); const P0 = snap(); g.startLevel(3, { skipIntro: true }); g.tick(1 / 60); const a = snap(); g.startLevel(3, { skipIntro: true }); g.tick(1 / 60); const out = []; const now = snap(); for (const o of a) if (now.has(o) && !P0.has(o)) out.push((o.constructor.name) + ' @ ' + o.site); return out; });
  if (process.env.LEAK_DEBUG) console.log('  objek muatan lama yang masih hidup setelah muat ulang Area 4:', sites);
  console.log('  (diagnostik pertumbuhan resource per level, 10 muat ulang):', JSON.stringify(perLevel));
  await cycle(4); const m1 = await cycle(8); const m2 = await cycle(24);
  check('Disposal: geometri hidup stabil setelah 24 pergantian level', m2.liveGeo <= m1.liveGeo + 2, `setelah 8 ganti=${m1.liveGeo}, setelah 32 ganti=${m2.liveGeo}`);
  check('Disposal: material hidup stabil', m2.liveMat <= m1.liveMat + 2, `${m1.liveMat} → ${m2.liveMat}`);
  check('Disposal: tekstur hidup stabil', m2.liveTex <= m1.liveTex + 1, `${m1.liveTex} → ${m2.liveTex}`);
  await ctx.close();

  /* 13. Layar kecil + sentuh */
  const t = await newPage({ width: 844, height: 390 }, { touch: true });
  await t.page.goto(URL_); await t.page.waitForFunction(() => !!window.__game);
  await t.page.evaluate(() => window.__game.newGame()); await adv(t.page, 0.2); await skipDialogue(t.page);
  await adv(t.page, 0.3);
  check('Sentuh: kontrol sentuh terlihat saat bermain', await t.page.evaluate(() => { const e = document.getElementById('touch-controls'); return !!e && getComputedStyle(e).display !== 'none'; }));
  const tp0 = (await st(t.page)).pos;
  await t.page.evaluate(() => { const z = document.getElementById('joy-zone'); const r = z.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const mk = (type, x, y) => { const tc = new Touch({ identifier: 7, target: z, clientX: x, clientY: y }); return new TouchEvent(type, { touches: [tc], targetTouches: [tc], changedTouches: [tc], bubbles: true, cancelable: true }); }; z.dispatchEvent(mk('touchstart', cx, cy)); z.dispatchEvent(mk('touchmove', cx, cy - r.height * 0.4)); });
  await adv(t.page, 1);
  const tp1 = (await st(t.page)).pos;
  check('Sentuh: joystick menggerakkan pemain', Math.hypot(tp1.x - tp0.x, tp1.z - tp0.z) > 1, `jarak=${Math.hypot(tp1.x - tp0.x, tp1.z - tp0.z).toFixed(2)}`);
  check('Sentuh: tanpa error JS', t.errors.length === 0, t.errors.join(' | ').slice(0, 400));
  await t.ctx.close();

  /* 14. WebGL tidak ada → pesan galat ramah */
  const n = await newPage();
  await n.page.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t) { return /webgl/.test(t) ? null : o.apply(this, arguments); }; });
  await n.page.goto(URL_); await n.page.waitForTimeout(500);
  check('Tanpa WebGL: pesan #fatal tampil', await n.page.locator('#fatal.active').count() === 1);
  await n.ctx.close();
} catch (e) {
  check('Eksekusi uji integrasi', false, String(e && e.stack || e).slice(0, 900));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
writeFileSync(resolve(outDir, 'integration-results.json'), JSON.stringify({ date: new Date().toISOString(), total: results.length, failed: failed.length, results }, null, 2));
console.log(`\nIntegrasi (stub three): ${results.length - failed.length}/${results.length} lulus`);
process.exit(failed.length ? 1 : 0);
