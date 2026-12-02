/** Seluruh nilai yang dapat disetel (tuning) ada di sini. */
export const SAVE_KEY = 'lumo_lentera_save_v2';
export const LEGACY_SAVE_KEY = 'lumo_lentera_save_v1';
export const SAVE_VERSION = 2;

export const TOTAL_AREAS = 4;
export const SEEDS_PER_AREA = 3;
export const TOTAL_SEEDS = 9;

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.1;
export const MAX_STEPS_PER_FRAME = 5;
export const FALL_Y = -9.5;

export const PHYS = {
  walkSpeed: 9.2,
  sprintSpeed: 12.6,
  groundAccel: 68,
  airAccel: 34,
  groundFriction: 11.5,
  airFriction: 2.6,
  overspeedDecay: 40,
  jumpVel: 13.8,
  jumpCutGravity: 48,
  jumpCutThreshold: 4.5,
  gravityUp: 32,
  gravityDown: 52,
  terminalVel: -38,
  coyote: 0.14,
  jumpBuffer: 0.14,
  glideGravity: 9.5,
  glideMaxFall: -3.2,
  glideTrigger: -0.5,
  glideStamina: 2.6,
  glideRegen: 3.0,
  updraftBoostGlide: 1.35,
  updraftBoostNormal: 0.85,
  dashSpeed: 21.5,
  dashTime: 0.22,
  dashCooldown: 0.85,
  dashLift: 3.2,
  waveCooldown: 0.45,
  invuln: 1.35,
  respawnInvuln: 1.4,
  turnRate: 14,
  radius: 0.62,
  height: 1.45,
  maxHp: 5
};

export const WAVE = { bridgeRange: 13.5, blockRange: 4.5, crystalRange: 6.5, bombRange: 4.5, bridgeSolidTime: 6, blockPush: 11 };

export const QUALITY_PRESETS = {
  low: { dprCap: 1, shadows: false, shadowMap: 512, bloom: false, grade: false, particleCap: 80, decor: 0.35, fogFar: 0.8 },
  medium: { dprCap: 1.5, shadows: true, shadowMap: 1024, bloom: true, bloomStrength: 0.18, grade: true, particleCap: 160, decor: 0.7, fogFar: 1 },
  high: { dprCap: 2, shadows: true, shadowMap: 2048, bloom: true, bloomStrength: 0.3, grade: true, particleCap: 240, decor: 1, fogFar: 1 }
};

export const DEFAULT_SETTINGS = {
  quality: 'medium',
  master: 0.9,
  music: 0.45,
  sfx: 0.75,
  muted: false,
  sensitivity: 1,
  touchMode: 'auto',
  adaptive: true
};

export const CONTROLS_TEXT = [
  ['Bergerak', 'WASD / Panah • Stik kiri • Joystick sentuh'],
  ['Lari', 'Shift • RB/RT • Tombol LARI'],
  ['Lompat', 'Spasi • A • Tombol LOMPAT (tahan = lompat tinggi)'],
  ['Melayang (Glide)', 'Tahan Spasi saat jatuh • Tahan A • Tombol MELAYANG'],
  ['Air Dash (Area 3+)', 'X / C • B • Tombol DASH (di udara)'],
  ['Gelombang Kristal (Area 2+)', 'E / F / Klik Kanan • X (pad) • Tombol GELOMBANG'],
  ['Petunjuk Kipi', 'H • Tombol 💡'],
  ['Kamera', 'Seret mouse • Q / R • Stik kanan • Seret layar (sentuh)'],
  ['Jeda', 'Esc / P • Start • Tombol ⏸'],
  ['Lanjut dialog', 'Enter / Spasi / klik Lanjut']
];
