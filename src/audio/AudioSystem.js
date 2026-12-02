/**
 * Audio prosedural (Web Audio API): musik per area/bos, ambience per area, SFX.
 * AudioContext dibuat hanya setelah interaksi pengguna (unlock) agar aman dari pembatasan autoplay.
 */
const SCALES = {
  meadow: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
  crystal: [440.0, 523.25, 587.33, 659.25, 783.99, 987.77],
  sunset: [349.23, 440.0, 523.25, 659.25, 783.99, 880.0],
  tower: [220.0, 261.63, 329.63, 392.0, 440.0, 523.25]
};

const MUSIC = {
  menu: { scale: 'meadow', tempo: 0.5, wave: 'sine', pattern: [0, 2, 4, 2, 1, 3, 5, 3], perc: false, vol: 0.9 },
  meadow: { scale: 'meadow', tempo: 0.36, wave: 'sine', pattern: [0, 2, 4, 5, 4, 2, 1, 3], perc: false, vol: 1 },
  crystal: { scale: 'crystal', tempo: 0.42, wave: 'triangle', pattern: [0, 3, 2, 4, 1, 5, 3, 2], perc: false, vol: 1 },
  sunset: { scale: 'sunset', tempo: 0.34, wave: 'sine', pattern: [0, 2, 4, 5, 3, 4, 2, 1], perc: false, vol: 1 },
  boss1: { scale: 'tower', tempo: 0.28, wave: 'triangle', pattern: [0, 2, 4, 3, 1, 2, 4, 5], perc: true, vol: 1 },
  boss2: { scale: 'tower', tempo: 0.24, wave: 'sawtooth', pattern: [0, 3, 2, 4, 0, 3, 5, 4], perc: true, vol: 0.8 },
  boss3: { scale: 'tower', tempo: 0.19, wave: 'sawtooth', pattern: [0, 4, 2, 5, 0, 4, 3, 5], perc: true, vol: 0.8 },
  victory: { scale: 'meadow', tempo: 0.3, wave: 'triangle', pattern: [0, 2, 4, 5, 4, 5, 2, 4], perc: false, vol: 1 }
};

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null; this.musicGain = null; this.sfxGain = null; this.ambGain = null;
    this.vol = { master: 0.9, music: 0.45, sfx: 0.75 };
    this.muted = false;
    this.ducked = false;
    this.musicKey = 'menu';
    this.step = 0;
    this.stepTimer = 0;
    this.ambNodes = [];
    this.ambTimer = 0;
    this.ambKind = null;
    this._noise = null;
    this.available = typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }

  /** Panggil dari event gesture pengguna. Aman dipanggil berulang. */
  unlock() {
    if (!this.available) return false;
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.ambGain = this.ctx.createGain();
        this.musicGain.connect(this.master);
        this.sfxGain.connect(this.master);
        this.ambGain.connect(this.master);
        this.master.connect(this.ctx.destination);
        this.applyVolumes();
        if (this.ambKind) this.setAmbience(this.ambKind);
      }
      if (this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
      return true;
    } catch (e) {
      console.warn('Web Audio tidak tersedia:', e);
      this.available = false;
      return false;
    }
  }

  applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const duck = this.ducked ? 0.3 : 1;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol.master, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.vol.music * 0.25 * duck, now, 0.05);
    this.ambGain.gain.setTargetAtTime(this.vol.music * 0.35 * duck, now, 0.1);
    this.sfxGain.gain.setTargetAtTime(this.vol.sfx * 0.45, now, 0.03);
  }

  setVolumes({ master, music, sfx }) {
    if (master !== undefined) this.vol.master = master;
    if (music !== undefined) this.vol.music = music;
    if (sfx !== undefined) this.vol.sfx = sfx;
    this.applyVolumes();
  }
  setMuted(m) { this.muted = !!m; this.applyVolumes(); }
  setDucked(d) { this.ducked = !!d; this.applyVolumes(); }

  setMusic(key) {
    if (!MUSIC[key]) key = 'meadow';
    if (key !== this.musicKey) { this.musicKey = key; this.step = 0; }
  }

  /* ---------- Ambience ---------- */
  _noiseBuffer() {
    if (this._noise) return this._noise;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = buf;
    return buf;
  }

  setAmbience(kind) {
    this.ambKind = kind;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.ambNodes.forEach((n) => { try { n.g.gain.setTargetAtTime(0, now, 0.3); n.src.stop(now + 1.5); } catch { /* sudah berhenti */ } });
    this.ambNodes = [];
    const cfg = {
      meadow: { f: 900, q: 0.6, vol: 0.18, lfo: 0.15, drone: 0 },
      crystal: { f: 500, q: 2.5, vol: 0.14, lfo: 0.08, drone: 110 },
      sunset: { f: 1400, q: 0.9, vol: 0.3, lfo: 0.25, drone: 0 },
      tower: { f: 260, q: 1.2, vol: 0.22, lfo: 0.1, drone: 55 }
    }[kind];
    if (!cfg) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(); src.loop = true;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = cfg.f; bp.Q.value = cfg.q;
    const g = this.ctx.createGain(); g.gain.value = 0;
    g.gain.setTargetAtTime(cfg.vol, now, 0.8);
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = cfg.lfo;
    const lg = this.ctx.createGain(); lg.gain.value = cfg.vol * 0.5;
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(bp); bp.connect(g); g.connect(this.ambGain);
    src.start(now); lfo.start(now);
    this.ambNodes.push({ src, g }, { src: lfo, g: lg });
    if (cfg.drone) {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = cfg.drone;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
      const og = this.ctx.createGain(); og.gain.value = 0; og.gain.setTargetAtTime(0.06, now, 1.2);
      o.connect(lp); lp.connect(og); og.connect(this.ambGain); o.start(now);
      this.ambNodes.push({ src: o, g: og });
    }
  }

  _ambEvent() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const blip = (f1, f2, dur, vol, type = 'sine', delay = 0) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f1, now + delay);
      o.frequency.exponentialRampToValueAtTime(f2, now + delay + dur);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(vol, now + delay + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      o.connect(g); g.connect(this.ambGain); o.start(now + delay); o.stop(now + delay + dur + 0.05);
    };
    if (this.ambKind === 'meadow') { const b = 2200 + Math.random() * 900; blip(b, b * 1.3, 0.1, 0.25); blip(b * 1.2, b * 0.9, 0.12, 0.2, 'sine', 0.14); }
    else if (this.ambKind === 'crystal') { const f = [1318, 1568, 1976, 2349][(Math.random() * 4) | 0]; blip(f, f * 0.99, 0.9, 0.2, 'sine'); }
    else if (this.ambKind === 'sunset') { blip(700, 500, 1.2, 0.08, 'sine'); }
    else if (this.ambKind === 'tower') { blip(60, 45, 0.5, 0.35, 'sine'); }
  }

  /* ---------- Per-frame ---------- */
  update(dt, active) {
    if (!this.ctx || this.muted) return;
    this.ambTimer -= dt;
    if (this.ambTimer <= 0) { this.ambTimer = 1.5 + Math.random() * 3; if (active) this._ambEvent(); }
    if (!active) return;
    const m = MUSIC[this.musicKey];
    this.stepTimer += dt;
    if (this.stepTimer >= m.tempo) {
      this.stepTimer -= m.tempo;
      if (this.stepTimer > m.tempo) this.stepTimer = 0;
      this._note(m);
    }
  }

  _note(m) {
    const scale = SCALES[m.scale];
    const idx = m.pattern[this.step % m.pattern.length];
    const f = scale[idx % scale.length];
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = m.wave; o.frequency.setValueAtTime(f, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32 * m.vol, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + m.tempo * 0.95);
    o.connect(g); g.connect(this.musicGain); o.start(now); o.stop(now + m.tempo);
    if (this.step % 4 === 0) {
      const b = this.ctx.createOscillator(), bg = this.ctx.createGain();
      b.type = 'sine'; b.frequency.setValueAtTime(scale[0] * 0.25, now);
      bg.gain.setValueAtTime(0.001, now); bg.gain.linearRampToValueAtTime(0.45, now + 0.04);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      b.connect(bg); bg.connect(this.musicGain); b.start(now); b.stop(now + 0.68);
    }
    if (m.perc && this.step % 2 === 0) {
      const k = this.ctx.createOscillator(), kg = this.ctx.createGain();
      k.frequency.setValueAtTime(130, now); k.frequency.exponentialRampToValueAtTime(40, now + 0.12);
      kg.gain.setValueAtTime(0.5, now); kg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      k.connect(kg); kg.connect(this.musicGain); k.start(now); k.stop(now + 0.16);
    }
    this.step++;
  }

  /* ---------- SFX ---------- */
  sfx(type) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = (wave, f1, f2, dur, vol = 0.4, delay = 0) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = wave; o.frequency.setValueAtTime(f1, now + delay);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + delay + dur);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(vol, now + delay + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      o.connect(g); g.connect(this.sfxGain); o.start(now + delay); o.stop(now + delay + dur + 0.02);
    };
    const noise = (dur, vol, f, delay = 0) => {
      const s = this.ctx.createBufferSource(); s.buffer = this._noiseBuffer();
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, now + delay); g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      s.connect(bp); bp.connect(g); g.connect(this.sfxGain); s.start(now + delay); s.stop(now + delay + dur + 0.02);
    };
    switch (type) {
      case 'jump': osc('sine', 260, 620, 0.18, 0.45); break;
      case 'land': osc('sine', 150, 80, 0.1, 0.3); noise(0.08, 0.2, 400); break;
      case 'glide': noise(0.35, 0.18, 1800); osc('triangle', 380, 520, 0.22, 0.2); break;
      case 'dash': noise(0.22, 0.3, 2500); osc('sawtooth', 300, 900, 0.2, 0.25); break;
      case 'step': osc('sine', 150, 95, 0.06, 0.12); break;
      case 'wave': osc('sine', 420, 980, 0.28, 0.45); osc('triangle', 640, 1280, 0.24, 0.3, 0.04); break;
      case 'coin': osc('sine', 880, 1320, 0.14, 0.35); break;
      case 'seed': osc('triangle', 523.25, 659.25, 0.15, 0.45); osc('triangle', 659.25, 783.99, 0.15, 0.45, 0.1); osc('triangle', 1046.5, 1318.5, 0.32, 0.5, 0.2); break;
      case 'checkpoint': osc('sine', 587.33, 880, 0.22, 0.4); osc('sine', 880, 1174.66, 0.35, 0.45, 0.12); break;
      case 'puzzle': osc('square', 392, 392, 0.1, 0.2); osc('sine', 523.25, 523.25, 0.12, 0.3, 0.08); osc('sine', 783.99, 783.99, 0.3, 0.35, 0.16); break;
      case 'crystal': osc('sine', 1318, 1320, 0.7, 0.3); osc('sine', 1976, 1978, 0.5, 0.2, 0.05); break;
      case 'bounce': osc('sine', 200, 700, 0.22, 0.4); break;
      case 'bonk': osc('square', 240, 90, 0.18, 0.35); osc('sine', 420, 680, 0.14, 0.35, 0.05); break;
      case 'enemy': osc('sine', 300, 180, 0.1, 0.18); break;
      case 'hurt': osc('sawtooth', 220, 75, 0.32, 0.45); break;
      case 'bossTelegraph': osc('square', 180, 180, 0.12, 0.25); osc('square', 180, 180, 0.12, 0.25, 0.2); break;
      case 'bossAttack': osc('sawtooth', 120, 50, 0.4, 0.45); noise(0.3, 0.3, 300); break;
      case 'bossHit': osc('sawtooth', 180, 60, 0.35, 0.5); osc('triangle', 520, 260, 0.25, 0.4, 0.08); break;
      case 'bossPhase': osc('sawtooth', 90, 400, 0.8, 0.4); osc('triangle', 400, 90, 0.9, 0.3, 0.5); break;
      case 'kipi': osc('sine', 1400, 1900, 0.09, 0.2); osc('sine', 1700, 2200, 0.08, 0.15, 0.1); break;
      case 'ui': osc('sine', 620, 840, 0.09, 0.28); break;
      case 'uiBack': osc('sine', 840, 560, 0.09, 0.28); break;
      case 'victory': [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => osc('triangle', f, f * 1.02, 0.28, 0.45, i * 0.11)); break;
      case 'portal': osc('sine', 300, 1200, 0.6, 0.35); osc('triangle', 450, 1800, 0.6, 0.25, 0.1); break;
      default: break;
    }
  }
}
