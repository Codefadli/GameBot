/** Musuh biasa (murni). Waktu internal sehingga ikut berhenti saat pause. */
export class EnemySet {
  constructor() { this.list = []; this.time = 0; this.events = []; }

  spawn(defs) {
    this.list = defs.map((d, i) => ({
      id: `e${i}`, type: d.type, baseX: d.x, baseY: d.y, baseZ: d.z,
      x: d.x, y: d.y, z: d.z, range: d.range || 2.5, phase: i * 1.4,
      alive: true, squash: d.type === 'hopper' ? 1 : 1, hopState: 0
    }));
    this.time = 0;
    this.events.length = 0;
  }

  update(dt, player) {
    this.time += dt;
    const t = this.time;
    for (const e of this.list) {
      if (!e.alive) continue;
      if (e.type === 'soot') {
        e.x = e.baseX + Math.sin(t * 2.0 + e.phase) * e.range;
        e.y = e.baseY + Math.abs(Math.sin(t * 5.0 + e.phase)) * 0.25;
        e.squash = 1;
      } else {
        const cycle = (t * 1.4 + e.phase) % 2.0;
        if (cycle < 0.6) {
          e.y = e.baseY;
          e.squash = 0.72; // antisipasi jongkok yang terbaca
          if (e.hopState === 1) { e.hopState = 0; this.events.push({ t: 'hopLand', x: e.x, y: e.y, z: e.z }); }
        } else {
          const jt = (cycle - 0.6) / 1.4;
          e.y = e.baseY + Math.sin(jt * Math.PI) * 2.4;
          e.x = e.baseX + Math.cos(t * 1.1 + e.phase) * e.range;
          e.squash = 1.18;
          e.hopState = 1;
        }
      }
      const dx = player.pos.x - e.x, dz = player.pos.z - e.z;
      const hd = Math.hypot(dx, dz);
      if (hd < 1.15 && Math.abs(player.pos.y - e.y) < 1.35 && !player.dead) {
        if (player.vel.y < -0.5 && player.pos.y > e.y + 0.45) {
          e.alive = false;
          player.vel.y = 13.0;
          this.events.push({ t: 'stomp', x: e.x, y: e.y, z: e.z, id: e.id });
        } else {
          const len = Math.max(0.01, hd);
          if (player.takeDamage(1, { x: dx / len, z: dz / len })) this.events.push({ t: 'enemyHurt', x: e.x, y: e.y, z: e.z });
        }
      }
    }
  }
}
