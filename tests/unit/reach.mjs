import { PlayerPhysics } from '../../src/logic/PlayerPhysics.js';
import { PlatformSet } from '../../src/logic/Platforms.js';
import { FIXED_DT } from '../../src/config.js';

/**
 * Jarak horizontal maksimum dari tepi platform sampai pemain turun melewati ketinggian dy
 * (relatif terhadap permukaan platform asal), dengan lompat-lari + glide (+ air dash opsional).
 * Memakai fisika asli (PlayerPhysics), bukan rumus perkiraan.
 */
export function maxReach(dy, { dash = false, jumpVel = null, glide = true } = {}) {
  let best = 0;
  const dashTicks = dash ? Array.from({ length: 30 }, (_, i) => i * 3) : [-1];
  for (const dt0 of dashTicks) {
    const ps = new PlatformSet();
    ps.add({ id: 'a', type: 'box', x: -60, y: 0, z: 0, w: 120, d: 30, h: 3 });
    const env = { getUpdraft: () => 0, resolve: (p) => ps.resolve(p), onWave: () => {} };
    const pl = new PlayerPhysics();
    pl.reset({ x: -40, y: 0.2, z: 0 });
    let jumpedAt = -1, reach = 0, prevAbove = false;
    for (let i = 0; i < 60 * 8; i++) {
      const nearEdge = pl.pos.x > -0.35;
      const inAir = jumpedAt >= 0;
      const intent = {
        wishX: 1, wishZ: 0, sprint: true,
        jumpPressed: nearEdge && !inAir && pl.grounded, jumpHeld: true, glideHeld: glide,
        dash: inAir && dash && i - jumpedAt === dt0, wave: false
      };
      pl.step(FIXED_DT, intent, env, { wave: false, dash });
      if (pl.events.some((e) => e.t === 'jump')) jumpedAt = i;
      pl.events.length = 0;
      if (inAir) {
        if (pl.pos.y >= dy) prevAbove = true;
        if (prevAbove && pl.vel.y < 0 && pl.pos.y <= dy) { reach = pl.pos.x; break; }
        if (pl.pos.y < dy - 12) break;
      }
    }
    if (reach > best) best = reach;
  }
  return best;
}

if (process.argv[1] && process.argv[1].endsWith('reach.mjs')) {
  for (const dy of [-6, -3, 0, 0.4, 1.4, 2.5]) {
    console.log(`dy=${dy}  reach=${maxReach(dy).toFixed(2)}  dash=${maxReach(dy, { dash: true }).toFixed(2)}  noGlide=${maxReach(dy, { glide: false }).toFixed(2)}`);
  }
}

/** reach terburuk dengan air dash pada berbagai waktu (pemain tidak sempurna). */
export function worstDashReach(dy) {
  let worst = Infinity;
  for (let k = 20; k <= 45; k += 5) { // dash setelah >=0.33 dtk di udara (waktu wajar)
    const ps = new PlatformSet();
    ps.add({ id: 'a', type: 'box', x: -60, y: 0, z: 0, w: 120, d: 30, h: 3 });
    const env = { getUpdraft: () => 0, resolve: (p) => ps.resolve(p) };
    const pl = new PlayerPhysics(); pl.reset({ x: -40, y: 0.2, z: 0 });
    let jumpedAt = -1, reach = 0, prevAbove = false;
    for (let i = 0; i < 480; i++) {
      const inAir = jumpedAt >= 0;
      pl.step(FIXED_DT, { wishX: 1, wishZ: 0, sprint: true, jumpPressed: pl.pos.x > -0.35 && !inAir && pl.grounded, jumpHeld: true, glideHeld: true, dash: inAir && i - jumpedAt === k, wave: false }, env, { wave: false, dash: true });
      if (pl.events.some((e) => e.t === 'jump')) jumpedAt = i;
      pl.events.length = 0;
      if (inAir) {
        if (pl.pos.y >= dy) prevAbove = true;
        if (prevAbove && pl.vel.y < 0 && pl.pos.y <= dy) { reach = pl.pos.x; break; }
        if (pl.pos.y < dy - 12) break;
      }
    }
    worst = Math.min(worst, reach);
  }
  return worst;
}
