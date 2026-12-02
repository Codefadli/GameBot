import { SAVE_KEY, LEGACY_SAVE_KEY, SAVE_VERSION, DEFAULT_SETTINGS, TOTAL_AREAS, SEEDS_PER_AREA, QUALITY_PRESETS } from '../config.js';

const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v, lo, hi, d) => Math.round(num(v, lo, hi, d));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function defaultProgress() {
  return {
    started: false,
    completed: false,
    unlockedLevel: 0,
    lastLevel: 0,
    seeds: Array.from({ length: TOTAL_AREAS }, () => Array(SEEDS_PER_AREA).fill(false)),
    stars: Array(TOTAL_AREAS).fill(0),
    bestScore: 0,
    bestTime: null,
    run: { score: 0, time: 0, deaths: 0 }
  };
}

export function defaultSave() {
  return { version: SAVE_VERSION, progress: defaultProgress(), settings: { ...DEFAULT_SETTINGS } };
}

export function sanitizeSettings(raw) {
  const s = isObj(raw) ? raw : {};
  const d = DEFAULT_SETTINGS;
  return {
    quality: Object.prototype.hasOwnProperty.call(QUALITY_PRESETS, s.quality) ? s.quality : d.quality,
    master: num(s.master, 0, 1, d.master),
    music: num(s.music, 0, 1, d.music),
    sfx: num(s.sfx, 0, 1, d.sfx),
    muted: typeof s.muted === 'boolean' ? s.muted : d.muted,
    sensitivity: num(s.sensitivity, 0.4, 2.2, d.sensitivity),
    touchMode: ['auto', 'on', 'off'].includes(s.touchMode) ? s.touchMode : d.touchMode,
    adaptive: typeof s.adaptive === 'boolean' ? s.adaptive : d.adaptive
  };
}

export function sanitizeProgress(raw) {
  const p = isObj(raw) ? raw : {};
  const d = defaultProgress();
  const seeds = d.seeds.map((row, i) =>
    row.map((_, j) => Array.isArray(p.seeds) && Array.isArray(p.seeds[i]) && p.seeds[i][j] === true)
  );
  const stars = d.stars.map((_, i) => (Array.isArray(p.stars) ? int(p.stars[i], 0, 3, 0) : 0));
  const run = isObj(p.run) ? p.run : {};
  const unlocked = int(p.unlockedLevel, 0, TOTAL_AREAS - 1, 0);
  return {
    started: p.started === true,
    completed: p.completed === true,
    unlockedLevel: unlocked,
    lastLevel: Math.min(unlocked, int(p.lastLevel, 0, TOTAL_AREAS - 1, 0)),
    seeds,
    stars,
    bestScore: int(p.bestScore, 0, 9999999, 0),
    bestTime: typeof p.bestTime === 'number' && p.bestTime > 0 && Number.isFinite(p.bestTime) ? p.bestTime : null,
    run: { score: int(run.score, 0, 9999999, 0), time: num(run.time, 0, 9999999, 0), deaths: int(run.deaths, 0, 99999, 0) }
  };
}

/** Terima apa pun (null, string rusak, versi lama) dan hasilkan save yang valid. */
export function sanitizeSave(raw) {
  if (!isObj(raw)) return defaultSave();
  if (raw.version === SAVE_VERSION || isObj(raw.progress)) {
    return { version: SAVE_VERSION, progress: sanitizeProgress(raw.progress), settings: sanitizeSettings(raw.settings) };
  }
  return migrateLegacy(raw);
}

/** Save v1: {unlockedLevel,bestScore,stars,quality,musicVol,sfxVol,touchMode} */
export function migrateLegacy(v1) {
  const out = defaultSave();
  if (!isObj(v1)) return out;
  const unlocked = int(v1.unlockedLevel, 0, TOTAL_AREAS - 1, 0);
  out.progress.unlockedLevel = unlocked;
  out.progress.lastLevel = unlocked;
  out.progress.bestScore = int(v1.bestScore, 0, 9999999, 0);
  out.progress.stars = out.progress.stars.map((_, i) => (Array.isArray(v1.stars) ? int(v1.stars[i], 0, 3, 0) : 0));
  out.progress.started = unlocked > 0 || out.progress.bestScore > 0 || out.progress.stars.some((s) => s > 0);
  // Area yang sudah dilewati: benihnya dianggap terkumpul.
  for (let i = 0; i < unlocked; i++) out.progress.seeds[i].fill(true);
  out.settings = sanitizeSettings({ quality: v1.quality, music: v1.musicVol, sfx: v1.sfxVol, touchMode: v1.touchMode });
  return out;
}

