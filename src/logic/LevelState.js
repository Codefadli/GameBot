import { PlatformSet } from './Platforms.js';
import { EnemySet } from './Enemies.js';
import { WAVE } from '../config.js';

/**
 * Seluruh logika gameplay satu level (murni): platform, puzzle, koleksi, musuh biasa, arus angin.
 * Visual (Three.js) hanya membaca state ini.
 */
export class LevelState {
  constructor(def, savedSeeds = []) {
    this.def = def;
    this.events = [];
    this.platforms = new PlatformSet();
    this.enemies = new EnemySet();

    for (const i of def.islands) {
      this.platforms.add({
        id: i.id, type: 'cylinder', x: i.x, y: i.y, z: i.z, r: i.r,
        h: i.bouncy ? 0.45 : i.h + 0.45, bouncy: i.bouncy ? i.bounceVel || 18.5 : 0, requires: i.requires
      });
    }
    for (const b of def.boxes) {
      this.platforms.add({ id: b.id, type: 'box', x: b.x, y: b.y, z: b.z, w: b.w, d: b.d, h: b.h, ghost: b.ghost, locked: b.locked, move: b.move });
    }

    this.updrafts = def.updrafts.map((u) => ({ ...u }));
    this.seeds = def.seeds.map((s, i) => ({ ...s, idx: i, collected: !!savedSeeds[i], pre: !!savedSeeds[i] }));
    this.coins = def.coins.map(([x, y, z], i) => ({ id: i, x, y, z, collected: false }));
    this.checkpoints = def.checkpoints.map((c, i) => ({ ...c, id: i, activated: false }));
    this.hints = (def.hints || []).map((h) => ({ ...h, done: false }));
    this.portal = def.portal ? { ...def.portal, active: false } : null;

    const pz = def.puzzles || {};
    this.switches = (pz.runeSwitches || []).map((s) => ({ ...s, active: false }));
    this.blocks = (pz.pushBlocks || []).map((b) => {
      const isl = this.platforms.byId.get(b.island);
      return { ...b, y: isl.y + b.size / 2, vx: 0, vz: 0, homeX: b.x, homeZ: b.z, isl };
    });
    this.crystals = (pz.crystals || []).map((c) => ({ ...c, lit: false }));
    this.groups = (pz.groups || []).map((g) => ({ ...g, open: false }));
    this.platforms.blockers = this.blocks.map((b) => ({ x: b.x, z: b.z, r: b.size * 0.55, top: b.y + b.size / 2, ref: b }));

    this.coinsCollected = 0;
    this.refreshPortal(false);
  }

  get seedsCollected() { return this.seeds.filter((s) => s.collected).length; }
  get totalSeeds() { return this.seeds.length; }

  refreshPortal(emit = true) {
    if (this.portal && !this.portal.active && this.totalSeeds > 0 && this.seedsCollected >= this.totalSeeds) {
      this.portal.active = true;
      if (emit) this.events.push({ t: 'portalOpen', x: this.portal.x, y: this.portal.y, z: this.portal.z });
    }
  }

  getUpdraft(pos) {
    for (const u of this.updrafts) {
      if (Math.hypot(pos.x - u.x, pos.z - u.z) <= u.r && pos.y >= u.y - 0.5 && pos.y <= u.y + u.height) return u.strength;
    }
    return 0;
  }

  resolve(pl) { return this.platforms.resolve(pl); }

