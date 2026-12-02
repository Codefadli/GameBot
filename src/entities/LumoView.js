import * as THREE from 'three';
import { ToonKit } from '../render/ToonKit.js';

const clamp = THREE.MathUtils.clamp;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/**
 * Lumo — roh embun biru bertopi jamur & bersyal awan. Seluruh animasi PROSEDURAL:
 * idle, walk, run, jump, fall, land, glide, air dash, collect, hurt, celebrate, defeated
 * + squash & stretch (pegas), pegas topi, pegas syal berantai, kedip & ekspresi mulut.
 * Model menghadap +Z lokal; root diputar yaw+π agar wajah menghadap arah gerak
 * (versi asli memperlihatkan wajah ke kamera saat berlari menjauh).
 */
export class LumoView {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.visual = new THREE.Group();
    this.root.add(this.visual);
    this.state = 'idle';
    this.timers = { land: 0, hurt: 0, collect: 0, blink: 2.5, blinkOpen: 0 };
    this.walkPhase = 0; this.idlePhase = 0; this.celebPhase = 0;
    this.scaleY = 1; this.scaleVel = 0; this.dashStretch = 0;
    this.capSpring = { x: 0, z: 0, vx: 0, vz: 0 };
    this.prevVel = { x: 0, y: 0, z: 0 };
    this.pose = { bodyY: 0.62, lean: 0, armLa: 0, armRa: 0, armLx: 0, armRx: 0, footLy: 0.14, footLz: 0, footRy: 0.14, footRz: 0, capS: 1, capSY: 1, capLift: 0, eye: 1, roll: 0 };
    this.mouth = 'smile';
    this.velocity = { x: 0, y: 0, z: 0 };
    this._build();
    this.scarfPos = this.scarf.map(() => new THREE.Vector3());
    scene.add(this.root);
    scene.add(this.scarfGroup);
  }

  get position() { return this.root.position; }

  _build() {
    const bodyMat = ToonKit.makeMaterial(0x5ce1e6, { rimColor: 0xffffff, rimStrength: 0.7 });
    const capMat = ToonKit.makeMaterial(0xfff3c4, { rimColor: 0xffd147, rimStrength: 0.5 });
    const spotMat = ToonKit.makeMaterial(0xff758f);
    const dark = new THREE.MeshBasicMaterial({ color: 0x24192b });
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const scarfMat = ToonKit.makeMaterial(0xffffff, { rimColor: 0x7dd3fc, rimStrength: 0.8 });
    this._ownMats = [dark, white];

    const bodyGeo = new THREE.SphereGeometry(0.58, 22, 18); bodyGeo.scale(1.0, 1.06, 0.96);
    this.body = new THREE.Mesh(bodyGeo, bodyMat); this.body.position.y = 0.62; this.body.castShadow = true;
    ToonKit.addOutline(this.body, 0.038); this.visual.add(this.body);

    this.eyes = new THREE.Group(); this.eyes.position.set(0, 0.68, 0.48); this.visual.add(this.eyes);
    this.eyeL = new THREE.Group(); this.eyeR = new THREE.Group();
    [[this.eyeL, -0.2], [this.eyeR, 0.2]].forEach(([g, ex]) => {
      const sc = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), white); sc.scale.set(0.95, 1.15, 0.55);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), dark); pu.scale.set(0.9, 1.15, 0.6); pu.position.set(0, 0, 0.055);
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), white); sh.position.set(0.03, 0.04, 0.095);
      g.add(sc, pu, sh); g.position.set(ex, 0, 0); this.eyes.add(g);
    });

    // Mulut: lengkung senyum + bulat "O"
    this.mouthGroup = new THREE.Group(); this.mouthGroup.position.set(0, 0.4, 0.53); this.visual.add(this.mouthGroup);
    this.mouthSmile = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 6, 12, Math.PI), dark); this.mouthSmile.rotation.z = Math.PI;
    this.mouthO = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), dark); this.mouthO.scale.set(0.9, 1.1, 0.4);
    this.mouthGroup.add(this.mouthSmile, this.mouthO);

    [-0.31, 0.31].forEach((cx) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), spotMat); b.scale.set(1.2, 0.7, 0.4); b.position.set(cx, 0.52, 0.44); this.visual.add(b);
    });

    // Topi jamur + bintik
    this.cap = new THREE.Group(); this.cap.position.set(0, 1.15, 0); this.visual.add(this.cap);
    this.capPivot = new THREE.Group(); this.cap.add(this.capPivot);
    const capMesh = new THREE.Mesh(new THREE.SphereGeometry(0.74, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), capMat);
    capMesh.castShadow = true; ToonKit.addOutline(capMesh, 0.04); this.capPivot.add(capMesh);
    [[0, 0.68, 0.15], [-0.42, 0.46, 0.32], [0.42, 0.46, 0.32], [-0.38, 0.44, -0.35], [0.38, 0.44, -0.35]].forEach(([x, y, z]) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), spotMat); s.position.set(x, y, z); this.capPivot.add(s);
    });

    // Lengan (pivot bahu) & kaki
    const limb = new THREE.SphereGeometry(0.16, 12, 10);
    this.armL = new THREE.Group(); this.armR = new THREE.Group();
    this.armL.position.set(-0.56, 0.7, 0); this.armR.position.set(0.56, 0.7, 0);
    const aL = new THREE.Mesh(limb, bodyMat); aL.position.set(-0.08, -0.2, 0);
    const aR = new THREE.Mesh(limb, bodyMat); aR.position.set(0.08, -0.2, 0);
    this.armL.add(aL); this.armR.add(aR);
    this.footL = new THREE.Mesh(limb, capMat); this.footR = new THREE.Mesh(limb, capMat);
    this.footL.scale.set(1, 0.75, 1.3); this.footR.scale.set(1, 0.75, 1.3);
    ToonKit.addOutline(this.footL, 0.03); ToonKit.addOutline(this.footR, 0.03);
    this.visual.add(this.armL, this.armR, this.footL, this.footR);

    // Syal awan: cincin leher + 4 gumpalan yang mengikuti dengan pegas (di ruang dunia)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.12, 8, 18), scarfMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.98;
    ToonKit.addOutline(ring, 0.025); this.visual.add(ring);
    this.scarfGroup = new THREE.Group();
    this.scarf = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.17 - i * 0.025, 10, 8), scarfMat);
      ToonKit.addOutline(m, 0.025); this.scarfGroup.add(m); this.scarf.push(m);
    }

    // Cincin Gelombang Kristal
    const rg = new THREE.RingGeometry(0.4, 0.75, 28); rg.rotateX(-Math.PI / 2);
    this.waveRing = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0x5ce1e6, side: THREE.DoubleSide, transparent: true, opacity: 0 }));
    this.waveRing.visible = false;
    this.waveT = 0;
    this.scene.add(this.waveRing);
  }

  setVisible(v) { this.root.visible = v; this.scarfGroup.visible = v; }

  reset(pos) {
    this.root.position.set(pos.x, pos.y, pos.z);
    this.scarf.forEach((m, i) => { m.position.set(pos.x, pos.y + 0.8, pos.z); this.scarfPos[i].set(pos.x, pos.y + 0.8, pos.z); });
    this.scaleY = 1; this.scaleVel = 0; this.state = 'idle';
    this.timers.land = this.timers.hurt = this.timers.collect = 0;
    this.velocity = { x: 0, y: 0, z: 0 };
  }

  squash(target, vel = 0) { this.scaleY = target; this.scaleVel = vel; }

  onEvent(e) {
    switch (e.t) {
      case 'jump': this.squash(1.34, -3.5); break;
      case 'bounce': this.squash(1.42, -4); break;
      case 'land': this.squash(1 - 0.34 * e.impact, 3.2 * e.impact); this.timers.land = 0.2; break;
      case 'hurt': this.squash(0.68, 4.5); this.timers.hurt = 0.55; break;
      case 'dash': this.squash(0.8, 3); this.dashStretch = 1; break;
      case 'wave': this.squash(1.22, -2); this.waveT = 0.45; this.waveRing.position.set(e.x, e.y + 0.25, e.z); this.waveRing.visible = true; break;
      case 'collect': this.timers.collect = 0.7; this.squash(1.3, -3); break;
      case 'respawn': this.squash(1.3, 0); break;
      default: break;
    }
  }

  _pickState(p, flags) {
    if (flags.defeated || p.dead) return 'defeated';
    if (flags.celebrate) return 'celebrate';
    if (this.timers.hurt > 0) return 'hurt';
    if (p.dashTimer > 0) return 'dash';
    if (p.gliding) return 'glide';
    if (this.timers.collect > 0) return 'collect';
    if (!p.grounded) return p.vel.y > 0.5 ? 'jump' : 'fall';
    if (this.timers.land > 0) return 'land';
    const hs = Math.hypot(p.vel.x, p.vel.z);
    return hs > 9.5 ? 'run' : hs > 0.9 ? 'walk' : 'idle';
  }

  /** @param p PlayerPhysics  @param alpha interpolasi render  @param camYaw yaw kamera (untuk Kipi tidak dipakai di sini) */
  update(dt, p, alpha, time, flags = {}) {
    dt = Math.min(dt, 0.05);
    const T = this.timers;
    T.land = Math.max(0, T.land - dt); T.hurt = Math.max(0, T.hurt - dt); T.collect = Math.max(0, T.collect - dt);
    this.dashStretch = Math.max(0, this.dashStretch - dt * 5);

    this.root.position.set(
      p.prevPos.x + (p.pos.x - p.prevPos.x) * alpha,
      p.prevPos.y + (p.pos.y - p.prevPos.y) * alpha,
      p.prevPos.z + (p.pos.z - p.prevPos.z) * alpha
    );
    this.velocity = p.vel;
    const celebrating = flags.celebrate;
    this.celebPhase += dt * 9;
    this.root.rotation.y = p.yaw + Math.PI + (celebrating ? Math.sin(this.celebPhase * 0.35) * 0.5 : 0);

    // Kedip saat invulnerable (kecuali defeated)
    this.visual.visible = !(p.invuln > 0 && !p.dead && Math.floor(p.invuln * 18) % 2 === 1);

    const state = this._pickState(p, flags);
    this.state = state;
    const hs = Math.hypot(p.vel.x, p.vel.z);
    this.walkPhase += dt * (4 + hs * 1.45);
    this.idlePhase += dt * 3;
    const sw = Math.sin(this.walkPhase);
    const g = p.grounded;

    // Target pose per state
    const t = { bodyY: 0.62, lean: 0, armLa: 0.1, armRa: 0.1, armLx: 0, armRx: 0, footLy: 0.14, footLz: 0, footRy: 0.14, footRz: 0, capS: 1, capSY: 1, capLift: 0, eye: 1, roll: 0 };
    let mouth = 'smile';
    switch (state) {
      case 'idle':
        t.bodyY += Math.sin(this.idlePhase) * 0.03; t.armLa = 0.12 + Math.sin(this.idlePhase) * 0.05; t.armRa = 0.12 - Math.sin(this.idlePhase) * 0.05;
        t.capLift = Math.sin(this.idlePhase) * 0.02; break;
      case 'walk': case 'run': {
        const run = state === 'run' ? 1 : 0.55;
        t.bodyY += Math.abs(sw) * 0.1 * run; t.lean = 0.12 + 0.2 * run;
        t.footLy += Math.max(0, sw) * 0.16 * run; t.footRy += Math.max(0, -sw) * 0.16 * run;
        t.footLz = sw * 0.45 * run; t.footRz = -sw * 0.45 * run;
        t.armLx = -sw * 0.9 * run; t.armRx = sw * 0.9 * run; t.armLa = 0.25; t.armRa = 0.25;
        t.capLift = Math.abs(sw) * 0.04; if (state === 'run') mouth = 'o'; break;
      }
      case 'jump': t.armLa = 2.3; t.armRa = 2.3; t.footLy = 0.35; t.footRy = 0.35; t.capSY = 1.1; t.capLift = 0.08; t.lean = -0.06; break;
      case 'fall': t.armLa = 1.5; t.armRa = 1.5; t.footLy = 0.05; t.footRy = 0.05; t.capS = 1.12; t.capLift = 0.14; mouth = 'o'; t.eye = 1.15; break;
      case 'land': t.armLa = 0.8; t.armRa = 0.8; t.lean = 0.1; t.eye = 0.7; break;
      case 'glide': t.armLa = 1.45; t.armRa = 1.45; t.lean = 0.35; t.capS = 1.42; t.capSY = 0.85; t.capLift = 0.14; t.footLy = 0.28; t.footRy = 0.28; break;
      case 'dash': t.lean = 1.05; t.armLa = 0.3; t.armRa = 0.3; t.armLx = 1.4; t.armRx = 1.4; t.footLy = 0.3; t.footRy = 0.3; mouth = 'o'; break;
      case 'collect': t.armLa = 2.9; t.armRa = 2.9; t.bodyY += Math.abs(Math.sin(this.celebPhase)) * 0.12; t.capLift = 0.08; break;
      case 'hurt': t.armLa = 1.1; t.armRa = 1.1; t.eye = 0.12; mouth = 'o'; t.roll = Math.sin(time * 60) * 0.18; break;
      case 'celebrate': t.bodyY += Math.abs(Math.sin(this.celebPhase)) * 0.35; t.armLa = 2.6 + Math.sin(this.celebPhase * 1.3) * 0.4; t.armRa = 2.6 - Math.sin(this.celebPhase * 1.3) * 0.4; t.capLift = 0.1; t.footLy = 0.14 + Math.abs(Math.sin(this.celebPhase)) * 0.2; t.footRy = t.footLy; break;
      case 'defeated': t.lean = -1.15; t.bodyY = 0.5; t.armLa = 1.6; t.armRa = 1.6; t.eye = 0.05; t.capLift = -0.1; t.capS = 0.9; mouth = 'o'; break;
      default: break;
    }
    if (g && state === 'idle') { /* mata ber-kedip */
      T.blink -= dt;
      if (T.blink <= 0) { T.blink = 2.2 + Math.random() * 2.5; T.blinkOpen = 0.12; }
    }
    if (T.blinkOpen > 0) { T.blinkOpen -= dt; t.eye = 0.08; }

    const k = state === 'dash' || state === 'hurt' ? 30 : 16;
    const P = this.pose;
    for (const key of Object.keys(t)) P[key] = damp(P[key], t[key], k, dt);

    // Squash & stretch (pegas)
    const force = (1 - this.scaleY) * 140;
    this.scaleVel = (this.scaleVel + force * dt) * Math.exp(-13 * dt);
    this.scaleY += this.scaleVel * dt;
    const sy = clamp(this.scaleY, 0.58, 1.48);
    const sxz = 1 / Math.sqrt(sy);
    this.visual.scale.set(sxz, sy, sxz * (1 + this.dashStretch * 0.35));
    this.visual.rotation.x = P.lean;
    this.visual.rotation.z = P.roll + (p.turnDiff ? clamp(-p.turnDiff * 0.12, -0.3, 0.3) : 0);

    this.body.position.y = P.bodyY;
    this.eyes.position.y = P.bodyY + 0.06;
    this.mouthGroup.position.y = P.bodyY - 0.22;
    this.eyeL.scale.y = P.eye; this.eyeR.scale.y = P.eye;
    this.mouthSmile.visible = mouth === 'smile'; this.mouthO.visible = mouth !== 'smile';

    this.armL.position.y = this.armR.position.y = P.bodyY + 0.08;
    this.armL.rotation.set(P.armLx, 0, -P.armLa);
    this.armR.rotation.set(P.armRx, 0, P.armRa);
    this.footL.position.set(-0.24, P.footLy, P.footLz * 0.45);
    this.footR.position.set(0.24, P.footRy, P.footRz * 0.45);

    // Pegas topi: condong berlawanan dengan percepatan
    const ax = (p.vel.x - this.prevVel.x) / Math.max(dt, 1e-3), ay = (p.vel.y - this.prevVel.y) / Math.max(dt, 1e-3), az = (p.vel.z - this.prevVel.z) / Math.max(dt, 1e-3);
    this.prevVel.x = p.vel.x; this.prevVel.y = p.vel.y; this.prevVel.z = p.vel.z;
    const cy = Math.cos(-p.yaw - Math.PI), sy2 = Math.sin(-p.yaw - Math.PI);
    const lx = ax * cy - az * sy2, lz = ax * sy2 + az * cy; // percepatan di ruang lokal
    const S = this.capSpring;
    S.vx += (-lz * 0.004 - S.x * 90 - S.vx * 9) * dt + clamp(-ay * 0.0004, -0.05, 0.05);
    S.vz += (lx * 0.004 - S.z * 90 - S.vz * 9) * dt;
    S.x = clamp(S.x + S.vx * dt, -0.5, 0.5); S.z = clamp(S.z + S.vz * dt, -0.5, 0.5);
    this.cap.position.y = P.bodyY + 0.53 + P.capLift;
    const gs = damp(this.cap.scale.x, P.capS, 14, dt), gy = damp(this.cap.scale.y, P.capSY, 14, dt);
    this.cap.scale.set(gs, gy, gs);
    this.capPivot.rotation.set(S.x, 0, S.z + Math.sin(this.idlePhase * 1.2) * 0.04);

    // Syal berantai: tiap gumpal mengejar pendahulunya + terseret arah gerak
    const back = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
    let ax0 = this.root.position.x + back.x * 0.35, ay0 = this.root.position.y + P.bodyY + 0.42, az0 = this.root.position.z + back.z * 0.35;
    for (let i = 0; i < 4; i++) {
      const s = this.scarfPos[i];
      const tx = ax0 + back.x * 0.2 - p.vel.x * 0.035 * (i + 1);
      const ty = ay0 - 0.03 + Math.sin(time * 7 + i * 1.2) * 0.04 - p.vel.y * 0.012 * (i + 1) * (p.grounded ? 0 : 1);
      const tz = az0 + back.z * 0.2 - p.vel.z * 0.035 * (i + 1);
      const kk = Math.min(1, (18 - i * 3) * dt);
      s.x += (tx - s.x) * kk; s.y += (ty - s.y) * kk; s.z += (tz - s.z) * kk;
      this.scarf[i].position.copy(s);
      ax0 = s.x; ay0 = s.y; az0 = s.z;
    }

    // Cincin gelombang
    if (this.waveT > 0) {
      this.waveT -= dt;
      const q = 1 - Math.max(0, this.waveT) / 0.45, s = 1 + q * 6.5;
      this.waveRing.scale.set(s, 1, s); this.waveRing.material.opacity = (1 - q) * 0.85;
      if (this.waveT <= 0) this.waveRing.visible = false;
    }
  }

  dispose() {
    this.scene.remove(this.root); this.scene.remove(this.scarfGroup); this.scene.remove(this.waveRing);
    const geos = new Set();
    [this.root, this.scarfGroup, this.waveRing].forEach((r) => r.traverse((o) => { if (o.geometry) geos.add(o.geometry); }));
    geos.forEach((g) => g.dispose());
    this.waveRing.material.dispose();
    this._ownMats.forEach((m) => m.dispose());
  }
}
