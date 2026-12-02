/**
 * Baron Jelaga — mesin keadaan bos 3 fase (murni, tanpa Three.js).
 * Setiap serangan punya telegraf (peringatan) sebelum berbahaya, cooldown, invulnerability
 * setelah terkena, transisi fase, kondisi menang (hp 0) — kekalahan pemain ditangani Game (hp<=0).
 *
 * HP 6: fase 1 = HP 6-5, fase 2 = HP 4-3, fase 3 = HP 2-1.
 */
export const BOSS = {
  maxHp: 6,
  introTime: 2.0,
  hitInvuln: 0.75,
  transitionTime: 2.2,
  exposedTime: 2.6,
  telegraph: { shock: 0.9, bomb: 0.7, rain: 1.3, charge: 1.0 },
  interval: { 1: 2.8, 2: 2.3, 3: 1.9 },
  arenaRadius: 17,
  center: { x: 0, z: -3 }
};

let _id = 1;
const phaseOf = (hp) => (hp >= 5 ? 1 : hp >= 3 ? 2 : 3);

export class BossLogic {
  constructor() { this.reset(); }

  reset() {
    this.hp = BOSS.maxHp;
    this.maxHp = BOSS.maxHp;
    this.phase = 1;
    this.state = 'intro'; // intro | idle | telegraph | transition | exposed | defeated
    this.timer = BOSS.introTime;
    this.time = 0;
    this.x = 0; this.y = 2.3; this.z = BOSS.center.z;
    this.invuln = 0;
    this.attackIndex = 0;
    this.pending = null; // serangan yang sedang ditelegraf
    this.shocks = [];
    this.bombs = [];
    this.zones = []; // zona hujan jelaga
    this.charge = null;
    this.events = [];
    this.hurtFlash = 0;
  }

  get defeated() { return this.state === 'defeated'; }
  get hittable() { return this.invuln <= 0 && this.state !== 'transition' && this.state !== 'defeated' && this.state !== 'intro'; }

  _emit(e) { this.events.push(e); }

  /** Gelombang Kristal pemain memantulkan bom dalam jangkauan. */
  reflectBombs(origin, range) {
    let n = 0;
    for (const b of this.bombs) {
      if (b.reflected) continue;
      if (Math.hypot(b.x - origin.x, b.z - origin.z) < range) {
        b.reflected = true; n++;
        this._emit({ t: 'bombReflected', x: b.x, y: b.y, z: b.z });
      }
    }
    return n;
  }

  _hit() {
    if (!this.hittable) return false;
    this.hp = Math.max(0, this.hp - 1);
    this.invuln = BOSS.hitInvuln;
    this.hurtFlash = BOSS.hitInvuln;
    this._emit({ t: 'bossHit', hp: this.hp, x: this.x, y: this.y, z: this.z });
    if (this.hp <= 0) {
      this.state = 'defeated';
      this.timer = 0;
      this.shocks.length = 0; this.bombs.length = 0; this.zones.length = 0; this.charge = null; this.pending = null;
      this._emit({ t: 'defeated', x: this.x, y: this.y, z: this.z });
      return true;
    }
    const np = phaseOf(this.hp);
    if (np !== this.phase) {
      this.phase = np;
      this.state = 'transition';
      this.timer = BOSS.transitionTime;
      this.pending = null; this.charge = null;
      this.shocks.length = 0; this.bombs.length = 0; this.zones.length = 0; // arena dibersihkan saat transisi
      this.attackIndex = 0;
      this._emit({ t: 'phase', phase: np, x: this.x, y: this.y, z: this.z });
    }
    return true;
  }

  _scheduleAttack(player) {
    const ph = this.phase;
    const patterns = {
      1: ['shock', 'bomb'],
      2: ['shock', 'bomb', 'rain'],
      3: ['charge', 'bomb', 'rain', 'shock']
    }[ph];
    const kind = patterns[this.attackIndex % patterns.length];
    this.attackIndex++;
    this.pending = { kind, tx: player.pos.x, tz: player.pos.z, t: BOSS.telegraph[kind], total: BOSS.telegraph[kind], bx: this.x, bz: this.z };
    this.state = 'telegraph';
    this._emit({ t: 'telegraph', kind, x: this.x, y: this.y, z: this.z, tx: player.pos.x, tz: player.pos.z });
  }

