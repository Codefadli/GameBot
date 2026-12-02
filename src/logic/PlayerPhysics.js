import { PHYS } from '../config.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Fisika pemain (murni, tanpa Three.js). Dijalankan pada fixed timestep 60 Hz.
 * `env` harus menyediakan: getUpdraft(pos) -> number, resolve(player) -> {landingSpeed,bounced}
 * Peristiwa (event) dikumpulkan di `events` dan dikuras oleh Game tiap tick.
 */
export class PlayerPhysics {
  constructor() {
    this.pos = { x: 0, y: 3, z: 0 };
    this.prevPos = { x: 0, y: 3, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.spawn = { x: 0, y: 3, z: 0 };
    this.radius = PHYS.radius;
    this.height = PHYS.height;
    this.maxHp = PHYS.maxHp;
    this.events = [];
    this.reset({ x: 0, y: 3, z: 0 });
  }

  reset(spawn) {
    this.spawn = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.pos = { ...this.spawn };
    this.prevPos = { ...this.spawn };
    this.vel = { x: 0, y: 0, z: 0 };
    this.hp = this.maxHp;
    this.dead = false;
    this.yaw = 0;
    this.grounded = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.gliding = false;
    this.glideStamina = PHYS.glideStamina;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashAvailable = true;
    this.waveCooldown = 0;
    this.invuln = 0;
    this.onUpdraft = false;
    this.groundPlatform = null;
    this.events.length = 0;
  }

  respawn() {
    this.pos = { ...this.spawn };
    this.prevPos = { ...this.spawn };
    this.vel = { x: 0, y: 0, z: 0 };
    this.gliding = false;
    this.dashTimer = 0;
    this.invuln = PHYS.respawnInvuln;
    this.glideStamina = PHYS.glideStamina;
    this.events.push({ t: 'respawn' });
  }

  takeDamage(amount = 1, knock = null) {
    if (this.invuln > 0 || this.dead) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = PHYS.invuln;
    this.events.push({ t: 'hurt' });
    if (knock) {
      this.vel.x = knock.x * 9;
      this.vel.z = knock.z * 9;
      this.vel.y = 8.5;
      this.grounded = false;
    }
    if (this.hp <= 0) {
      this.dead = true;
      this.events.push({ t: 'died' });
    }
    return true;
  }

  heal(n = 1) { this.hp = Math.min(this.maxHp, this.hp + n); }

  get hSpeed() { return Math.hypot(this.vel.x, this.vel.z); }

  /**
   * @param intent {wishX,wishZ,jumpPressed,jumpHeld,glideHeld,sprint,wave,dash}  wish = arah dunia (panjang 0..1)
   * @param ab {wave:boolean,dash:boolean}
   */
  step(dt, intent, env, ab) {
    if (this.dead) return;
    const p = this.pos;
    this.prevPos.x = p.x; this.prevPos.y = p.y; this.prevPos.z = p.z;

    this.invuln = Math.max(0, this.invuln - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.waveCooldown = Math.max(0, this.waveCooldown - dt);

    const wl = Math.min(1, Math.hypot(intent.wishX, intent.wishZ));
    const dirX = wl > 0.001 ? intent.wishX / Math.hypot(intent.wishX, intent.wishZ) : 0;
    const dirZ = wl > 0.001 ? intent.wishZ / Math.hypot(intent.wishX, intent.wishZ) : 0;

    // Coyote time & jump buffering
    this.coyote = this.grounded ? PHYS.coyote : Math.max(0, this.coyote - dt);
    this.jumpBuffer = intent.jumpPressed ? PHYS.jumpBuffer : Math.max(0, this.jumpBuffer - dt);

    // Gelombang Kristal
    if (intent.wave && ab.wave && this.waveCooldown <= 0) {
      this.waveCooldown = PHYS.waveCooldown;
      this.events.push({ t: 'wave', x: p.x, y: p.y, z: p.z });
      if (env.onWave) env.onWave(p);
    }

    // Air Dash (hanya di udara, 1x per pendaratan + cooldown)
    if (intent.dash && ab.dash && !this.grounded && this.dashCooldown <= 0 && this.dashAvailable && this.dashTimer <= 0) {
      const fx = wl > 0.1 ? dirX : -Math.sin(this.yaw);
      const fz = wl > 0.1 ? dirZ : -Math.cos(this.yaw);
      this.dashTimer = PHYS.dashTime;
      this.dashCooldown = PHYS.dashCooldown;
      this.dashAvailable = false;
      this.gliding = false;
      this.vel.x = fx * PHYS.dashSpeed;
      this.vel.z = fz * PHYS.dashSpeed;
      this.vel.y = PHYS.dashLift;
      this.yaw = Math.atan2(-fx, -fz);
      this.events.push({ t: 'dash', dx: fx, dz: fz });
    }

    // Gerak horizontal
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
    } else {
      const maxSpeed = (intent.sprint ? PHYS.sprintSpeed : PHYS.walkSpeed) * Math.max(wl, 0.0001);
      const accel = this.grounded ? PHYS.groundAccel : PHYS.airAccel;
      const friction = this.grounded ? PHYS.groundFriction : PHYS.airFriction;
      if (wl > 0.01) {
        const before = Math.hypot(this.vel.x, this.vel.z);
        this.vel.x += dirX * accel * dt;
        this.vel.z += dirZ * accel * dt;
        const hs = Math.hypot(this.vel.x, this.vel.z);
        if (hs > maxSpeed) {
          // Kelebihan kecepatan (sisa dash/pantulan) meluruh halus; selain itu dijepit ke batas.
          const target = before > maxSpeed ? Math.max(maxSpeed, before - PHYS.overspeedDecay * dt) : maxSpeed;
          this.vel.x *= target / hs;
          this.vel.z *= target / hs;
        }
        const targetYaw = Math.atan2(-dirX, -dirZ);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, PHYS.turnRate * dt);
        this.turnDiff = diff;
      } else {
        const damp = Math.exp(-friction * dt);
        this.vel.x *= damp;
        this.vel.z *= damp;
        this.turnDiff = 0;
      }
    }

    // Lompat
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.vel.y = PHYS.jumpVel;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.events.push({ t: 'jump' });
    }

