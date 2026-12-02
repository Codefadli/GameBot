/**
 * Kumpulan platform (silinder = pulau, kotak = jembatan/papan) + tabrakan pemain & kamera.
 * Murni, tanpa Three.js.
 */
export class PlatformSet {
  constructor() {
    this.list = [];
    this.byId = new Map();
    this.time = 0;
    this.blockers = []; // lingkaran penghalang (mis. batu rune): {x,z,r,top}
  }

  add(def) {
    const p = {
      id: def.id || `p${this.list.length}`,
      type: def.type,
      x: def.x, y: def.y, z: def.z,
      r: def.r || 0, w: def.w || 0, d: def.d || 0,
      h: def.h,
      bouncy: def.bouncy || 0,
      ghost: !!def.ghost,
      locked: !!def.locked,
      solidTimer: 0,
      permanent: false,
      move: def.move || null,
      baseX: def.x, baseY: def.y, baseZ: def.z,
      dx: 0, dy: 0, dz: 0,
      requires: def.requires || null
    };
    if (p.move) this._place(p, 0);
    p.dx = p.dy = p.dz = 0;
    this.list.push(p);
    this.byId.set(p.id, p);
    return p;
  }

  _place(p, t) {
    const m = p.move;
    const s = Math.sin(t * m.speed + (m.phase || 0));
    p.x = p.baseX + (m.ax || 0) * s;
    p.y = p.baseY + (m.ay || 0) * s;
    p.z = p.baseZ + (m.az || 0) * s;
  }

  update(dt) {
    this.time += dt;
    for (const p of this.list) {
      if (p.move) {
        const px = p.x, py = p.y, pz = p.z;
        this._place(p, this.time);
        p.dx = p.x - px; p.dy = p.y - py; p.dz = p.z - pz;
      }
      if (p.ghost && p.solidTimer > 0) p.solidTimer = Math.max(0, p.solidTimer - dt);
    }
  }

  isSolid(p) { return !p.ghost || p.permanent || p.solidTimer > 0; }

  /** seconds = Infinity -> permanen (dibuka puzzle) */
  makeSolid(p, seconds) {
    if (!p.ghost) return;
    if (seconds === Infinity) { p.permanent = true; p.locked = false; } else if (!p.locked) p.solidTimer = Math.max(p.solidTimer, seconds);
  }

  resolve(pl) {
    pl.grounded = false;
    pl.groundPlatform = null;
    let landingSpeed = 0;
    let bounced = false;
    const r = pl.radius * 0.45;

    for (const p of this.list) {
      if (!this.isSolid(p)) continue;
      const isCyl = p.type === 'cylinder';
      let inside;
      let dist = 0, ddx = 0, ddz = 0;
      if (isCyl) {
        ddx = pl.pos.x - p.x; ddz = pl.pos.z - p.z;
        dist = Math.hypot(ddx, ddz);
        inside = dist <= p.r + r;
      } else {
        inside = Math.abs(pl.pos.x - p.x) <= p.w / 2 + r && Math.abs(pl.pos.z - p.z) <= p.d / 2 + r;
      }

      if (inside) {
        const wasAbove = pl.prevPos.y >= p.y - p.dy - 0.35;
        if (wasAbove && pl.pos.y <= p.y + 0.08 && pl.vel.y <= p.dy / (1 / 60) + 0.0001) {
          if (p.bouncy > 0) {
            pl.pos.y = p.y;
            pl.vel.y = p.bouncy;
            bounced = true;
            continue;
          }
          landingSpeed = pl.vel.y;
          pl.pos.y = p.y;
          pl.vel.y = 0;
          pl.grounded = true;
          pl.groundPlatform = p;
          pl.pos.x += p.dx; pl.pos.z += p.dz;
          continue;
        }
        // Benturan kepala dari bawah
        if (!p.bouncy && pl.vel.y > 0 && pl.pos.y + pl.height > p.y - p.h && pl.prevPos.y + pl.height <= p.y - p.h + 0.12 && pl.pos.y < p.y - 0.35) {
          pl.pos.y = p.y - p.h - pl.height;
          pl.vel.y = 0;
          continue;
        }
      }

      // Dorong keluar dari sisi (anti tembus dinding)
      if (!p.bouncy && pl.pos.y < p.y - 0.35 && pl.pos.y + pl.height > p.y - p.h) {
        if (isCyl) {
          if (dist < p.r + pl.radius && dist > 0.001) {
            const push = p.r + pl.radius - dist;
            pl.pos.x += (ddx / dist) * push;
            pl.pos.z += (ddz / dist) * push;
          }
        } else {
          const hx = p.w / 2 + pl.radius, hz = p.d / 2 + pl.radius;
          const ox = pl.pos.x - p.x, oz = pl.pos.z - p.z;
          if (Math.abs(ox) < hx && Math.abs(oz) < hz) {
            const px = hx - Math.abs(ox), pz = hz - Math.abs(oz);
            if (px < pz) pl.pos.x += Math.sign(ox || 1) * px; else pl.pos.z += Math.sign(oz || 1) * pz;
          }
        }
      }
    }

    // Penghalang bundar (batu rune)
    for (const b of this.blockers) {
      if (pl.pos.y + 0.1 > b.top) continue;
      const dx = pl.pos.x - b.x, dz = pl.pos.z - b.z;
      const d = Math.hypot(dx, dz);
      const min = b.r + pl.radius * 0.8;
      if (d < min && d > 0.001) {
        pl.pos.x = b.x + (dx / d) * min;
        pl.pos.z = b.z + (dz / d) * min;
      }
    }
    return { landingSpeed, bounced };
  }

  /** Titik di dalam volume padat? (margin untuk kamera) */
  pointInside(x, y, z, margin = 0.4) {
    for (const p of this.list) {
      if (!this.isSolid(p) || p.bouncy) continue;
      if (y > p.y + margin || y < p.y - p.h - margin) continue;
      if (p.type === 'cylinder') {
        if (Math.hypot(x - p.x, z - p.z) < p.r + margin) return true;
      } else if (Math.abs(x - p.x) < p.w / 2 + margin && Math.abs(z - p.z) < p.d / 2 + margin) return true;
    }
    return false;
  }

  /** Ray-march pivot->desired; berhenti sebelum memasuki geometri. */
  constrainCamera(pivot, desired, out, minDist = 2.2) {
    const dx = desired.x - pivot.x, dy = desired.y - pivot.y, dz = desired.z - pivot.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const steps = 16;
    let safe = 1;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (this.pointInside(pivot.x + dx * t, pivot.y + dy * t, pivot.z + dz * t)) {
        safe = Math.max((i - 1) / steps, Math.min(1, minDist / len));
        break;
      }
    }
    out.x = pivot.x + dx * safe;
    out.y = Math.max(-7.5, pivot.y + dy * safe);
    out.z = pivot.z + dz * safe;
    return out;
  }
}
