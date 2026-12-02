import test from 'node:test';
import assert from 'node:assert/strict';
import { BossLogic, BOSS } from '../../src/logic/BossLogic.js';
import { PlayerPhysics } from '../../src/logic/PlayerPhysics.js';

const DT = 1 / 60;
const mkPlayer = (hp = 5) => { const p = new PlayerPhysics(); p.reset({ x: 0, y: 0, z: 13 }); p.maxHp = hp; p.hp = hp; p.grounded = true; return p; };

test('pemain pasif: bos menyerang dengan telegraf, tidak pernah kalah sendiri', () => {
  const b = new BossLogic(); const p = mkPlayer(999);
  const seen = []; let firstTelegraph = null, firstAttack = null;
  for (let i = 0; i < 60 * 40; i++) {
    b.update(DT, p);
    b.drain().forEach((e) => {
      seen.push(e.t);
      if (e.t === 'telegraph' && firstTelegraph === null) firstTelegraph = i * DT;
      if (e.t === 'attack' && firstAttack === null) firstAttack = i * DT;
    });
    p.invuln = 0;
  }
  assert.ok(seen.includes('telegraph') && seen.includes('attack'));
  assert.ok(firstAttack - firstTelegraph >= 0.6, `telegraf ${firstAttack - firstTelegraph}s sebelum serangan`);
  assert.ok(p.hp < 999, 'serangan bisa melukai pemain pasif');
  assert.equal(b.hp, BOSS.maxHp);
});

test('tidak ada kerusakan selama fase intro', () => {
  const b = new BossLogic(); const p = mkPlayer();
  for (let i = 0; i < 60 * (BOSS.introTime - 0.1); i++) b.update(DT, p);
  assert.equal(p.hp, 5);
  assert.equal(b.hittable, false);
});

/** Bot "pemain baik": memantulkan bom, menghindari gelombang/hujan/serbuan. */
function playFight({ useDashPhase3 = false } = {}) {
  const b = new BossLogic(); const p = mkPlayer(5);
  const phases = new Set([1]); const log = [];
  let t = 0;
  while (!b.defeated && t < 240) {
    t += DT;
    // hindari: lompat bila gelombang kejut dekat, geser bila zona hujan/serbuan mengincar
    p.grounded = true; p.pos.y = 0; p.vel.y = 0;
    for (const s of b.shocks) if (Math.abs(Math.hypot(p.pos.x - s.x, p.pos.z - s.z) - s.radius) < 2.5) p.pos.y = 1.2;
    for (const z of b.zones) if (Math.hypot(p.pos.x - z.x, p.pos.z - z.z) < z.r + 1.5) { p.pos.x = z.x + (p.pos.x >= z.x ? 1 : -1) * (z.r + 2); }
    if (b.pending && b.pending.kind === 'charge') p.pos.x = Math.max(-14, Math.min(14, b.pending.tx + 9 * (b.pending.tx > 0 ? -1 : 1)));
    // pantulkan bom yang mendekat (Gelombang Kristal)
    if (b.bombs.some((m) => !m.reflected && Math.hypot(m.x - p.pos.x, m.z - p.pos.z) < 4.4)) b.reflectBombs(p.pos, 4.5);
    // fase 3: serang dengan air dash saat bos terbuka
    if (useDashPhase3 && b.phase === 3 && b.state === 'exposed') { p.dashTimer = 0.2; p.pos.x = b.x + 1; p.pos.z = b.z + 1; p.pos.y = b.y; }
    else p.dashTimer = 0;
    b.update(DT, p);
    for (const e of b.drain()) { log.push(e.t); if (e.t === 'phase') phases.add(e.phase); }
    p.invuln = Math.max(0, p.invuln - DT);
    p.events.length = 0;
    if (p.dead) return { won: false, t, phases, log, hp: 0 };
  }
  return { won: b.defeated, t, phases, log, hp: p.hp };
}

test('bos dapat dikalahkan: melewati 3 fase, event phase/bossHit/defeated', () => {
  const r = playFight();
  assert.ok(r.won, `bos kalah (waktu ${r.t.toFixed(1)}s, hp pemain ${r.hp})`);
  assert.deepEqual([...r.phases].sort(), [1, 2, 3]);
  assert.equal(r.log.filter((x) => x === 'bossHit').length, BOSS.maxHp);
  assert.ok(r.log.includes('defeated'));
  assert.ok(r.log.filter((x) => x === 'phase').length === 2);
});

test('transisi fase: bos kebal dan arena dibersihkan', () => {
  const b = new BossLogic(); const p = mkPlayer(999);
  b.state = 'idle'; b.hp = 5; b.invuln = 0;
  b.bombs.push({ id: 1, x: 0, y: 1, z: 5, vx: 0, vz: 0, life: 5, reflected: true });
  b.update(DT, p);
  assert.equal(b.hittable, true);
  b._hit(); // hp 4 -> fase 2
  assert.equal(b.phase, 2);
  assert.equal(b.state, 'transition');
  assert.equal(b.bombs.length, 0);
  assert.equal(b._hit(), false, 'kebal saat transisi / invuln');
});

test('kondisi menang: HP 0 -> defeated, tidak menyerang lagi', () => {
  const b = new BossLogic(); const p = mkPlayer();
  b.state = 'idle'; b.hp = 1; b.invuln = 0;
  b._hit();
  assert.equal(b.state, 'defeated');
  const hp = p.hp;
  for (let i = 0; i < 600; i++) b.update(DT, p);
  assert.equal(p.hp, hp);
  assert.equal(b.shocks.length + b.bombs.length + b.zones.length, 0);
});

test('reset memulai ulang pertarungan (mekanisme restart)', () => {
  const b = new BossLogic(); b.hp = 2; b.phase = 3; b.state = 'defeated';
  b.reset();
  assert.equal(b.hp, BOSS.maxHp); assert.equal(b.phase, 1); assert.equal(b.state, 'intro');
});
