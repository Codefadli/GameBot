import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { FIXED_DT, MAX_FRAME_DT, MAX_STEPS_PER_FRAME, FALL_Y, PHYS, WAVE, QUALITY_PRESETS, TOTAL_AREAS, TOTAL_SEEDS } from '../config.js';
import { LEVELS } from '../levels/levels.js';
import { STORY, BOSS_LINES } from '../levels/story.js';
import { PlayerPhysics } from '../logic/PlayerPhysics.js';
import { LevelState } from '../logic/LevelState.js';
import { BossLogic } from '../logic/BossLogic.js';
import { pickObjective } from '../logic/Hints.js';
import { calcStars, achievements } from '../logic/Scoring.js';
import { AdaptiveScaler } from '../logic/Quality.js';
import { AudioSystem } from '../audio/AudioSystem.js';
import { InputSystem } from '../input/InputSystem.js';
import { UISystem } from '../ui/UISystem.js';
import { CameraRig } from '../camera/CameraRig.js';
import { ParticlePool } from '../effects/ParticlePool.js';
import { World } from '../world/World.js';
import { LumoView } from '../entities/LumoView.js';
import { KipiView } from '../entities/KipiView.js';
import { EnemyViews } from '../entities/EnemyViews.js';
import { BossView } from '../entities/BossView.js';
import { ToonKit } from '../render/ToonKit.js';

const MUSIC_BY_LEVEL = ['meadow', 'crystal', 'sunset', 'boss1'];

/**
 * Orkestrator: state machine (TITLE | DIALOGUE | PLAYING | PAUSED | GAMEOVER | CUTSCENE | VICTORY),
 * fixed timestep 60 Hz + interpolasi render, penghubung logika murni <-> visual/audio/UI/simpan.
 */
export class Game {
  constructor(canvas, save) {
    this.canvas = canvas;
    this.save = save;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 260);

    this.audio = new AudioSystem();
    this.input = new InputSystem(canvas);
    this.input.onFirstGesture = () => { this.audio.unlock(); this._syncMusic(); };
    this.input.onPadChange = (on) => this.ui.toast(on ? '🎮 Gamepad terhubung' : 'Gamepad terputus');
    this.ui = new UISystem(save, this.audio, this.input);
    this.ui.setLevelNames(LEVELS.map((l) => l.name));

    this._setupLights();
    this._setupPost();
    this.cameraRig = new CameraRig(this.camera);
    this.particles = new ParticlePool(this.scene, 240);
    this.world = new World(this.scene);
    this.lumo = new LumoView(this.scene);
    this.kipi = new KipiView(this.scene);
    this.enemyViews = new EnemyViews(this.scene);
    this.bossView = new BossView(this.scene);
    this.phys = new PlayerPhysics();
    this.level = null;
    this.boss = null;
    this.camView = { position: this.lumo.root.position, velocity: this.phys.vel };
    this.env = {
      getUpdraft: (p) => (this.level ? this.level.getUpdraft(p) : 0),
      resolve: (pl) => (this.level ? this.level.resolve(pl) : { landingSpeed: 0, bounced: false }),
      onWave: (o) => { if (this.level) this.level.onWave(o); if (this.boss) this.boss.reflectBombs(o, WAVE.bombRange); }
    };

    this.scaler = new AdaptiveScaler();
    this.state = 'TITLE';
    this.levelIndex = 0;
    this.score = 0; this.runTime = 0; this.deaths = 0; this.levelStartScore = 0;
    this.visualTime = 0; this.acc = 0; this.last = performance.now();
    this.stuck = 0; this.stepTimer = 0; this.glideTimer = 0; this.celebrate = false; this.cutsceneT = 0; this.dlgWatch = 0;
    this.stats = { frames: 0, fps: 0, _t: 0, _f: 0 };
    this._listeners = [];
    this._disposed = false;

