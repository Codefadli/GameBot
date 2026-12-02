import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../../src/levels/levels.js';
import { LevelState } from '../../src/logic/LevelState.js';
import { maxReach, worstDashReach } from './reach.mjs';
import { TOTAL_SEEDS, SEEDS_PER_AREA, TOTAL_AREAS } from '../../src/config.js';

test('struktur: 4 area, 3 benih per area utama, total 9', () => {
  assert.equal(LEVELS.length, TOTAL_AREAS);
  const counts = LEVELS.map((l) => l.seeds.length);
  assert.deepEqual(counts, [3, 3, 3, 0]);
  assert.equal(counts.reduce((a, b) => a + b, 0), TOTAL_SEEDS);
  LEVELS.slice(0, 3).forEach((l) => { assert.equal(l.seeds.length, SEEDS_PER_AREA); assert.ok(l.portal, `${l.id} punya portal`); });
  assert.equal(LEVELS[3].boss, true);
});

test('id unik & referensi puzzle valid', () => {
  for (const l of LEVELS) {
    const ids = [...l.islands, ...l.boxes].map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, `${l.id}: id platform unik`);
    const sid = l.seeds.map((s) => s.id);
    assert.equal(new Set(sid).size, sid.length);
    const pz = l.puzzles || {};
    (pz.runeSwitches || []).forEach((s) => assert.ok(ids.includes(s.opens), `${l.id}: sakelar -> ${s.opens}`));
    (pz.pushBlocks || []).forEach((b) => assert.ok(ids.includes(b.island)));
    (pz.groups || []).forEach((g) => { assert.ok(ids.includes(g.opens)); assert.ok((pz.crystals || []).some((c) => c.group === g.id)); });
  }
});

const gapBetween = (a, b) => {
  const samples = (p) => {
    const m = p.move;
    if (!m) return [[p.x, p.z]];
    return Array.from({ length: 9 }, (_, i) => { const s = -1 + i / 4; return [p.baseX + (m.ax || 0) * s, p.baseZ + (m.az || 0) * s]; });
  };
  let best = Infinity;
  for (const [ax, az] of samples(a)) for (const [bx, bz] of samples(b)) {
    const ext = (p, px, pz, qx, qz) => {
      if (p.type === 'cylinder') return { cyl: true, r: p.r };
      return { cyl: false };
    };
    const dist = (pa, xa, za, pb, xb, zb) => {
      const rectDist = (rx, rz, w, d, px, pz) => Math.hypot(Math.max(Math.abs(px - rx) - w / 2, 0), Math.max(Math.abs(pz - rz) - d / 2, 0));
      if (pa.type === 'cylinder' && pb.type === 'cylinder') return Math.hypot(xa - xb, za - zb) - pa.r - pb.r;
      if (pa.type === 'cylinder') return rectDist(xb, zb, pb.w, pb.d, xa, za) - pa.r;
      if (pb.type === 'cylinder') return rectDist(xa, za, pa.w, pa.d, xb, zb) - pb.r;
      const dx = Math.max(Math.abs(xa - xb) - (pa.w + pb.w) / 2, 0), dz = Math.max(Math.abs(za - zb) - (pa.d + pb.d) / 2, 0);
      return Math.hypot(dx, dz);
    };
    best = Math.min(best, dist(a, ax, az, b, bx, bz));
  }
  return Math.max(0, best);
};

