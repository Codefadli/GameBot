import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerPhysics } from '../../src/logic/PlayerPhysics.js';
import { PHYS, FIXED_DT } from '../../src/config.js';
import { makeWorld, run, groundedPlayer, AB_ALL } from './helpers.mjs';

test('pemain mendarat dan diam di tanah', () => {
  const env = makeWorld();
  const pl = groundedPlayer(env);
  assert.equal(pl.grounded, true);
  assert.ok(Math.abs(pl.pos.y) < 1e-6);
});

test('lompat: tinggi penuh vs dipotong (variable jump)', () => {
  const env = makeWorld();
  const apex = (hold) => {
    const pl = groundedPlayer(env); let max = 0;
    run(pl, env, 1.0, (i) => { max = Math.max(max, pl.pos.y); return { jumpPressed: i === 0, jumpHeld: hold ? true : i < 3 }; });
    return max;
  };
  const full = apex(true), cut = apex(false);
  assert.ok(full > 2.5 && full < 3.6, `full=${full}`);
  assert.ok(cut < full * 0.7, `cut=${cut} full=${full}`);
});

test('coyote time: lompat masih bisa sesaat setelah meninggalkan tepi', () => {
  const env = makeWorld([{ id: 'p', type: 'cylinder', x: 0, y: 0, z: 0, r: 3, h: 3 }]);
  const pl = groundedPlayer(env);
  let jumped = false;
  // lari ke tepi
  run(pl, env, 1.2, (i) => { if (pl.events.some((e) => e.t === 'jump')) jumped = true; pl.events.length = 0; return { wishX: 1, wishZ: 0, sprint: true }; });
  assert.ok(pl.pos.y < 0 || !pl.grounded, 'sudah jatuh dari tepi');
  // reset: berdiri lagi, lari keluar lalu tekan lompat ~0.08s setelah tepi
  const p2 = groundedPlayer(env);
  let off = -1, t = 0; p2.events.length = 0;
  run(p2, env, 1.5, (i) => {
    if (off < 0 && !p2.grounded) off = i;
    const press = off >= 0 && i === off + 4; // ~0.067s
    return { wishX: 1, sprint: true, jumpPressed: press, jumpHeld: true };
  });
  assert.ok(p2.events.some((e) => e.t === 'jump'), 'lompat coyote terjadi');
});

test('coyote time kedaluwarsa setelah 0.14s', () => {
  const env = makeWorld([{ id: 'p', type: 'cylinder', x: 0, y: 0, z: 0, r: 3, h: 3 }]);
  const p2 = groundedPlayer(env); let off = -1; p2.events.length = 0;
  run(p2, env, 1.5, (i) => {
    if (off < 0 && !p2.grounded) off = i;
    return { wishX: 1, sprint: true, jumpPressed: off >= 0 && i === off + 14, jumpHeld: true };
  });
  assert.ok(!p2.events.some((e) => e.t === 'jump'));
});

test('jump buffer: tekan lompat sesaat sebelum mendarat -> langsung melompat', () => {
  const env = makeWorld();
  const pl = new PlayerPhysics(); pl.reset({ x: 0, y: 1.0, z: 0 });
  let landed = -1, jumpedAfterLand = false;
  run(pl, env, 1, (i) => {
    const dist = pl.pos.y;
    return { jumpPressed: dist < 0.25 && dist > 0.1 && landed < 0 && pl.vel.y < 0 && i % 1 === 0 && !jumpedAfterLand && pl.events.length === 0 };
  });
  assert.ok(pl.events.some((e) => e.t === 'land'));
  assert.ok(pl.events.some((e) => e.t === 'jump'), 'buffer menghasilkan lompat saat mendarat');
});

test('glide mengurangi kecepatan jatuh & stamina terbatas', () => {
  const env = makeWorld([{ id: 'p', type: 'cylinder', x: 0, y: 0, z: 0, r: 2, h: 3 }]);
  const pl = new PlayerPhysics(); pl.reset({ x: 0, y: 60, z: 0 });
  let minVy = 0, glideFrames = 0, stopped = false;
  run(pl, env, 6, () => {
    if (pl.gliding) glideFrames++;
    return { jumpHeld: true };
  });
  assert.ok(glideFrames * FIXED_DT <= PHYS.glideStamina + 0.1, `glide ${glideFrames * FIXED_DT}s`);
  assert.ok(glideFrames * FIXED_DT > 2, 'glide cukup lama');
  // selama glide vel.y >= glideMaxFall
  const pl2 = new PlayerPhysics(); pl2.reset({ x: 0, y: 60, z: 0 });
  run(pl2, env, 1.2, () => { if (pl2.gliding) minVy = Math.min(minVy, pl2.vel.y); return { jumpHeld: true }; });
  assert.ok(minVy >= PHYS.glideMaxFall - 1e-6, `minVy=${minVy}`);
});

test('air dash: arah dari input, cooldown & hanya sekali per udara, tidak di tanah', () => {
  const env = makeWorld();
  const pl = new PlayerPhysics(); pl.reset({ x: 0, y: 10, z: 0 });
  let dashes = 0;
  run(pl, env, 0.5, () => { dashes += pl.events.filter((e) => e.t === 'dash').length; pl.events.length = 0; return { wishX: 1, dash: true }; });
  assert.equal(dashes, 1);
  assert.ok(pl.pos.x > 3, `maju ${pl.pos.x}`);
  const g = groundedPlayer(env); g.events.length = 0;
  run(g, env, 0.2, () => ({ dash: true }));
  assert.ok(!g.events.some((e) => e.t === 'dash'));
  const off = new PlayerPhysics(); off.reset({ x: 0, y: 10, z: 0 });
  run(off, env, 0.2, () => ({ dash: true }), { wave: false, dash: false });
  assert.ok(!off.events.some((e) => e.t === 'dash'), 'dash terkunci jika kemampuan belum dibuka');
});

test('kecepatan jatuh dibatasi (anti-tunneling) & mendarat di platform tipis', () => {
  const env = makeWorld([{ id: 'p', type: 'box', x: 0, y: 0, z: 0, w: 4, d: 4, h: 0.6 }]);
  const pl = new PlayerPhysics(); pl.reset({ x: 0, y: 400, z: 0 });
  let minVy = 0;
  run(pl, env, 13, () => { minVy = Math.min(minVy, pl.vel.y); return {}; });
  assert.ok(minVy >= PHYS.terminalVel - 1e-6);
  assert.ok(pl.grounded && Math.abs(pl.pos.y) < 1e-6, `y=${pl.pos.y}`);
});

test('gerak stabil antar FPS: jarak tempuh 1 detik konstan (fixed step)', () => {
  const env = makeWorld();
  const pl = groundedPlayer(env);
  const x0 = pl.pos.x;
  run(pl, env, 1, () => ({ wishX: 1, sprint: true }));
  const d = Math.hypot(pl.pos.x - x0, pl.pos.z);
  assert.ok(d > 9 && d < 13, `d=${d}`);
});

test('damage: invulnerability & kematian', () => {
  const pl = new PlayerPhysics(); pl.reset({ x: 0, y: 0, z: 0 });
  assert.equal(pl.takeDamage(1), true);
  assert.equal(pl.takeDamage(1), false);
  pl.invuln = 0;
  pl.hp = 1;
  pl.takeDamage(1);
  assert.equal(pl.dead, true);
});
