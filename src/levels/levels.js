/**
 * Data level (murni, tanpa Three.js). Koordinat: y = tinggi permukaan atas platform.
 * Dipakai oleh LevelState (logika), World (visual) dan tes solvabilitas.
 */
const isl = (id, x, y, z, r, o = {}) => ({ id, x, y, z, r, h: o.h ?? 2.4, ...o });
const box = (id, x, y, z, w, h, d, o = {}) => ({ id, x, y, z, w, h, d, ...o });

export const LEVELS = [
  /* ===================== AREA 1 — LEMBAH EMBUN PAGI ===================== */
  {
    id: 'embun',
    name: 'Lembah Embun Pagi',
    sub: 'AREA 1 • PADANG ANGIN',
    theme: 'meadow',
    abilityHint: 'Spasi: Lompat • Tahan Spasi saat jatuh: Melayang • Shift: Lari',
    abilities: { wave: false, dash: false },
    spawn: { x: 0, y: 2, z: 0 },
    palette: { skyTop: 0x38bdf8, skyBottom: 0xfef3c7, fog: 0xdbeafe, groundTop: 0x6ee7b7, groundSide: 0x92400e, accent: 0xfda4af, cloud: 0xffffff },
    light: { hemiSky: 0xfffbeb, hemiGround: 0x6d28d9, hemiI: 0.95, dir: 0xfff7ed, dirI: 1.35, dirPos: [18, 32, 16], fogNear: 38, fogFar: 125, exposure: 1.06, tint: [1.02, 1.0, 0.96] },
    islands: [
      isl('i1', 0, 0, 0, 6.2),
      isl('i2', 0, 0.5, -14, 4.4),
      isl('i3', 7.5, 1.2, -24, 5.2),
      isl('i4', 7.5, 4.8, -44, 5.4),
      isl('i5', -3.5, 5.2, -51, 4.8),
      isl('iSide', 17.5, 4.5, -44, 3.8),
      isl('i6', -3.5, 8.8, -71, 6.5)
    ],
    boxes: [box('hill', 11.5, 2.6, -24, 2.8, 1.4, 2.8, { accent: true })],
    updrafts: [
      { x: 7.5, y: 1.2, z: -33, r: 2.8, height: 11, strength: 15.5 },
      { x: -3.5, y: 5.2, z: -59.5, r: 2.8, height: 11, strength: 16 }
    ],
    seeds: [
      { id: 's1', x: 11.5, y: 4.0, z: -24 },
      { id: 's2', x: 17.5, y: 5.8, z: -44 },
      { id: 's3', x: -3.5, y: 10.2, z: -66.5 }
    ],
    coins: [[0, 1.2, -5], [0, 1.7, -14], [4, 2.2, -20], [7.5, 6.5, -33], [7.5, 6.2, -44], [2, 6.4, -48], [-3.5, 10.2, -59.5], [-5.5, 10.0, -71], [-1.5, 10.0, -71]],
    checkpoints: [{ x: 7.5, y: 1.2, z: -24 }, { x: -3.5, y: 5.2, z: -51 }],
    portal: { x: -3.5, y: 8.8, z: -75 },
    enemies: [
      { type: 'soot', x: 0, y: 0.5, z: -14, range: 2.5 },
      { type: 'soot', x: 7.5, y: 4.8, z: -44, range: 3.2 },
      { type: 'soot', x: -3.5, y: 5.2, z: -51, range: 2.8 }
    ],
    hints: [
      { x: 0, y: 0, z: 0, r: 4, text: 'Gerakkan Lumo dengan WASD / stik / joystick.' },
      { x: 0, y: 0, z: -4.5, r: 2.5, text: 'Tekan Spasi untuk melompat. Tahan = lompat lebih tinggi!' },
      { x: 7.5, y: 1.2, z: -20, r: 3, text: 'Tahan Shift untuk berlari, lalu melompat jauh.' },
      { x: 7.5, y: 1.2, z: -28, r: 2.5, text: 'Masuk ke arus angin hangat, lalu tahan Spasi untuk melayang!' },
      { x: 7.5, y: 4.8, z: -42, r: 3, text: 'Ada Benih Cahaya di pulau samping. Cari ya!' }
    ],
    puzzles: {}
  },

  /* ===================== AREA 2 — RIMBA KABUT KRISTAL ===================== */
  {
    id: 'kristal',
    name: 'Rimba Kabut Kristal',
    sub: 'AREA 2 • HUTAN GEMA',
    theme: 'crystal',
    abilityHint: 'E: Gelombang Kristal — padatkan jembatan, dorong batu, nyalakan kristal',
    abilities: { wave: true, dash: false },
    spawn: { x: 0, y: 2, z: 0 },
    palette: { skyTop: 0x312e81, skyBottom: 0xc4b5fd, fog: 0x4c1d95, groundTop: 0x2dd4bf, groundSide: 0x475569, accent: 0xf472b6, cloud: 0xddd6fe },
    light: { hemiSky: 0xc4b5fd, hemiGround: 0x0f766e, hemiI: 0.9, dir: 0xe9d5ff, dirI: 1.1, dirPos: [14, 30, 18], fogNear: 22, fogFar: 90, exposure: 1.1, tint: [0.96, 1.0, 1.08] },
    islands: [
      isl('i1', 0, 0, 0, 6.0),
      isl('i2', 0, 0.6, -24.5, 6.8),
      isl('i3', 0, 1.5, -45.5, 5.8),
      isl('i3b', -12.5, 2.0, -45.5, 2.8, { h: 1.8 }),
      isl('i3c', 12.5, 2.0, -45.5, 2.8, { h: 1.8 }),
      isl('i4', 0, 2.8, -64.5, 6.6),
      isl('i5', 0, 3.8, -94, 6.0)
    ],
    boxes: [
      box('g1', 0, 0.2, -9.0, 3.4, 0.6, 5.2, { ghost: true }),
      box('g2', 0, 0.4, -15.5, 3.4, 0.6, 5.2, { ghost: true }),
      box('reward', 0, 1.2, -35.5, 3.8, 0.6, 6.5, { ghost: true, locked: true }),
      box('gate', 0, 2.2, -54.5, 3.4, 0.6, 5.2, { ghost: true, locked: true }),
      box('seedStep', 4.5, 3.9, -64.5, 2.6, 1.1, 2.6, { accent: true }),
      box('m1', 0, 3.0, -77, 4.2, 0.8, 4.2, { accent: true, move: { ax: 4.5, ay: 0, az: 0, speed: 1.2, phase: 0 } }),
      box('m2', 0, 3.4, -85, 4.2, 0.8, 4.2, { accent: true, move: { ax: 4.5, ay: 0, az: 0, speed: 1.2, phase: 0.8 } })
    ],
    updrafts: [],
    seeds: [
      { id: 's1', x: -4.5, y: 2.0, z: -24.5 },
      { id: 's2', x: 0, y: 2.9, z: -45.5 },
      { id: 's3', x: 4.5, y: 5.3, z: -64.5 }
    ],
    coins: [[0, 1.5, -9], [0, 1.7, -15.5], [2.5, 2.0, -22], [0, 2.6, -35.5], [-12.5, 3.4, -45.5], [12.5, 3.4, -45.5], [0, 3.6, -54.5], [-3.5, 4.2, -64.5], [0, 4.6, -77]],
    checkpoints: [{ x: 0, y: 0.6, z: -24.5 }, { x: 0, y: 1.5, z: -45.5 }, { x: 0, y: 2.8, z: -64.5 }],
    portal: { x: 0, y: 3.8, z: -98 },
    enemies: [
      { type: 'hopper', x: 2.5, y: 0.6, z: -22.5, range: 2.2 },
      { type: 'soot', x: -2.5, y: 1.5, z: -45.5, range: 3.0 },
      { type: 'hopper', x: -2.8, y: 2.8, z: -63.0, range: 2.4 }
    ],
    hints: [
      { x: 0, y: 0, z: -2, r: 4, text: 'Jembatan kristal tembus pandang! Tekan E untuk Gelombang Kristal.' },
      { x: 0, y: 0.6, z: -26, r: 3, text: 'Dorong batu rune ke sakelar merah muda dengan Gelombang (E).' },
      { x: 0, y: 1.5, z: -47, r: 3, text: 'Nyalakan 3 kristal — dua ada di pulau kecil di kiri & kanan!' },
      { x: 0, y: 2.8, z: -69, r: 3, text: 'Platform bergerak! Tunggu waktu yang pas untuk melompat.' }
    ],
    puzzles: {
      runeSwitches: [{ x: 4.2, y: 0.6, z: -28.5, opens: 'reward' }],
      pushBlocks: [{ id: 'blk', x: -1.2, z: -28.5, size: 1.35, island: 'i2' }],
      crystals: [
        { id: 'cA', x: 0, y: 1.5, z: -49.5, group: 'gate' },
        { id: 'cB', x: -12.5, y: 2.0, z: -45.5, group: 'gate' },
        { id: 'cC', x: 12.5, y: 2.0, z: -45.5, group: 'gate' }
      ],
      groups: [{ id: 'gate', opens: 'gate' }]
    }
  },

  /* ===================== AREA 3 — PUNCAK AWAN SENJA ===================== */
  {
    id: 'senja',
    name: 'Puncak Awan Senja',
    sub: 'AREA 3 • KEPULAUAN LANGIT',
    theme: 'sunset',
    abilityHint: 'X / C di udara: Air Dash • Awan kenyal memantulkanmu • E: Gelombang',
    abilities: { wave: true, dash: true },
    spawn: { x: 0, y: 2, z: 0 },
    palette: { skyTop: 0x6d28d9, skyBottom: 0xfdba74, fog: 0xfed7aa, groundTop: 0xfcd34d, groundSide: 0xfb7185, accent: 0x93c5fd, cloud: 0xffe4e6 },
    light: { hemiSky: 0xffedd5, hemiGround: 0x9d174d, hemiI: 0.85, dir: 0xfdba74, dirI: 1.5, dirPos: [-24, 18, 10], fogNear: 40, fogFar: 140, exposure: 1.12, tint: [1.08, 1.0, 0.94] },
    islands: [
      isl('i1', 0, 0, 0, 5.8),
      isl('b1', 0, 0.4, -9.5, 3.0, { h: 0.45, bouncy: true, bounceVel: 19.5 }),
      isl('i2', 0, 5.5, -20.5, 5.2),
      isl('i3', 0, 5.8, -42.5, 5.5),
      isl('iDash', 29, 6.2, -42.5, 3.6, { requires: 'dash' }),
      isl('b2', 0, 6.2, -52.5, 3.0, { h: 0.45, bouncy: true, bounceVel: 20.5 }),
      isl('i4', 0, 11.2, -71.5, 6.8)
    ],
    boxes: [
      box('mp', 0, 5.5, -31, 4.2, 0.8, 4.2, { accent: true, move: { ax: 4.5, ay: 0, az: 0, speed: 1.4, phase: 0 } })
    ],
    updrafts: [{ x: 0, y: 7.5, z: -61.5, r: 2.8, height: 10, strength: 15 }],
    seeds: [
      { id: 's1', x: 0, y: 6.9, z: -20.5 },
      { id: 's2', x: 29, y: 7.6, z: -42.5 },
      { id: 's3', x: 0, y: 12.6, z: -68 }
    ],
    coins: [[0, 3.5, -9.5], [0, 6.8, -16], [0, 7.0, -31], [5.8, 7.2, -42.5], [17, 10.5, -42.5], [0, 9.5, -52.5], [-2.5, 12.5, -71.5], [2.5, 12.5, -71.5]],
    checkpoints: [{ x: 0, y: 5.5, z: -20.5 }, { x: 0, y: 5.8, z: -42.5 }],
    portal: { x: 0, y: 11.2, z: -75.5 },
    enemies: [
      { type: 'hopper', x: 2.2, y: 5.5, z: -20.5, range: 2.4 },
      { type: 'soot', x: -2.5, y: 5.8, z: -42.5, range: 2.8 },
      { type: 'hopper', x: 3.0, y: 11.2, z: -70.0, range: 2.5 }
    ],
    hints: [
      { x: 0, y: 0, z: -6, r: 3, text: 'Awan kenyal! Lompat di atasnya untuk dipantulkan tinggi.' },
      { x: 0, y: 5.8, z: -39, r: 3, text: 'Pulau di kanan terlalu jauh — tekan X / C di udara untuk Air Dash!' }
    ],
    puzzles: {}
  },

  /* ===================== AREA 4 — MENARA LENTERA LANGIT (BOS) ===================== */
  {
    id: 'menara',
    name: 'Menara Lentera Langit',
    sub: 'BABAK AKHIR • PUNCAK LENTERA',
    theme: 'tower',
    abilityHint: 'Pantulkan Bom Jelaga dengan E • Hindari area merah • Air Dash saat Baron terbuka',
    abilities: { wave: true, dash: true },
    spawn: { x: 0, y: 2, z: 13 },
    palette: { skyTop: 0x1e1b4b, skyBottom: 0xf472b6, fog: 0x3b0764, groundTop: 0xe0e7ff, groundSide: 0x4f46e5, accent: 0xffd147, cloud: 0x4c1d95 },
    light: { hemiSky: 0xc7d2fe, hemiGround: 0x4c1d95, hemiI: 0.75, dir: 0xfde68a, dirI: 1.2, dirPos: [10, 30, 22], fogNear: 30, fogFar: 110, exposure: 1.0, tint: [1.05, 0.96, 1.08] },
    islands: [isl('arena', 0, 0, 0, 17.5, { h: 4.0 })],
    boxes: [],
    updrafts: [
      { x: -11, y: 0, z: -11, r: 2.4, height: 10, strength: 16 },
      { x: 11, y: 0, z: -11, r: 2.4, height: 10, strength: 16 },
      { x: -11, y: 0, z: 11, r: 2.4, height: 10, strength: 16 },
      { x: 11, y: 0, z: 11, r: 2.4, height: 10, strength: 16 }
    ],
    seeds: [],
    coins: [],
    checkpoints: [],
    portal: null,
    enemies: [],
    hints: [],
    boss: true,
    lantern: { x: 0, y: 3.6, z: -14.5 },
    puzzles: {}
  }
];

export const LEVEL_COUNT = LEVELS.length;