function reachableSet(level, { dash }) {
  const plats = new LevelState(level).platforms.list;
  const cache = new Map();
  const reach = (dy) => { const k = `${Math.round(dy * 10)}|${dash}`; if (!cache.has(k)) cache.set(k, maxReach(dy, { dash })); return cache.get(k); };
  const margin = 1.0;
  const reached = new Set();
  const start = plats.find((p) => (p.type === 'cylinder' ? Math.hypot(level.spawn.x - p.x, level.spawn.z - p.z) <= p.r : Math.abs(level.spawn.x - p.x) <= p.w / 2 && Math.abs(level.spawn.z - p.z) <= p.d / 2));
  assert.ok(start, `${level.id}: spawn berada di atas platform`);
  const queue = [start]; reached.add(start.id);
  while (queue.length) {
    const a = queue.shift();
    for (const b of plats) {
      if (reached.has(b.id)) continue;
      if (b.requires === 'dash' && !dash) continue;
      const dy = b.y - a.y;
      let ok = false;
      if (a.bouncy) {
        const apex = a.y + (a.bouncy ** 2) / (2 * 32);
        ok = b.y <= apex - 0.2 && gapBetween(a, b) <= 8;
      } else {
        ok = gapBetween(a, b) + margin <= reach(dy);
      }
      // arus angin: pemain masuk dari platform dekat dasar lalu melayang keluar
      for (const u of level.updrafts) {
        const nearU = Math.max(0, Math.hypot(a.x - u.x, a.z - u.z) - (a.type === 'cylinder' ? a.r : Math.max(a.w, a.d) / 2) - u.r) <= 4 && Math.abs(a.y - u.y) <= 3;
        const farU = Math.max(0, Math.hypot(b.x - u.x, b.z - u.z) - (b.type === 'cylinder' ? b.r : Math.max(b.w, b.d) / 2) - u.r) <= 14 && b.y <= u.y + u.height + 1;
        if (nearU && farU) ok = true;
      }
      if (ok) { reached.add(b.id); queue.push(b); }
    }
  }
  return { reached, plats };
}

test('solvabilitas: seed & portal dapat dijangkau dengan fisika asli (sesuai kemampuan area)', () => {
  for (const level of LEVELS.slice(0, 3)) {
    const { reached, plats } = reachableSet(level, { dash: level.abilities.dash });
    const on = (o) => plats.filter((p) => (p.type === 'cylinder' ? Math.hypot(o.x - p.x, o.z - p.z) <= p.r + 0.5 : Math.abs(o.x - p.x) <= p.w / 2 + 0.5 && Math.abs(o.z - p.z) <= p.d / 2 + 0.5) && o.y >= p.y - 0.1 && o.y - p.y <= 3.2);
    for (const s of level.seeds) {
      const hosts = on(s);
      assert.ok(hosts.length, `${level.id}/${s.id}: benih berada di atas platform`);
      assert.ok(hosts.some((h) => reached.has(h.id)), `${level.id}/${s.id}: benih terjangkau (${hosts.map((h) => h.id)})`);
    }
    const ph = on(level.portal);
    assert.ok(ph.some((h) => reached.has(h.id)), `${level.id}: portal terjangkau`);
  }
});

test('Area 3: pulau dash tidak terjangkau tanpa Air Dash dari platform rute maju, terjangkau dengan dash', () => {
  const l = LEVELS[2];
  const ls = new LevelState(l);
  const P = (id) => ls.platforms.byId.get(id);
  const target = P('iDash');
  // Platform rute maju (sebelum benih ke-2). Turun dari pulau yang lebih tinggi (i4) memang bisa, tetapi itu bukan rute maju.
  for (const id of ['i1', 'i2', 'mp', 'i3']) {
    const a = P(id);
    const gap = gapBetween(a, target);
    const r = maxReach(target.y - a.y);
    assert.ok(gap > r - 0.5, `${id}->iDash: gap ${gap.toFixed(1)} harus > reach tanpa dash ${r.toFixed(1)}`);
  }
  const gap3 = gapBetween(P('i3'), target);
  const worst = worstDashReach(target.y - P('i3').y);
  assert.ok(gap3 + 1 < worst, `i3->iDash: gap ${gap3.toFixed(1)} + margin < reach dash terburuk ${worst.toFixed(1)}`);
  const d = reachableSet({ ...l, islands: l.islands.map((i) => ({ ...i, requires: null })) }, { dash: true });
  assert.ok(d.reached.has('iDash'));
});