  /** Gelombang Kristal dari posisi pemain. */
  onWave(o) {
    for (const p of this.platforms.list) {
      if (!p.ghost || p.locked) continue;
      if (Math.hypot(o.x - p.x, o.z - p.z) < WAVE.bridgeRange) {
        this.platforms.makeSolid(p, WAVE.bridgeSolidTime);
        this.events.push({ t: 'ghostSolid', id: p.id, x: p.x, y: p.y, z: p.z });
      }
    }
    for (const b of this.blocks) {
      const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz);
      if (d < WAVE.blockRange && d > 0.01) {
        b.vx = (dx / d) * WAVE.blockPush;
        b.vz = (dz / d) * WAVE.blockPush;
        this.events.push({ t: 'blockPush', x: b.x, y: b.y, z: b.z });
      }
    }
    for (const c of this.crystals) {
      if (!c.lit && Math.hypot(o.x - c.x, o.z - c.z) < WAVE.crystalRange && Math.abs(o.y - c.y) < 4) {
        c.lit = true;
        this.events.push({ t: 'crystal', id: c.id, x: c.x, y: c.y, z: c.z });
      }
    }
    for (const g of this.groups) {
      if (g.open) continue;
      const members = this.crystals.filter((c) => c.group === g.id);
      if (members.length && members.every((c) => c.lit)) {
        g.open = true;
        const plat = this.platforms.byId.get(g.opens);
        if (plat) {
          this.platforms.makeSolid(plat, Infinity);
          this.events.push({ t: 'gateOpen', id: plat.id, x: plat.x, y: plat.y, z: plat.z });
        }
      }
    }
  }

  /** Kembalikan blok yang belum menekan sakelar (recovery setelah pemain jatuh/respawn). */
  resetPuzzles() {
    for (const b of this.blocks) {
      if (this.switches.some((s) => s.active && Math.hypot(b.x - s.x, b.z - s.z) < 1.35)) continue;
      b.x = b.homeX; b.z = b.homeZ; b.vx = b.vz = 0;
    }
  }

  /** Dipanggil SEBELUM player.step agar pergerakan platform & carry konsisten dalam satu tick. */
  prepare(dt) { this.platforms.update(dt); this._prepared = true; }

  fixedUpdate(dt, player) {
    if (!this._prepared) this.platforms.update(dt);
    this._prepared = false;

    for (const b of this.blocks) {
      b.x += b.vx * dt; b.z += b.vz * dt;
      const damp = Math.exp(-8 * dt);
      b.vx *= damp; b.vz *= damp;
      // Terkunci di atas pulau — tidak bisa jatuh ke udara (anti-softlock)
      const lim = b.isl.r - b.size * 0.75;
      const dx = b.x - b.isl.x, dz = b.z - b.isl.z, d = Math.hypot(dx, dz);
      if (d > lim) { b.x = b.isl.x + (dx / d) * lim; b.z = b.isl.z + (dz / d) * lim; b.vx = b.vz = 0; }
      for (const s of this.switches) {
        if (!s.active && Math.hypot(b.x - s.x, b.z - s.z) < 1.35) {
          s.active = true;
          const plat = this.platforms.byId.get(s.opens);
          if (plat) this.platforms.makeSolid(plat, Infinity);
          this.events.push({ t: 'rune', x: s.x, y: s.y, z: s.z, opens: s.opens });
        }
      }
    }
    this.platforms.blockers.forEach((bl) => { bl.x = bl.ref.x; bl.z = bl.ref.z; });

    for (const cp of this.checkpoints) {
      if (!cp.activated && Math.hypot(player.pos.x - cp.x, player.pos.z - cp.z) < 2.2 && Math.abs(player.pos.y - cp.y) < 2.5) {
        cp.activated = true;
        player.spawn = { x: cp.x, y: cp.y + 1.5, z: cp.z };
        this.events.push({ t: 'checkpoint', id: cp.id, x: cp.x, y: cp.y, z: cp.z });
      }
    }
    for (const c of this.coins) {
      if (c.collected) continue;
      if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 1.35 && Math.abs(player.pos.y + 0.7 - c.y) < 1.5) {
        c.collected = true; this.coinsCollected++;
        this.events.push({ t: 'coin', id: c.id, x: c.x, y: c.y, z: c.z });
      }
    }
    for (const s of this.seeds) {
      if (s.collected) continue;
      if (Math.hypot(player.pos.x - s.x, player.pos.z - s.z) < 1.65 && Math.abs(player.pos.y + 0.8 - s.y) < 1.8) {
        s.collected = true;
        this.events.push({ t: 'seed', id: s.id, idx: s.idx, x: s.x, y: s.y, z: s.z });
        this.refreshPortal();
      }
    }
    for (const h of this.hints) {
      if (!h.done && Math.hypot(player.pos.x - h.x, player.pos.z - h.z) < h.r && Math.abs(player.pos.y - h.y) < 4) {
        h.done = true;
        this.events.push({ t: 'hint', text: h.text });
      }
    }
    if (this.portal && this.portal.active) {
      const p = this.portal;
      if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 2.1 && Math.abs(player.pos.y - p.y) < 2.6) {
        this.events.push({ t: 'portalEnter' });
      }
    }

    this.enemies.update(dt, player);
    if (this.enemies.events.length) {
      this.events.push(...this.enemies.events);
      this.enemies.events.length = 0;
    }
  }

  drain() { const e = this.events.slice(); this.events.length = 0; return e; }
}
