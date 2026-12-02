import test from 'node:test';
import assert from 'node:assert/strict';
import { PlatformSet } from '../../src/logic/Platforms.js';
import { PlayerPhysics } from '../../src/logic/PlayerPhysics.js';
import { InputLatch } from '../../src/logic/InputLatch.js';
import { AdaptiveScaler } from '../../src/logic/Quality.js';
import { makeWorld, run, groundedPlayer } from './helpers.mjs';

test('platform bergerak membawa pemain (carry konsisten per tick)', () => {
  const env = makeWorld([{ id: 'm', type: 'box', x: 0, y: 0, z: 0, w: 6, d: 6, h: 0.8, move: { ax: 4, ay: 0, az: 0, speed: 1.4, phase: 0 } }]);
  const pl = groundedPlayer(env);
  const p = env.ps.byId.get('m');
  assert.ok(pl.grounded);
  const rel0 = pl.pos.x - p.x;
  run(pl, env, 3, () => ({}));
  assert.ok(pl.grounded, 'tetap berpijak di platform');
  assert.ok(Math.abs(pl.pos.x - p.x - rel0) < 0.15, `offset relatif konstan: ${rel0} -> ${pl.pos.x - p.x}`);
});

test('pause aman: update platform dengan dt=0 tidak menggeser/teleport', () => {
  const ps = new PlatformSet();
  const m = ps.add({ id: 'm', type: 'box', x: 0, y: 0, z: 0, w: 4, d: 4, h: 1, move: { ax: 4, ay: 0, az: 0, speed: 1, phase: 1 } });
  ps.update(1 / 60);
  const x = m.x;
  for (let i = 0; i < 100; i++) ps.update(0);
  assert.equal(m.x, x);
  assert.equal(m.dx, 0);
});

test('platform kotak tidak bisa ditembus dari samping', () => {
  const env = makeWorld([
    { id: 'floor', type: 'cylinder', x: 0, y: -5, z: 0, r: 40, h: 3 },
    { id: 'b', type: 'box', x: 10, y: 0, z: 0, w: 4, d: 4, h: 6 }
  ]);
  const pl = new PlayerPhysics(); pl.reset({ x: 0, y: -4.9, z: 0 });
  run(pl, env, 2, () => ({ wishX: 1, sprint: true }));
  assert.ok(pl.pos.x < 10 - 2 + 0.01, `x=${pl.pos.x}`);
});

test('benturan kepala dari bawah menghentikan lompatan', () => {
  const env = makeWorld([
    { id: 'floor', type: 'cylinder', x: 0, y: 0, z: 0, r: 40, h: 3 },
    { id: 'ceil', type: 'box', x: 0, y: 3.2, z: 0, w: 10, d: 10, h: 0.5 }
  ]);
  const pl = groundedPlayer(env);
  let maxY = 0;
  run(pl, env, 1, (i) => { maxY = Math.max(maxY, pl.pos.y); return { jumpPressed: i === 0, jumpHeld: true }; });
  assert.ok(maxY < 3.2 - 1.45 + 0.05, `kepala menabrak: maxY=${maxY}`);
});

test('jembatan hantu hanya padat setelah Gelombang & kembali tembus', () => {
  const ps = new PlatformSet();
  const g = ps.add({ id: 'g', type: 'box', x: 0, y: 0, z: 0, w: 4, d: 4, h: 0.6, ghost: true });
  assert.equal(ps.isSolid(g), false);
  ps.makeSolid(g, 6);
  assert.equal(ps.isSolid(g), true);
  for (let i = 0; i < 60 * 6.1; i++) ps.update(1 / 60);
  assert.equal(ps.isSolid(g), false);
});

test('kamera tidak berakhir di dalam geometri padat', () => {
  const ps = new PlatformSet();
  ps.add({ id: 'wall', type: 'cylinder', x: 0, y: 0, z: -10, r: 5, h: 8 });
  const out = { x: 0, y: 0, z: 0 };
  for (const piv of [{ x: 0, y: 1, z: 0 }, { x: 3, y: -2, z: -3 }]) {
    ps.constrainCamera(piv, { x: 0, y: 0.5, z: -20 }, out);
    assert.equal(ps.pointInside(out.x, out.y, out.z, 0.0), false, JSON.stringify(out));
  }
});

test('InputLatch: tekan tanpa fixed-step tidak hilang; hanya 1 step yang menerima', () => {
  const l = new InputLatch();
  l.press('Space'); l.release('Space'); // ditekan & dilepas dalam frame tanpa step
  assert.equal(l.wasPressed('Space'), true, 'masih tertahan menunggu step');
  assert.equal(l.isHeld('Space'), false);
  l.endStep();
  assert.equal(l.wasPressed('Space'), false, 'dikonsumsi sekali');
  l.press('Space'); l.press('Space'); // key repeat tidak menambah edge
  l.endStep(); l.press('Space');
  assert.equal(l.wasPressed('Space'), false, 'repeat saat ditahan bukan edge baru');
});

test('AdaptiveScaler menurunkan resolusi saat FPS rendah dan menaikkan saat stabil', () => {
  const s = new AdaptiveScaler({ window: 30 });
  let changed = false;
  for (let i = 0; i < 30; i++) changed = s.tick(1 / 25) || changed;
  assert.ok(changed && s.scale < 1);
  const low = s.scale;
  for (let i = 0; i < 30; i++) s.tick(1 / 120);
  assert.ok(s.scale > low);
  s.enabled = false; const k = s.scale;
  for (let i = 0; i < 60; i++) s.tick(1 / 10);
  assert.equal(s.scale, k);
});