export function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k)
  };
}

function probeStorage(storage) {
  if (!storage) return false;
  try {
    const k = '__lumo_probe__';
    storage.setItem(k, '1');
    storage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export class SaveManager {
  /** @param storage objek bergaya localStorage (boleh null / melempar error) */
  constructor(storage) {
    this.persistent = probeStorage(storage);
    this.storage = this.persistent ? storage : memoryStorage();
    this.data = defaultSave();
    this.load();
  }

  load() {
    try {
      const raw = this.storage.getItem(SAVE_KEY);
      if (raw) {
        this.data = sanitizeSave(JSON.parse(raw));
        return this.data;
      }
      const legacy = this.storage.getItem(LEGACY_SAVE_KEY);
      if (legacy) {
        this.data = sanitizeSave(migrateLegacy(JSON.parse(legacy)));
        this.write();
        return this.data;
      }
    } catch {
      /* JSON rusak -> pakai default */
    }
    this.data = defaultSave();
    return this.data;
  }

  write() {
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      this.persistent = false;
      return false;
    }
  }

  get progress() { return this.data.progress; }
  get settings() { return this.data.settings; }
  hasContinue() { return this.data.progress.started === true; }

  updateSettings(patch) {
    this.data.settings = sanitizeSettings({ ...this.data.settings, ...patch });
    this.write();
    return this.data.settings;
  }

  resetSettings() {
    this.data.settings = { ...DEFAULT_SETTINGS };
    this.write();
    return this.data.settings;
  }

  resetProgress() {
    this.data.progress = defaultProgress();
    this.write();
  }

  beginNewGame() {
    const p = this.data.progress;
    p.started = true;
    p.completed = false;
    p.unlockedLevel = 0;
    p.lastLevel = 0;
    p.seeds = defaultProgress().seeds;
    p.run = { score: 0, time: 0, deaths: 0 };
    this.write();
  }

  setLastLevel(i) {
    const p = this.data.progress;
    p.started = true;
    p.lastLevel = Math.min(p.unlockedLevel, Math.max(0, Math.min(TOTAL_AREAS - 1, i | 0)));
    this.write();
  }

  markSeed(level, idx) {
    const row = this.data.progress.seeds[level];
    if (!row || idx < 0 || idx >= row.length) return false;
    if (row[idx]) return false;
    row[idx] = true;
    this.write();
    return true;
  }

  seedsOf(level) { return (this.data.progress.seeds[level] || []).slice(); }
  totalSeeds() { return this.data.progress.seeds.flat().filter(Boolean).length; }

  completeLevel(level, { stars, score, time, deaths }) {
    const p = this.data.progress;
    p.stars[level] = Math.max(p.stars[level], int(stars, 0, 3, 0));
    if (level + 1 < TOTAL_AREAS) p.unlockedLevel = Math.max(p.unlockedLevel, level + 1);
    p.lastLevel = Math.min(p.unlockedLevel, level + 1 < TOTAL_AREAS ? level + 1 : level);
    p.bestScore = Math.max(p.bestScore, int(score, 0, 9999999, 0));
    p.run = { score: int(score, 0, 9999999, 0), time: num(time, 0, 9999999, 0), deaths: int(deaths, 0, 99999, 0) };
    if (level === TOTAL_AREAS - 1) {
      p.completed = true;
      if (p.bestTime === null || time < p.bestTime) p.bestTime = time;
    }
    this.write();
  }

  saveRun(run) {
    this.data.progress.run = sanitizeProgress({ run }).run;
    this.write();
  }
}