test('puzzle rune: dorong batu dengan Gelombang -> sakelar -> jembatan hadiah permanen', () => {
  const ls = new LevelState(LEVELS[1]);
  const reward = ls.platforms.byId.get('reward');
  // jembatan terkunci tidak bisa dipadatkan dengan Gelombang biasa (celah lama)
  ls.onWave({ x: 0, y: 0.6, z: -30 });
  assert.equal(ls.platforms.isSolid(reward), false);
  const b = ls.blocks[0]; const sw = ls.switches[0];
  const player = { pos: { x: 0, y: 0.6, z: -28.5 }, vel: { x: 0, y: 0, z: 0 }, spawn: {}, dead: false, takeDamage() {} };
  let pulses = 0;
  while (!sw.active && pulses < 12) {
    player.pos.x = b.x - 3; player.pos.z = b.z;
    ls.onWave(player.pos); pulses++;
    for (let i = 0; i < 40; i++) ls.fixedUpdate(1 / 60, { ...player, pos: { x: 0, y: 99, z: 0 }, vel: { x: 0, y: 0, z: 0 } });
  }
  assert.ok(sw.active, `sakelar aktif setelah ${pulses} pulsa`);
  assert.ok(pulses <= 8, `tidak terlalu melelahkan: ${pulses}`);
  assert.equal(ls.platforms.isSolid(reward), true);
  for (let i = 0; i < 60 * 20; i++) ls.fixedUpdate(1 / 60, { pos: { x: 0, y: 99, z: 0 }, vel: { x: 0, y: 0, z: 0 }, spawn: {}, dead: false, takeDamage() {} });
  assert.equal(ls.platforms.isSolid(reward), true, 'tetap padat setelah 20 detik');
});

test('puzzle: batu tidak bisa keluar dari pulau (anti-softlock) dan bisa direset', () => {
  const ls = new LevelState(LEVELS[1]);
  const b = ls.blocks[0];
  const dummy = { pos: { x: 0, y: 99, z: 0 }, vel: { x: 0, y: 0, z: 0 }, spawn: {}, dead: false, takeDamage() {} };
  for (let i = 0; i < 200; i++) {
    const ang = i * 1.3;
    ls.onWave({ x: b.x + Math.cos(ang) * 2, y: 0.6, z: b.z + Math.sin(ang) * 2 });
    for (let k = 0; k < 10; k++) ls.fixedUpdate(1 / 60, dummy);
    assert.ok(Math.hypot(b.x - b.isl.x, b.z - b.isl.z) <= b.isl.r, 'batu tetap di atas pulau');
  }
  ls.resetPuzzles();
  if (!ls.switches[0].active) assert.ok(Math.abs(b.x - b.homeX) < 1e-9 && Math.abs(b.z - b.homeZ) < 1e-9);
});

test('puzzle kristal: 3 kristal (dua di pulau samping) -> gerbang permanen', () => {
  const ls = new LevelState(LEVELS[1]);
  const gate = ls.platforms.byId.get('gate');
  ls.onWave({ x: 0, y: 1.5, z: -45.5 });
  assert.deepEqual(ls.crystals.map((c) => c.lit), [true, false, false], 'dari tengah hanya 1 kristal menyala');
  assert.equal(ls.platforms.isSolid(gate), false);
  ls.onWave({ x: -12.5, y: 2, z: -45.5 });
  assert.equal(ls.platforms.isSolid(gate), false);
  ls.onWave({ x: 12.5, y: 2, z: -45.5 });
  assert.equal(ls.platforms.isSolid(gate), true);
  assert.ok(ls.drain().some((e) => e.t === 'gateOpen'));
});

test('benih tersimpan tidak muncul lagi & portal terbuka bila semua terkumpul', () => {
  const ls = new LevelState(LEVELS[0], [true, true, true]);
  assert.equal(ls.seedsCollected, 3);
  assert.equal(ls.portal.active, true);
  const ls2 = new LevelState(LEVELS[0], [true, false, false]);
  assert.equal(ls2.seedsCollected, 1);
  assert.equal(ls2.portal.active, false);
});

test('item hanya bisa diambil sekali', () => {
  const ls = new LevelState(LEVELS[0]);
  const s = ls.seeds[0];
  const pl = { pos: { x: s.x, y: s.y - 0.8, z: s.z }, vel: { x: 0, y: 0, z: 0 }, spawn: {}, dead: false, takeDamage() {} };
  ls.fixedUpdate(1 / 60, pl); ls.fixedUpdate(1 / 60, pl); ls.fixedUpdate(1 / 60, pl);
  assert.equal(ls.drain().filter((e) => e.t === 'seed').length, 1);
});
