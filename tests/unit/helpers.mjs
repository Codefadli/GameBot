import { PlayerPhysics } from '../../src/logic/PlayerPhysics.js';
import { PlatformSet } from '../../src/logic/Platforms.js';
import { FIXED_DT } from '../../src/config.js';

export const NO_INPUT = { wishX: 0, wishZ: 0, jumpPressed: false, jumpHeld: false, glideHeld: false, sprint: false, wave: false, dash: false };
export const AB_ALL = { wave: true, dash: true };

export function makeWorld(platDefs = [{ id: 'g', type: 'cylinder', x: 0, y: 0, z: 0, r: 50, h: 3 }], updraft = () => 0) {
  const ps = new PlatformSet();
  platDefs.forEach((d) => ps.add(d));
  return { ps, getUpdraft: updraft, resolve: (pl) => ps.resolve(pl), onWave: () => {} };
}

export function run(pl, env, seconds, inputFn, ab = AB_ALL) {
  const n = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < n; i++) {
    env.ps.update(FIXED_DT);
    pl.step(FIXED_DT, { ...NO_INPUT, ...inputFn(i, pl) }, env, ab);
  }
}

export function groundedPlayer(env, x = 0, z = 0) {
  const pl = new PlayerPhysics();
  pl.reset({ x, y: 0.5, z });
  run(pl, env, 0.5, () => ({}));
  return pl;
}
