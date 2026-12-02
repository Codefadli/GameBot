import { CONTROLS_TEXT, QUALITY_PRESETS, TOTAL_SEEDS } from '../config.js';
import { formatTime } from '../logic/Scoring.js';

const $ = (id) => document.getElementById(id);

/**
 * Seluruh DOM UI: menu, HUD, jeda, pengaturan, dialog, ending.
 * Semua teks dinamis memakai textContent (tanpa innerHTML) — aman dari injeksi DOM.
 */
export class UISystem {
  constructor(save, audio, input) {
    this.save = save; this.audio = audio; this.input = input;
    this.on = {}; // callback dari Game
    this.current = 'screen-title';
    this.settingsReturn = 'screen-title';
    this.confirmCb = null;
    this.queue = []; this.dlgDone = null; this.typing = false; this.full = ''; this.typeTimer = null;
    this.dialogueActive = false;
    this._hud = {};
    this._bind();
    this._buildStatic();
    this.syncSettings();
    this.refreshMenu();
  }

  _call(name, ...a) { if (this.on[name]) this.on[name](...a); }

  _btn(id, fn, sound = 'ui') {
    const el = $(id);
    if (!el) return;
    el.addEventListener('click', () => { this.audio.unlock(); this.audio.sfx(sound); fn(); });
  }

  _buildStatic() {
    const table = $('ctrl-table');
    CONTROLS_TEXT.forEach(([a, b]) => {
      const tr = document.createElement('tr');
      const c1 = document.createElement('td'); c1.textContent = a;
      const c2 = document.createElement('td'); c2.textContent = b;
      tr.append(c1, c2); table.appendChild(tr);
    });
    const hearts = $('hud-hearts');
    this._hearts = [];
    for (let i = 0; i < 5; i++) {
      const s = document.createElement('span'); s.className = 'heart'; s.textContent = '❤️';
      hearts.appendChild(s); this._hearts.push(s);
    }
  }

  _bind() {
    this._btn('btn-new', () => this._call('newGame'));
    this._btn('btn-continue', () => this._call('continueGame'));
    this._btn('btn-areas', () => { this.refreshMenu(); this.showScreen('screen-areas'); });
    this._btn('btn-areas-back', () => this.showScreen('screen-title'), 'uiBack');
    this._btn('btn-open-settings-title', () => this.openSettings('screen-title'));
    this._btn('btn-open-settings-pause', () => this.openSettings('screen-pause'));
    this._btn('btn-open-controls', () => this.showScreen('screen-controls'));
    this._btn('btn-controls-back', () => this.showScreen('screen-title'), 'uiBack');
    this._btn('btn-open-credits', () => this.showScreen('screen-credits'));
    this._btn('btn-credits-back', () => this.showScreen('screen-title'), 'uiBack');
    this._btn('btn-close-settings', () => this.showScreen(this.settingsReturn), 'uiBack');
    this._btn('btn-resume', () => this._call('resume'));
    this._btn('btn-restart-checkpoint', () => this._call('restartCheckpoint'));
    this._btn('btn-restart-level', () => this._call('restartLevel'));
    this._btn('btn-quit-title', () => this._call('toTitle'));
    this._btn('btn-retry', () => this._call('retry'));
    this._btn('btn-gameover-title', () => this._call('toTitle'));
    this._btn('btn-victory-title', () => this._call('toTitle'));
    this._btn('btn-victory-again', () => this._call('newGame'));
    this._btn('btn-pause', () => this._call('pause'));
    this._btn('btn-hint', () => this._call('hint'), 'kipi');
    this._btn('dlg-next', () => this.advanceDialogue());
    this._btn('dlg-skip', () => this.skipDialogue());
    this._btn('confirm-yes', () => { const cb = this.confirmCb; this.confirmCb = null; $('screen-confirm').classList.remove('active'); if (cb) cb(); });
    this._btn('confirm-no', () => { this.confirmCb = null; $('screen-confirm').classList.remove('active'); }, 'uiBack');

    $('btn-mute').addEventListener('click', () => { this.audio.unlock(); this.setMuted(!this.audio.muted); if (!this.audio.muted) this.audio.sfx('ui'); });

    document.querySelectorAll('#quality-group .seg-btn').forEach((b) => b.addEventListener('click', () => {
      this.audio.sfx('ui'); this.save.updateSettings({ quality: b.dataset.q }); this.syncSettings(); this._call('settings');
    }));
    const slider = (id, key) => $(id).addEventListener('input', (e) => {
      this.save.updateSettings({ [key]: parseFloat(e.target.value) }); this.syncSettings(); this._call('settings');
    });
    slider('opt-master', 'master'); slider('opt-music', 'music'); slider('opt-sfx', 'sfx'); slider('opt-sens', 'sensitivity');
    this._btn('opt-mute', () => this.setMuted(!this.save.settings.muted));
    this._btn('opt-adaptive', () => { this.save.updateSettings({ adaptive: !this.save.settings.adaptive }); this.syncSettings(); this._call('settings'); });
    this._btn('opt-touch', () => {
      const order = ['auto', 'on', 'off'];
      this.save.updateSettings({ touchMode: order[(order.indexOf(this.save.settings.touchMode) + 1) % 3] });
      this.syncSettings(); this._call('settings');
    });
    this._btn('opt-fullscreen', () => this.toggleFullscreen());
    this._btn('opt-reset-settings', () => { this.save.resetSettings(); this.syncSettings(); this._call('settings'); this.toast('Pengaturan dikembalikan ke bawaan'); });
    this._btn('opt-reset-progress', () => this.askConfirm('Semua progres (area, benih, skor) akan dihapus. Pengaturan tetap. Lanjutkan?', () => {
      this.save.resetProgress(); this.refreshMenu(); this.toast('Progres dihapus'); this._call('progressReset');
    }));
    document.addEventListener('fullscreenchange', () => this.syncSettings());
  }

