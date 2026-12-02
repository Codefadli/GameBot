/** Menentukan tujuan yang ditunjuk Kipi: benih terdekat -> portal -> bom terdekat (bos). */
export function pickObjective(level, pos, boss) {
  if (level) {
    let best = null, bd = Infinity;
    for (const s of level.seeds) {
      if (s.collected) continue;
      const d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (d < bd) { bd = d; best = { x: s.x, y: s.y, z: s.z, kind: 'seed' }; }
    }
    if (best) return best;
    if (level.portal && level.portal.active) return { x: level.portal.x, y: level.portal.y + 1.5, z: level.portal.z, kind: 'portal' };
  }
  if (boss && boss.state !== 'defeated') {
    let best = null, bd = Infinity;
    for (const b of boss.bombs) {
      if (b.reflected) continue;
      const d = Math.hypot(b.x - pos.x, b.z - pos.z);
      if (d < bd) { bd = d; best = { x: b.x, y: b.y, z: b.z, kind: 'bomb' }; }
    }
    if (best) return best;
    return { x: boss.x, y: boss.y, z: boss.z, kind: 'boss' };
  }
  return null;
}