    this._bindUI();
    this._bindWindow();
    this.applyQuality();
    this._onResize();
    this.enterTitle();
    this._raf = requestAnimationFrame((t) => this._loop(t));
  }

  /* ===================== Setup ===================== */
  _setupLights() {
    this.hemi = new THREE.HemisphereLight(0xfffbeb, 0x6d28d9, 0.95);
    this.dir = new THREE.DirectionalLight(0xfff7ed, 1.35);
    this.dir.castShadow = true;
    const d = 26, c = this.dir.shadow.camera;
    c.left = -d; c.right = d; c.top = d; c.bottom = -d; c.near = 2; c.far = 90;
    this.dir.shadow.bias = -0.0005;
    this.sunOffset = new THREE.Vector3(18, 32, 16);
    this.scene.add(this.hemi, this.dir, this.dir.target);
  }

  _applyLight(l) {
    this.hemi.color.setHex(l.hemiSky); this.hemi.groundColor.setHex(l.hemiGround); this.hemi.intensity = l.hemiI;
    this.dir.color.setHex(l.dir); this.dir.intensity = l.dirI;
    this.sunOffset.set(l.dirPos[0], l.dirPos[1], l.dirPos[2]);
    this.renderer.toneMappingExposure = l.exposure;
    this.gradePass.uniforms.uTint.value.set(l.tint[0], l.tint[1], l.tint[2]);
  }

  _setupPost() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.26, 0.45, 0.86);
    this.composer.addPass(this.bloom);
    this.gradePass = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.28 }, uTint: { value: new THREE.Vector3(1, 1, 1) } },
      vertexShader: 'varying vec2 vUv;\nvoid main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D tDiffuse; uniform float uVignette; uniform vec3 uTint; varying vec2 vUv;\nvoid main(){ vec4 t = texture2D(tDiffuse, vUv); vec3 c = t.rgb; float l = dot(c, vec3(0.299,0.587,0.114)); c = mix(vec3(l), c, 1.12) * uTint; float v = smoothstep(0.85, 0.25, length(vUv - 0.5)); c *= mix(1.0 - uVignette, 1.0, v); gl_FragColor = vec4(c, t.a); }'
    });
    this.composer.addPass(this.gradePass);
  }

  applyQuality() {
    const q = QUALITY_PRESETS[this.save.settings.quality] || QUALITY_PRESETS.medium;
    this.preset = q;
    this.scaler.enabled = !!this.save.settings.adaptive;
    if (!this.scaler.enabled) this.scaler.reset();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dprCap) * this.scaler.scale);
    this.renderer.shadowMap.enabled = q.shadows;
    this.dir.castShadow = q.shadows;
    if (this.dir.shadow.mapSize.width !== q.shadowMap) {
      this.dir.shadow.mapSize.set(q.shadowMap, q.shadowMap);
      if (this.dir.shadow.map) { this.dir.shadow.map.dispose(); this.dir.shadow.map = null; }
    }
    this.bloom.enabled = q.bloom; if (q.bloom) this.bloom.strength = q.bloomStrength;
    this.gradePass.enabled = q.grade;
    this.particles.setCap(q.particleCap);
    this.cameraRig.sensitivity = this.save.settings.sensitivity;
    this._onResize();
    // Dekorasi mengikuti preset: bangun ulang dunia saat kualitas berubah di tengah level.
    if (this.world.state && this._lastDecor !== q.decor) { this._lastDecor = q.decor; this.world.load(this.level, q); }
    this._lastDecor = q.decor;
  }

  _onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w, h);
  }

  _on(target, type, fn) { target.addEventListener(type, fn); this._listeners.push([target, type, fn]); }

  _bindWindow() {
    this._on(window, 'resize', () => this._onResize());
    this._on(document, 'visibilitychange', () => { if (document.hidden && this.state === 'PLAYING') this.pause(); });
    this._on(this.canvas, 'webglcontextlost', (e) => { e.preventDefault(); this.ui.toast('Konteks grafis hilang — mencoba pulih…', 4000); if (this.state === 'PLAYING') this.pause(); });
    this._on(this.canvas, 'webglcontextrestored', () => { this.ui.toast('Grafis pulih'); this.applyQuality(); });
  }

  _bindUI() {
    const confirmNew = (fn) => (this.save.hasContinue() ? this.ui.askConfirm('Permainan baru akan menimpa progres tersimpan. Lanjutkan?', fn) : fn());
    this.ui.on = {
      newGame: () => confirmNew(() => this.newGame()),
      continueGame: () => this.continueGame(),
      selectArea: (i) => this.selectArea(i),
      resume: () => this.resume(),
      pause: () => this.pause(),
      restartCheckpoint: () => this.restartCheckpoint(),
      restartLevel: () => this.restartLevel(),
      toTitle: () => this.enterTitle(),
      retry: () => { this.deaths++; this.startLevel(this.levelIndex, { skipIntro: true, restoreScore: true }); },
      hint: () => this.requestHint(true),
      settings: () => this.applyQuality(),
      progressReset: () => { this.ui.refreshMenu(); }
    };
  }

  /* ===================== Alur permainan ===================== */
  newGame() {
    this.save.beginNewGame();
    this.score = 0; this.runTime = 0; this.deaths = 0;
    this.startLevel(0);
  }

  continueGame() {
    if (!this.save.hasContinue()) return;
    const p = this.save.progress;
    this.score = p.run.score; this.runTime = p.run.time; this.deaths = p.run.deaths;
    this.startLevel(Math.min(p.lastLevel, p.unlockedLevel));
  }

  selectArea(i) {
    if (i > this.save.progress.unlockedLevel) return;
    const p = this.save.progress;
    this.score = i === 0 ? 0 : p.run.score; this.runTime = i === 0 ? 0 : p.run.time; this.deaths = i === 0 ? 0 : p.run.deaths;
    this.startLevel(i);
  }

  enterTitle() {
    this.state = 'TITLE';
    this.celebrate = false;
    this.ui.updateBossHUD(false);
    this.ui.hideHint();
    this.audio.setDucked(false);
    this._loadLevel(0, [false, false, false]);
    this.boss = null; this.bossView.show(false); this.enemyViews.clear(); this.particles.clear();
    this.phys.reset({ x: 0, y: 0.4, z: 0 });
    for (let i = 0; i < 40; i++) { this.level.prepare(FIXED_DT); this.phys.step(FIXED_DT, this._idleIntent(), this.env, { wave: false, dash: false }); this.level.fixedUpdate(FIXED_DT, this.phys); }
    this.phys.events.length = 0;
    this.phys.yaw = 0.6;
    this.lumo.setVisible(true); this.lumo.reset(this.phys.pos); this.kipi.setVisible(true); this.kipi.reset(this.phys.pos);
    this.cameraRig.endCinematic();
    this.ui.refreshMenu();
    this.ui.showScreen('screen-title');
    this._syncMusic();
  }

  _idleIntent() { return { wishX: 0, wishZ: 0, jumpPressed: false, jumpHeld: false, glideHeld: false, sprint: false, wave: false, dash: false }; }

  _loadLevel(index, savedSeeds) {
    const def = LEVELS[index];
    this.level = new LevelState(def, savedSeeds);
    this.world.load(this.level, this.preset);
    this._lastDecor = this.preset.decor;
    this._applyLight(def.light);
  }

  startLevel(index, { skipIntro = false, restoreScore = false } = {}) {
    this.levelIndex = index;
    const def = LEVELS[index];
    if (restoreScore) this.score = this.levelStartScore; else this.levelStartScore = this.score;
    this.save.setLastLevel(index);
    this._loadLevel(index, this.save.seedsOf(index));
    this.phys.reset(def.spawn);
    this.level.enemies.spawn(def.enemies);
    this.enemyViews.build(this.level.enemies);
    this.particles.clear();
    this.celebrate = false; this.acc = 0; this.stuck = 0; this.cutsceneT = 0;
    this.lumo.setVisible(true); this.lumo.reset(this.phys.pos);
    this.kipi.setVisible(true); this.kipi.reset(this.phys.pos);
    this.cameraRig.reset(0, def.spawn);
    this.cameraRig.endCinematic();
    this.input.latch.releaseAll();

    if (def.boss) {
      this.boss = new BossLogic();
      this.bossView.reset();
      this.ui.updateBossHUD(true, this.boss.hp, this.boss.maxHp, 1);
    } else {
      this.boss = null; this.bossView.show(false); this.ui.updateBossHUD(false);
    }
    this._syncMusic();
    this.ui.showScreen(null);
    this.ui.showAreaBanner(def.sub, def.name);
    this._syncHUD(true);

    const begin = () => { this.cameraRig.endCinematic(); this.state = 'PLAYING'; this.last = performance.now(); };
    if (skipIntro) { begin(); return; }
    this.state = 'DIALOGUE';
    this.dlgWatch = 0;
    if (def.boss) this.cameraRig.setCinematic({ x: 0, y: 9, z: 20 }, { x: 0, y: 3, z: -3 });
    this.ui.startDialogue(STORY[index].intro, begin);
  }

  pause() {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.audio.setDucked(true);
    this.ui.showScreen('screen-pause');
  }

  resume() {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.audio.setDucked(false);
    this.ui.showScreen(null);
    this.last = performance.now(); this.acc = 0;
    this.input.latch.releaseAll();
  }

  restartCheckpoint() {
    if (this.state !== 'PAUSED') return;
    if (this.boss) { this.startLevel(this.levelIndex, { skipIntro: true, restoreScore: true }); return; }
    this.phys.respawn(); this.phys.events.length = 0;
    this.level.resetPuzzles();
    this.lumo.reset(this.phys.pos); this.cameraRig.reset(this.cameraRig.yaw, this.phys.pos);
    this.resume();
  }

  restartLevel() { this.startLevel(this.levelIndex, { skipIntro: true, restoreScore: true }); }

  _syncMusic() {
    if (!this.audio.ctx) return;
    const def = LEVELS[this.levelIndex];
    if (this.state === 'TITLE') { this.audio.setMusic('menu'); this.audio.setAmbience('meadow'); return; }
    const key = this.boss ? `boss${this.boss.phase}` : MUSIC_BY_LEVEL[this.levelIndex];
    this.audio.setMusic(key);
    this.audio.setAmbience(def.theme);
  }

  _completeLevel() {
    const def = LEVELS[this.levelIndex];
    const stars = calcStars({ coins: this.level.coinsCollected, totalCoins: this.level.coins.length, hp: this.phys.hp });
    this.score += 300;
    this.save.completeLevel(this.levelIndex, { stars, score: this.score, time: this.runTime, deaths: this.deaths });
    this.audio.sfx('victory');
    this.particles.confetti(this.phys.pos.x, this.phys.pos.y, this.phys.pos.z);
    this.celebrate = true;
    this.state = 'DIALOGUE'; this.dlgWatch = 0;
    this.input.latch.releaseAll();
    this.ui.startDialogue(STORY[this.levelIndex].outro, () => {
      this.celebrate = false;
      if (this.levelIndex + 1 < TOTAL_AREAS) { this.startLevel(this.levelIndex + 1); return; }
      this.state = 'VICTORY';
      this.cameraRig.setCinematic({ x: 0, y: 12, z: 16 }, { x: 0, y: 3, z: -6 }, { center: { x: 0, z: -4 }, radius: 18, height: 10, speed: 0.25 });
      this.celebrate = true;
      this.audio.setMusic('victory');
      this.ui.updateBossHUD(false);
      this.ui.showVictory({
        seeds: this.save.totalSeeds(), time: this.runTime, score: this.score, best: this.save.progress.bestScore,
        achievements: achievements({ seeds: this.save.totalSeeds(), totalSeeds: TOTAL_SEEDS, deaths: this.deaths, time: this.runTime })
      });
    });
    void def;
  }

  /* ===================== Petunjuk Kipi ===================== */
  requestHint(manual) {
    if (this.state !== 'PLAYING') return;
    const obj = pickObjective(this.level, this.phys.pos, this.boss);
    if (!obj) { if (manual) this.ui.showHint('Terus maju, Lumo! Kamu pasti bisa.'); return; }
    this.kipi.guideTo(obj, 4.5);
    this.audio.sfx('kipi');
    const text = { seed: 'Ada Benih Cahaya di sana — ikuti aku!', portal: 'Gerbang sudah terbuka! Masuklah!', bomb: 'Pantulkan bom itu dengan Gelombang (E)!', boss: 'Baron di sana! Tunggu bom lalu pantulkan.' }[obj.kind];
    this.ui.showHint(text);
    this.stuck = 0;
  }

  /* ===================== Simulasi (fixed step) ===================== */
  _wish(intent) {
    const yaw = this.cameraRig.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    intent.wishX = rx * intent.moveX + fx * -intent.moveZ;
    intent.wishZ = rz * intent.moveX + fz * -intent.moveZ;
    return intent;
  }

  _fixedStep() {
    const dt = FIXED_DT;
    const def = LEVELS[this.levelIndex];
    this.runTime += dt;
    this.stuck += dt;

    this.level.prepare(dt);
    const intent = this._wish(this.input.sample());
    const ab = def.abilities;
    this.phys.step(dt, intent, this.env, ab);
    this._handlePhys();

    this.level.fixedUpdate(dt, this.phys);
    this._handleLevel(this.level.drain());

    if (this.boss) {
      this.boss.update(dt, this.phys);
      this._handleBoss(this.boss.drain());
    }

    // Langkah kaki
    const hs = this.phys.hSpeed;
    if (this.phys.grounded && hs > 2.2) {
      this.stepTimer -= dt * (hs / 8);
      if (this.stepTimer <= 0) { this.stepTimer = 0.28; this.audio.sfx('step'); this.particles.burst(this.phys.pos.x, this.phys.pos.y + 0.1, this.phys.pos.z, 0xfef3c7, 2, 1.4); }
    }

    // Jatuh ke lautan awan
    if (this.phys.pos.y < FALL_Y && !this.phys.dead) {
      this.phys.takeDamage(1);
      this.phys.invuln = 0;
      this._handlePhys();
      if (!this.phys.dead) {
        this.phys.respawn();
        this._handlePhys();
        this.level.resetPuzzles();
        this.cameraRig.addShake(0.3);
        this.kipi.react('danger');
        this.ui.showHint('Hati-hati! Pakai Melayang (tahan Spasi) agar tidak jatuh.', 3500);
      }
    }

    if (this.phys.dead && this.state === 'PLAYING') {
      this.state = 'GAMEOVER';
      this.ui.showGameOver(this.score);
    }

    // Kipi menawarkan petunjuk bila lama tidak ada progres
    if (this.stuck > 35) { this.stuck = 0; this.requestHint(false); }
  }

  _handlePhys() {
    const p = this.phys, pe = p.events;
    for (const e of pe) {
      this.lumo.onEvent(e);
      switch (e.t) {
        case 'jump': this.audio.sfx('jump'); this.particles.burst(p.pos.x, p.pos.y + 0.1, p.pos.z, 0xfffdf5, 7, 2.5); break;
        case 'land': this.audio.sfx('land'); this.cameraRig.addShake(0.12 * e.impact); this.particles.burst(p.pos.x, p.pos.y + 0.08, p.pos.z, 0xfffdf5, 8, 2.8); break;
        case 'glideStart': this.audio.sfx('glide'); break;
        case 'dash': this.audio.sfx('dash'); this.cameraRig.addShake(0.22); this.cameraRig.punchFov(0.6); this.particles.burst(p.pos.x, p.pos.y + 0.7, p.pos.z, 0xffd147, 14, 5); break;
        case 'wave': this.audio.sfx('wave'); this.cameraRig.addShake(0.14); break;
        case 'bounce': this.audio.sfx('bounce'); break;
        case 'hurt': this.audio.sfx('hurt'); this.cameraRig.addShake(0.28); this.kipi.react('danger'); break;
        default: break;
      }
    }
    pe.length = 0;
  }

  _handleLevel(events) {
    const P = this.phys.pos, pt = this.particles;
    for (const e of events) {
      switch (e.t) {
        case 'coin': this.score += 50; this.audio.sfx('coin'); pt.burst(e.x, e.y, e.z, 0x5ce1e6, 8, 3); this.stuck = 0; break;
        case 'seed': {
          this.score += 250; this.audio.sfx('seed'); pt.burst(e.x, e.y, e.z, 0xffd147, 22, 5.5);
          this.save.markSeed(this.levelIndex, e.idx);
          this.lumo.onEvent({ t: 'collect' }); this.kipi.react('seed'); this.stuck = 0;
          this.ui.toast(`🌱 Benih Cahaya ${this.level.seedsCollected}/${this.level.totalSeeds}`);
          break;
        }
        case 'portalOpen': this.audio.sfx('portal'); pt.burst(e.x, e.y + 1.6, e.z, 0x52e3a8, 25, 6); this.ui.toast('✨ Gerbang terbuka!'); this.kipi.react('portal'); break;
        case 'portalEnter': if (this.state === 'PLAYING') this._completeLevel(); break;
        case 'checkpoint': this.audio.sfx('checkpoint'); pt.burst(e.x, e.y + 2, e.z, 0xffd147, 16, 4.2); this.ui.toast('📍 Checkpoint'); this.kipi.react('checkpoint'); this.stuck = 0; break;
        case 'hint': this.ui.showHint(e.text); this.audio.sfx('kipi'); this.kipi.react('hint'); this.stuck = 0; break;
        case 'ghostSolid': pt.burst(e.x, e.y + 0.3, e.z, 0x52e3a8, 6, 3); this.audio.sfx('crystal'); break;
        case 'blockPush': pt.burst(e.x, e.y, e.z, 0x5ce1e6, 8, 3); this.audio.sfx('bonk'); break;
        case 'crystal': this.audio.sfx('crystal'); pt.burst(e.x, e.y + 1.5, e.z, 0x5eead4, 16, 4); this.stuck = 0; break;
        case 'rune': this.audio.sfx('puzzle'); pt.burst(e.x, e.y + 0.5, e.z, 0x52e3a8, 16, 4.5); this.ui.toast('🔓 Jalur terbuka!'); this.kipi.react('puzzle'); this.stuck = 0; break;
        case 'gateOpen': this.audio.sfx('puzzle'); pt.burst(e.x, e.y + 0.5, e.z, 0x52e3a8, 20, 5); this.ui.toast('🔓 Gerbang kristal terbuka!'); this.kipi.react('puzzle'); this.stuck = 0; break;
        case 'stomp': this.score += 120; this.audio.sfx('bonk'); this.cameraRig.addShake(0.18); pt.burst(e.x, e.y + 0.6, e.z, 0xc4b5fd, 16, 4.8); this.lumo.onEvent({ t: 'bounce' }); this.kipi.react('enemy'); this.stuck = 0; break;
        case 'enemyHurt': this.cameraRig.addShake(0.28); break;
        case 'hopLand': if (Math.hypot(e.x - P.x, e.z - P.z) < 14) this.audio.sfx('enemy'); break;
        default: break;
      }
    }
  }

  _handleBoss(events) {
    const pt = this.particles, b = this.boss;
    for (const e of events) {
      switch (e.t) {
        case 'telegraph': this.audio.sfx('bossTelegraph'); this.kipi.react('danger'); break;
        case 'attack': this.audio.sfx('bossAttack'); this.cameraRig.addShake(e.kind === 'charge' ? 0.35 : 0.2); break;
        case 'bombReflected': this.audio.sfx('wave'); pt.burst(e.x, e.y, e.z, 0x52e3a8, 12, 4.5); break;
        case 'bossHit':
          this.score += 300; this.audio.sfx('bossHit'); this.cameraRig.addShake(0.4);
          pt.burst(e.x, e.y, e.z, 0xffd147, 24, 6.5);
          this.ui.updateBossHUD(true, b.hp, b.maxHp, b.phase); this.stuck = 0;
          break;
        case 'phase':
          this.audio.sfx('bossPhase'); this.cameraRig.addShake(0.35); this.cameraRig.punchFov(1);
          pt.burst(e.x, e.y, e.z, 0xff758f, 26, 6.5);
          this.ui.showHint(e.phase === 2 ? BOSS_LINES.phase2 : BOSS_LINES.phase3, 4500);
          this.ui.updateBossHUD(true, b.hp, b.maxHp, b.phase);
          this.audio.setMusic(`boss${e.phase}`);
          this.cameraRig.setCinematic({ x: 0, y: 11, z: 14 }, { x: e.x, y: e.y, z: e.z });
          setTimeout(() => { if (!this._disposed) this.cameraRig.endCinematic(); }, 1600);
          break;
        case 'exposed': this.ui.showHint('Baron kelelahan! Serang dengan Air Dash (X)!', 3500); break;
        case 'hurtPlayer': this.cameraRig.addShake(0.25); break;
        case 'defeated': this._bossDefeated(e); break;
        default: break;
      }
    }
  }

  _bossDefeated(e) {
    this.ui.updateBossHUD(true, 0, b0(this.boss), 3);
    this.state = 'CUTSCENE'; this.cutsceneT = 3.4;
    this.world.igniteLantern();
    this.particles.confetti(0, 3, -4);
    this.particles.burst(e.x, e.y, e.z, 0xffd147, 40, 8);
    this.audio.sfx('victory');
    this.celebrate = true;
    this.cameraRig.setCinematic({ x: 0, y: 8, z: 12 }, { x: 0, y: 4, z: -8 }, { center: { x: 0, z: -6 }, radius: 14, height: 7, speed: 0.4 });
    this.ui.showHint('Cahaya kembali… Baron Jelaga tidak lagi sendirian. 💛', 3200);
  }

  /* ===================== Loop ===================== */
  _syncHUD(force = false) {
    const def = LEVELS[this.levelIndex];
    const L = this.level;
    const progress = this.boss ? 1 - this.boss.hp / this.boss.maxHp : L.totalSeeds ? L.seedsCollected / L.totalSeeds : 0;
    this.ui.updateHUD({
      hp: this.phys.hp, maxHp: this.phys.maxHp, seeds: L.seedsCollected, totalSeeds: L.totalSeeds, score: this.score,
      areaName: `Area ${this.levelIndex + 1}: ${def.name}`, abilityText: def.abilityHint,
      stamina: this.phys.glideStamina / PHYS.glideStamina, progress, abilities: def.abilities,
      waveReady: this.phys.waveCooldown <= 0, dashReady: this.phys.dashCooldown <= 0 && this.phys.dashAvailable
    });
    void force;
  }

  _loop(now) {
    if (this._disposed) return;
    this._raf = requestAnimationFrame((t) => this._loop(t));
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, MAX_FRAME_DT);
    this.tick(dt);
  }

  /** Satu frame penuh (dipisah dari rAF agar dapat dipanggil deterministik oleh tes). */
  tick(dt) {
    this.input.poll(dt);
    this.input.updateTouchVisibility(this.state === 'PLAYING');
    this._fps(dt);

    // Edge level-UI (sekali konsumsi)
    if (this.input.consumeUI('pause')) {
      if (this.state === 'PLAYING') this.pause();
      else if (this.state === 'PAUSED' && this.ui.current === 'screen-pause') this.resume();
      else if (this.state === 'DIALOGUE' && this.ui.dialogueActive) this.ui.skipDialogue();
    }
    if (this.state === 'DIALOGUE') {
      if (this.input.consumeUI('advance')) this.ui.advanceDialogue();
      this.dlgWatch += dt;
      if (!this.ui.dialogueActive && this.dlgWatch > 1.5) { this.dlgWatch = 0; this.ui.skipDialogue(); if (this.state === 'DIALOGUE') this.state = 'PLAYING'; } // pengaman anti-macet
    }
    if (this.state === 'PLAYING' && this.input.consumeUI('hint')) this.requestHint(true);

    if (this.scaler.tick(dt)) this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.preset.dprCap) * this.scaler.scale), this._onResize();

    const paused = this.state === 'PAUSED';
    if (!paused) this.visualTime += dt;
    const t = this.visualTime;
    this.audio.update(dt, this.state === 'PLAYING' || this.state === 'DIALOGUE' || this.state === 'CUTSCENE' || this.state === 'TITLE' || this.state === 'VICTORY');

    let alpha = 1;
    if (this.state === 'PLAYING') {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= FIXED_DT && steps < MAX_STEPS_PER_FRAME && this.state === 'PLAYING') {
        this._fixedStep();
        this.input.endStep();
        this.acc -= FIXED_DT; steps++;
      }
      if (steps === MAX_STEPS_PER_FRAME) this.acc = 0;
      alpha = this.acc / FIXED_DT;
      this._syncHUD();
      if (this.boss) this.ui.updateBossHUD(true, this.boss.hp, this.boss.maxHp, this.boss.phase);
      // embun saat melayang
      if (this.phys.gliding) { this.glideTimer -= dt; if (this.glideTimer <= 0) { this.glideTimer = 0.07; this.particles.trail(this.phys.pos.x, this.phys.pos.y + 1.7, this.phys.pos.z, 0x9be7ff); } }
    } else if (this.state === 'CUTSCENE') {
      this.cutsceneT -= dt;
      this.boss.update(dt, this.phys);
      this.boss.drain();
      if (this.cutsceneT <= 0) { this.cameraRig.endCinematic(); this._completeLevel(); }
    } else if (this.state === 'TITLE') {
      this.input.endStep();
    }
    if (this.state !== 'PLAYING') this.input.endStep();

    // Visual
    if (!paused) {
      this.lumo.update(dt, this.phys, alpha, t, { celebrate: this.celebrate || this.state === 'VICTORY', defeated: this.state === 'GAMEOVER' });
      this.kipi.update(dt, this.lumo.position, this.cameraRig.yaw, t, this.particles);
      if (this.level) { this.world.update(t, this.particles); this.enemyViews.update(this.level.enemies, this.phys.pos); }
      if (this.boss) this.bossView.update(dt, this.boss, this.phys.pos, t, this.particles);
      this.particles.update(dt);
      if (this.state === 'PLAYING' || this.state === 'CUTSCENE' || this.state === 'DIALOGUE') {
        const L = this.level;
        if (L) { this.dir.position.set(this.phys.pos.x + this.sunOffset.x, this.phys.pos.y + this.sunOffset.y, this.phys.pos.z + this.sunOffset.z); this.dir.target.position.set(this.phys.pos.x, this.phys.pos.y, this.phys.pos.z); }
      }
    }
    const cam = this.input.consumeCamera();
    const camInput = this.state === 'PLAYING' ? cam : { x: 0, y: 0 };
    this.cameraRig.update(dt, this.camView, camInput, this.world, this.state === 'TITLE' ? 'title' : 'follow', t);

    this._render();
  }

  _fps(dt) {
    const s = this.stats;
    s.frames++; s._t += dt; s._f++;
    if (s._t >= 1) { s.fps = s._f / s._t; s._t = 0; s._f = 0; }
  }

  _render() {
    if (this.preset.bloom || this.preset.grade) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    this._listeners.forEach(([t, ty, fn]) => t.removeEventListener(ty, fn));
    this._listeners = [];
    this.input.dispose();
    this.world.dispose(); this.lumo.dispose(); this.kipi.dispose(); this.enemyViews.dispose(); this.bossView.dispose();
    this.particles.dispose(this.scene);
    ToonKit.disposeAll();
    this.composer.dispose && this.composer.dispose();
    this.renderer.dispose();
  }
}

function b0(boss) { return boss.maxHp; }