    // Tinggi lompat variabel
    if (!intent.jumpHeld && this.vel.y > PHYS.jumpCutThreshold && this.dashTimer <= 0) {
      this.vel.y -= PHYS.jumpCutGravity * dt;
    }

    // Glide
    const glideHeld = intent.jumpHeld || intent.glideHeld;
    const up = env.getUpdraft ? env.getUpdraft(p) : 0;
    this.onUpdraft = up > 0;
    const wasGliding = this.gliding;
    this.gliding =
      !this.grounded && glideHeld && this.vel.y < PHYS.glideTrigger && this.dashTimer <= 0 &&
      (this.glideStamina > 0 || this.onUpdraft);
    if (this.gliding && !this.onUpdraft) this.glideStamina = Math.max(0, this.glideStamina - dt);
    if (this.grounded) this.glideStamina = Math.min(PHYS.glideStamina, this.glideStamina + PHYS.glideRegen * dt);
    if (this.gliding && !wasGliding) this.events.push({ t: 'glideStart' });
    if (!this.gliding && wasGliding) this.events.push({ t: 'glideEnd' });

    // Arus angin / gravitasi
    if (up > 0) {
      const boost = this.gliding ? up * PHYS.updraftBoostGlide : up * PHYS.updraftBoostNormal;
      this.vel.y += (boost - this.vel.y) * Math.min(1, 7 * dt);
      this.grounded = false;
      this.dashAvailable = true;
    } else if (this.dashTimer <= 0) {
      const g = this.gliding ? PHYS.glideGravity : this.vel.y < 0 ? PHYS.gravityDown : PHYS.gravityUp;
      this.vel.y -= g * dt;
      if (this.gliding && this.vel.y < PHYS.glideMaxFall) this.vel.y = PHYS.glideMaxFall;
      if (this.vel.y < PHYS.terminalVel) this.vel.y = PHYS.terminalVel;
    }

    // Integrasi + tabrakan
    const wasGrounded = this.grounded;
    p.x += this.vel.x * dt;
    p.y += this.vel.y * dt;
    p.z += this.vel.z * dt;
    const res = env.resolve(this) || { landingSpeed: 0, bounced: false };
    if (res.bounced) {
      this.dashAvailable = true;
      this.events.push({ t: 'bounce' });
    }
    if (this.grounded) {
      this.dashAvailable = true;
      if (!wasGrounded) this.events.push({ t: 'land', impact: clamp(Math.abs(res.landingSpeed) / 18, 0, 1) });
    }
  }
}
