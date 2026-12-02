// Pemeriksaan statis: sintaks, impor relatif/ekspor, ID HTML duplikat/hilang, ekspor tak terpakai.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [], warns = [];
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(join(root, 'src')).filter((f) => f.endsWith('.js'));

// 1. sintaks
for (const f of files) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { errors.push(`Sintaks: ${relative(root, f)}\n${e.stderr}`); }
}

// 2. impor relatif + ekspor bernama
const exportsOf = (src) => {
  const set = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([A-Za-z0-9_$]+)/g)) set.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) m[1].split(',').forEach((s) => set.add(s.trim().split(/\s+as\s+/).pop()));
  return set;
};
const info = new Map(files.map((f) => { const s = readFileSync(f, 'utf8'); return [f, { s, ex: exportsOf(s), used: new Set() }]; }));
for (const [f, { s }] of info) {
  for (const m of s.matchAll(/import\s+(?:([\w$]+)\s*,?\s*)?(?:\{([^}]*)\}|\*\s+as\s+[\w$]+)?\s*from\s*['"]([^'"]+)['"]/g)) {
    const spec = m[3];
    if (!spec.startsWith('.')) { if (!/^(three|three\/addons\/.+)$/.test(spec)) warns.push(`Impor non-relatif: ${spec} di ${relative(root, f)}`); continue; }
    const target = resolve(dirname(f), spec);
    const t = info.get(target);
    if (!t) { errors.push(`Impor hilang: ${spec} di ${relative(root, f)}`); continue; }
    if (m[2]) for (const n of m[2].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
      if (!t.ex.has(n)) errors.push(`Ekspor '${n}' tidak ada di ${relative(root, target)} (diimpor ${relative(root, f)})`);
      t.used.add(n);
    }
  }
}
// 3. ekspor tak terpakai (hanya peringatan; tes boleh memakainya)
const testSrc = walk(join(root, 'tests')).filter((f) => f.endsWith('.mjs')).map((f) => readFileSync(f, 'utf8')).join('\n');
for (const [f, { ex, used }] of info) for (const n of ex) if (!used.has(n) && !new RegExp(`\\b${n}\\b`).test(testSrc)) warns.push(`Ekspor tak terpakai: ${n} di ${relative(root, f)}`);

// 4. HTML: ID duplikat & referensi getElementById
const html = readFileSync(join(root, 'index.html'), 'utf8');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const seen = new Set();
for (const id of ids) { if (seen.has(id)) errors.push(`ID HTML duplikat: ${id}`); seen.add(id); }
for (const [f, { s }] of info) {
  for (const m of s.matchAll(/(?:getElementById|\$)\(\s*['"]([^'"]+)['"]\s*\)/g)) if (!seen.has(m[1])) errors.push(`getElementById('${m[1]}') di ${relative(root, f)} tidak ada di index.html`);
  for (const m of s.matchAll(/\$\(\s*['"]([^'"]+)['"]\s*\)/g)) void m;
}
// 5. berkas wajib
for (const p of ['package.json', 'vite.config.js', 'index.html', 'README.md', 'docs/AUDIT_REPORT.md', 'docs/IMPLEMENTATION_REPORT.md', 'docs/TEST_REPORT.md'])
  if (!existsSync(join(root, p))) warns.push(`Berkas belum ada: ${p}`);
// 6. tidak ada CDN / rahasia
for (const [f, { s }] of info) if (/https?:\/\/(cdn|unpkg|cdnjs|jsdelivr)/i.test(s)) errors.push(`CDN terdeteksi di ${relative(root, f)}`);
if (/https?:\/\/(cdn|unpkg|cdnjs|cdn\.jsdelivr)/i.test(html)) errors.push('CDN terdeteksi di index.html');

warns.forEach((w) => console.log('PERINGATAN:', w));
errors.forEach((e) => console.log('GAGAL:', e));
console.log(`\nStatic check: ${files.length} modul, ${ids.length} ID HTML, ${errors.length} galat, ${warns.length} peringatan`);
process.exit(errors.length ? 1 : 0);