  _launch(player) {
    const a = this.pending;
    const ph = this.phase;
    this.pending = null;
    this.state = 'idle';
    this.timer = BOSS.interval[ph];
    if (a.kind === 'shock') {
      this.shocks.push({ id: _id++, x: this.x, z: this.z, radius: 1.5, speed: 6.2 + ph * 1.2, maxR: 19 });
      this._emit({ t: 'attack', kind: 'shock' });
    } else if (a.kind === 'bomb') {
      const count = ph === 1 ? 1 : ph === 2 ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const ang = Math.atan2(player.pos.x - this.x, player.pos.z - this.z) + (i - (count - 1) / 2) * 0.45;
        this.bombs.push({
          id: _id++, x: this.x + Math.sin(ang) * 2.2, y: 0.75, z: this.z + Math.cos(ang) * 2.2,
          vx: Math.sin(ang) * 5.2, vz: Math.cos(ang) * 5.2, life: 7, reflected: false
        });
      }
      this._emit({ t: 'attack', kind: 'bomb' });
    } else if (a.kind === 'rain') {
      const n = ph === 2 ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const off = i === 0 ? 0 : 1;
        const ang = (i / n) * Math.PI * 2 + this.time;
        this.zones.push({
          id: _id++, x: a.tx + Math.cos(ang) * 4.5 * off, z: a.tz + Math.sin(ang) * 4.5 * off,
          r: 3.0, warm: BOSS.telegraph.rain * 0.6, live: 0.7, age: 0
        });
      }
      this._emit({ t: 'attack', kind: 'rain' });
    } else if (a.kind === 'charge') {
      const dx = a.tx - this.x, dz = a.tz - this.z, d = Math.max(0.01, Math.hypot(dx, dz));
      this.charge = { fx: this.x, fz: this.z, dirx: dx / d, dirz: dz / d, t: 0, dur: 0.55, dist: Math.min(26, d + 8) };
      this.state = 'charging';
      this._emit({ t: 'attack', kind: 'charge' });
    }
  }

  update(dt, player) {
    this.time += dt;
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);
    if (this.state === 'defeated') return;

    // Gerak melayang berdasar fase (kecuali sedang menyerbu)
    const ph = this.phase;
    if (this.state !== 'charging') {
      const speed = 0.55 + ph * 0.35;
      const rad = ph === 1 ? 3.5 : ph === 2 ? 6.5 : 8.5;
      const targetY = (ph === 3 ? 4.8 : 2.3) + Math.sin(this.time * 3) * 0.45;
      const slow = this.state === 'transition' || this.state === 'telegraph' ? 0.35 : 1;
      this._orbit = (this._orbit || 0) + dt * speed * slow;
      const tx = Math.sin(this._orbit) * rad, tz = BOSS.center.z + Math.cos(this._orbit) * rad * 0.7;
      const k = Math.min(1, dt * 4);
      this.x += (tx - this.x) * k;
      this.z += (tz - this.z) * k;
      const ty = this.state === 'exposed' ? 1.8 : targetY;
      this.y += (ty - this.y) * Math.min(1, dt * 5);
    }

    // State machine
    if (this.state === 'intro') {
      this.timer -= dt;
      if (this.timer <= 0) { this.state = 'idle'; this.timer = 1.2; }
    } else if (this.state === 'idle') {
      this.timer -= dt;
      if (this.timer <= 0) this._scheduleAttack(player);
    } else if (this.state === 'telegraph') {
      this.pending.t -= dt;
      if (this.pending.t <= 0) this._launch(player);
    } else if (this.state === 'transition') {
      this.timer -= dt;
      if (this.timer <= 0) { this.state = 'idle'; this.timer = 1.0; }
    } else if (this.state === 'charging') {
      const c = this.charge;
      c.t += dt;
      const f = Math.min(1, c.t / c.dur);
      this.x = c.fx + c.dirx * c.dist * f;
      this.z = c.fz + c.dirz * c.dist * f;
      const lim = BOSS.arenaRadius;
      const r = Math.hypot(this.x, this.z);
      if (r > lim) { this.x *= lim / r; this.z *= lim / r; }
      this.y += (2.0 - this.y) * Math.min(1, dt * 8);
      this._chargeHit(player);
      if (f >= 1) {
        this.charge = null;
        this.state = 'exposed';
        this.timer = BOSS.exposedTime;
        this._orbit = Math.asin(Math.max(-1, Math.min(1, this.x / 8.5)));
        this._emit({ t: 'exposed' });
      }
    } else if (this.state === 'exposed') {
      this.timer -= dt;
      if (this.timer <= 0) { this.state = 'idle'; this.timer = BOSS.interval[3] * 0.6; }
    }

    // Pemain menyerang bos langsung dengan Air Dash (fase 3)
    if (ph === 3 && player.dashTimer > 0 && this.hittable) {
      const d3 = Math.hypot(player.pos.x - this.x, player.pos.y - this.y, player.pos.z - this.z);
      if (d3 < 2.8) {
        this._hit();
        player.vel.x *= -0.7; player.vel.z *= -0.7; player.vel.y = 9;
      }
    }

    this._updateHazards(dt, player);
  }

  _hurt(player, dx, dz, src) {
    const l = Math.max(0.1, Math.hypot(dx, dz));
    if (player.takeDamage(1, { x: dx / l, z: dz / l })) this._emit({ t: 'hurtPlayer', src });
  }

  _chargeHit(player) {
    if (player.dead) return;
    const d = Math.hypot(player.pos.x - this.x, player.pos.y + 0.7 - this.y, player.pos.z - this.z);
    if (d < 2.6 && player.dashTimer <= 0) this._hurt(player, player.pos.x - this.x, player.pos.z - this.z, 'charge');
  }

  _updateHazards(dt, player) {
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const s = this.shocks[i];
      s.radius += s.speed * dt;
      const pd = Math.hypot(player.pos.x - s.x, player.pos.z - s.z);
      if (Math.abs(pd - s.radius) < 0.75 && player.pos.y < 0.85) this._hurt(player, player.pos.x - s.x, player.pos.z - s.z, 'shock');
      if (s.radius >= s.maxR) this.shocks.splice(i, 1);
    }
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.age += dt;
      if (z.age > z.warm && z.age < z.warm + z.live) {
        if (Math.hypot(player.pos.x - z.x, player.pos.z - z.z) < z.r && player.pos.y < 2.2) this._hurt(player, player.pos.x - z.x, player.pos.z - z.z, 'rain');
      }
      if (z.age >= z.warm + z.live) this.zones.splice(i, 1);
    }
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      if (!b) continue; // _hit() dapat mengosongkan daftar saat transisi fase
      b.life -= dt;
      let remove = b.life <= 0;
      if (b.reflected) {
        const dx = this.x - b.x, dz = this.z - b.z, d = Math.max(0.01, Math.hypot(dx, dz));
        b.x += (dx / d) * 18 * dt; b.z += (dz / d) * 18 * dt;
        b.y += (this.y - b.y) * Math.min(1, 6 * dt);
        if (d < 2.2) { remove = true; this._hit(); }
      } else {
        b.x += b.vx * dt; b.z += b.vz * dt;
        if (Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < 1.1 && Math.abs(player.pos.y - b.y) < 1.2) {
          remove = true;
          this._hurt(player, b.vx, b.vz, 'bomb');
        }
        if (Math.hypot(b.x, b.z) > 24) remove = true;
      }
      if (remove) { const idx = this.bombs.indexOf(b); if (idx >= 0) this.bombs.splice(idx, 1); }
    }
  }

  drain() { const e = this.events.slice(); this.events.length = 0; return e; }
}