  setMuted(m) {
    this.save.updateSettings({ muted: m });
    this.audio.setMuted(m);
    this.syncSettings();
  }

  toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(() => this.toast('Layar penuh tidak diizinkan browser'));
        else if (!p) this.toast('Layar penuh tidak didukung');
      } else if (document.exitFullscreen) document.exitFullscreen();
    } catch { this.toast('Layar penuh tidak didukung'); }
  }

  syncSettings() {
    const s = this.save.settings;
    document.querySelectorAll('#quality-group .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.q === s.quality));
    $('opt-master').value = s.master; $('opt-music').value = s.music; $('opt-sfx').value = s.sfx; $('opt-sens').value = s.sensitivity;
    $('opt-mute').textContent = s.muted ? 'Ya' : 'Tidak'; $('opt-mute').classList.toggle('active', s.muted);
    $('opt-adaptive').textContent = s.adaptive ? 'Aktif' : 'Nonaktif'; $('opt-adaptive').classList.toggle('active', s.adaptive);
    $('opt-touch').textContent = { auto: 'Otomatis', on: 'Selalu Aktif', off: 'Nonaktif' }[s.touchMode];
    $('opt-fullscreen').textContent = document.fullscreenElement ? 'Keluar' : 'Aktifkan';
    $('btn-mute').textContent = s.muted ? '🔇' : '🔊';
    this.audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    this.audio.setMuted(s.muted);
    this.input.touchMode = s.touchMode;
  }

  openSettings(returnTo) { this.settingsReturn = returnTo; this.syncSettings(); this.showScreen('screen-settings'); }

  askConfirm(msg, cb) {
    $('confirm-msg').textContent = msg;
    this.confirmCb = cb;
    $('screen-confirm').classList.add('active');
  }

  toast(msg, ms = 2200) {
    const el = $('toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(this._toastT); this._toastT = setTimeout(() => el.classList.remove('show'), ms);
  }

  /** Kipi menyampaikan petunjuk. */
  showHint(text, ms = 5200) {
    const el = $('hint-bubble'); el.textContent = text; el.classList.add('show');
    clearTimeout(this._hintT); this._hintT = setTimeout(() => el.classList.remove('show'), ms);
  }
  hideHint() { $('hint-bubble').classList.remove('show'); }

  refreshMenu() {
    const p = this.save.progress;
    $('title-best-score').textContent = `🏆 Skor Terbaik: ${p.bestScore}${p.completed ? ' • ✔ Tamat' : ''}`;
    $('btn-continue').disabled = !this.save.hasContinue();
    $('save-note').hidden = this.save.persistent;
    const grid = $('level-select-grid');
    grid.textContent = '';
    (this.levelNames || []).forEach((name, idx) => {
      const unlocked = idx <= p.unlockedLevel;
      const b = document.createElement('button');
      b.className = 'lvl-card'; b.disabled = !unlocked;
      const a = document.createElement('div'); a.style.cssText = 'font-size:12px;color:#6b5b7b;'; a.textContent = unlocked ? `AREA ${idx + 1}` : '🔒 TERKUNCI';
      const n = document.createElement('div'); n.style.cssText = 'font-size:14px;margin:2px 0;'; n.textContent = name;
      const st = document.createElement('div'); st.style.fontSize = '13px';
      const seeds = (p.seeds[idx] || []).filter(Boolean).length;
      const stars = p.stars[idx] || 0;
      st.textContent = idx < 3 ? `${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}  🌱${seeds}/3` : `${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
      b.append(a, n, st);
      b.addEventListener('click', () => { this.audio.unlock(); this.audio.sfx('ui'); this._call('selectArea', idx); });
      grid.appendChild(b);
    });
  }

  setLevelNames(names) { this.levelNames = names; this.refreshMenu(); }

  showScreen(id) {
    document.querySelectorAll('.modal-screen').forEach((el) => el.classList.remove('active'));
    this.current = id;
    if (id) $(id).classList.add('active');
    $('hud').style.display = id ? 'none' : 'flex';
    if (id) this.hideHint();
  }

  /* ---------- HUD (hanya menyentuh DOM saat nilai berubah) ---------- */
  _set(key, val, fn) { if (this._hud[key] !== val) { this._hud[key] = val; fn(val); } }

  updateHUD(h) {
    this._set('hp', `${h.hp}/${h.maxHp}`, () => this._hearts.forEach((el, i) => { el.style.display = i < h.maxHp ? '' : 'none'; el.classList.toggle('lost', i >= h.hp); }));
    this._set('seeds', `${h.seeds}/${h.totalSeeds}`, () => { $('hud-seeds').textContent = h.totalSeeds ? `🌱 Benih Cahaya: ${h.seeds}/${h.totalSeeds}` : '🌱 Kalahkan kegelapan!'; });
    this._set('score', h.score, (v) => { $('hud-score').textContent = `✨ ${v}`; });
    this._set('area', h.areaName, (v) => { $('hud-area').textContent = v; });
    this._set('hint', h.abilityText, (v) => { $('ability-hint').textContent = v; });
    this._set('glide', Math.round(h.stamina * 20), () => { $('meter-glide').firstElementChild.style.width = `${Math.round(h.stamina * 100)}%`; });
    this._set('prog', Math.round(h.progress * 50), () => { $('meter-progress').firstElementChild.style.width = `${Math.round(h.progress * 100)}%`; });
    this._set('aw', `${h.abilities.wave}|${h.waveReady}`, () => { const e = $('abil-wave'); e.classList.toggle('unlocked', h.abilities.wave); e.classList.toggle('ready', h.abilities.wave && h.waveReady); e.classList.toggle('cooling', h.abilities.wave && !h.waveReady); });
    this._set('ad', `${h.abilities.dash}|${h.dashReady}`, () => { const e = $('abil-dash'); e.classList.toggle('unlocked', h.abilities.dash); e.classList.toggle('ready', h.abilities.dash && h.dashReady); e.classList.toggle('cooling', h.abilities.dash && !h.dashReady); });
    this._set('tw', h.abilities.wave, (v) => $('t-wave').classList.toggle('hidden', !v));
    this._set('td', h.abilities.dash, (v) => $('t-dash').classList.toggle('hidden', !v));
  }

  showAreaBanner(sub, title) {
    $('banner-sub').textContent = sub; $('banner-title').textContent = title;
    const el = $('area-banner'); el.classList.add('show');
    clearTimeout(this._bT); this._bT = setTimeout(() => el.classList.remove('show'), 2800);
  }

  updateBossHUD(visible, hp = 6, maxHp = 6, phase = 1) {
    const el = $('boss-hud');
    el.classList.toggle('active', visible);
    if (visible) {
      this._set('bp', `${phase}`, () => { $('boss-phase-label').textContent = `Fase ${phase}/3`; });
      this._set('bh', `${hp}/${maxHp}`, () => { $('boss-bar-fill').style.width = `${Math.max(0, (hp / maxHp) * 100)}%`; });
    }
  }

  /* ---------- Dialog ---------- */
  startDialogue(lines, done) {
    this.queue = lines.slice(); this.dlgDone = done; this.dialogueActive = true;
    $('dialogue-overlay').classList.add('active');
    this._next();
  }
  _next() {
    clearInterval(this.typeTimer);
    if (!this.queue.length) return this._endDialogue();
    const l = this.queue.shift();
    const p = $('dlg-portrait'); p.textContent = l.icon || '💧'; p.style.background = l.bg || '#7dd3fc';
    $('dlg-speaker').textContent = l.speaker;
    this.full = l.text; this.typing = true;
    const t = $('dlg-text'); t.textContent = '';
    let i = 0;
    this.typeTimer = setInterval(() => {
      i++; t.textContent = this.full.slice(0, i);
      if (i >= this.full.length) { clearInterval(this.typeTimer); this.typing = false; }
    }, 18);
  }
  _endDialogue() {
    clearInterval(this.typeTimer);
    this.typing = false; this.dialogueActive = false; this.queue = [];
    $('dialogue-overlay').classList.remove('active');
    const cb = this.dlgDone; this.dlgDone = null;
    if (cb) cb();
  }
  advanceDialogue() {
    if (!this.dialogueActive) return;
    if (this.typing) { clearInterval(this.typeTimer); $('dlg-text').textContent = this.full; this.typing = false; } else this._next();
  }
  skipDialogue() { if (this.dialogueActive) { this.queue = []; this._endDialogue(); } }

  /* ---------- Ending ---------- */
  showVictory({ seeds, time, score, best, achievements }) {
    $('vic-seeds').textContent = `${seeds}/${TOTAL_SEEDS}`;
    $('vic-time').textContent = formatTime(time);
    $('vic-score').textContent = `${score}`;
    $('vic-best').textContent = `${best}`;
    const ul = $('vic-ach'); ul.textContent = '';
    achievements.forEach((a) => { const li = document.createElement('li'); li.textContent = a; ul.appendChild(li); });
    this.showScreen('screen-victory');
  }
  showGameOver(score) { $('gameover-score').textContent = `✨ Skor: ${score}`; this.showScreen('screen-gameover'); }

  get qualityPreset() { return QUALITY_PRESETS[this.save.settings.quality]; }
}
