import * as THREE from 'three';
import { ToonKit, disposeTree } from '../render/ToonKit.js';
import { buildDecor } from './Decor.js';

/**
 * Lapisan visual dunia: langit gradien, awan latar, lautan awan, serta mesh level yang dibangun
 * dari LevelState (logika). World hanya MEMBACA state; tidak membuat keputusan gameplay.
 */
export class World {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.state = null;
    this.meshes = { plat: new Map(), seeds: [], coins: [], cps: [], blocks: [], switches: [], crystals: [], updrafts: [], portal: null };
    this.lantern = null;
    this._owned = [];
    this._buildBackdrop();
  }

  _buildBackdrop() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: new THREE.Color(0x38bdf8) }, uBottom: { value: new THREE.Color(0xfef3c7) } },
      vertexShader: 'varying vec3 vW;\nvoid main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader: 'uniform vec3 uTop; uniform vec3 uBottom; varying vec3 vW;\nvoid main(){ float h = clamp((vW.y + 20.0) / 110.0, 0.0, 1.0); gl_FragColor = vec4(mix(uBottom, uTop, pow(h, 0.85)), 1.0); }'
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), this.skyMat);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    this.cloudMat = ToonKit.makeMaterial(0xffffff, { unique: true });
    this.clouds = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const cg = new THREE.Group();
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2 - p * 0.4, 1), this.cloudMat);
        puff.position.set((p - 1) * 1.8, (p % 2) * 0.4, 0); cg.add(puff);
      }
      const a = (i / 16) * Math.PI * 2, rad = 45 + (i % 4) * 16;
      cg.position.set(Math.cos(a) * rad, 14 + (i % 5) * 4, Math.sin(a) * rad - 25);
      this.clouds.add(cg);
    }
    this.scene.add(this.clouds);

    const wg = new THREE.PlaneGeometry(260, 260, 32, 32); wg.rotateX(-Math.PI / 2);
    this.waterMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uA: { value: new THREE.Color(0x38bdf8) }, uB: { value: new THREE.Color(0xbae6fd) } },
      vertexShader: 'uniform float uTime; varying float vWave;\nvoid main(){ vec3 p = position; float w = sin(p.x*0.14+uTime*1.8)*0.45 + cos(p.z*0.14+uTime*1.4)*0.45; p.y += w; vWave = w; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }',
      fragmentShader: 'uniform vec3 uA; uniform vec3 uB; varying float vWave;\nvoid main(){ float t = smoothstep(-0.6, 0.7, vWave); gl_FragColor = vec4(mix(uA, uB, t), 1.0); }'
    });
    this.water = new THREE.Mesh(wg, this.waterMat);
    this.water.position.y = -11;
    this.scene.add(this.water);
  }

  unload() {
    disposeTree(this.group);
    (this._owned || []).forEach((o) => o.dispose());
    this._owned = [];
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    const m = this.meshes;
    m.plat.clear(); m.seeds = []; m.coins = []; m.cps = []; m.blocks = []; m.switches = []; m.crystals = []; m.updrafts = []; m.portal = null;
    this.lantern = null; this.state = null;
  }

  /** Bangun mesh untuk LevelState. */
  load(state, quality) {
    this.unload();
    this.state = state;
    const def = state.def, pal = def.palette;
    this.skyMat.uniforms.uTop.value.setHex(pal.skyTop);
    this.skyMat.uniforms.uBottom.value.setHex(pal.skyBottom);
    this.waterMat.uniforms.uA.value.setHex(pal.skyTop);
    this.waterMat.uniforms.uB.value.setHex(pal.skyBottom);
    this.cloudMat.color.setHex(pal.cloud);
    const fogMul = quality.fogFar || 1;
    this.scene.fog = new THREE.Fog(pal.fog, def.light.fogNear, def.light.fogFar * fogMul);

    const topMat = ToonKit.makeMaterial(pal.groundTop);
    const sideMat = ToonKit.makeMaterial(pal.groundSide);
    const accentMat = ToonKit.makeMaterial(pal.accent);
    const bounceMat = ToonKit.makeMaterial(0xfffbeb, { rimColor: 0x7dd3fc, rimStrength: 0.7 });
    const M = this.meshes;

    for (const p of state.platforms.list) {
      if (p.type === 'cylinder') {
        const isl = def.islands.find((i) => i.id === p.id);
        const g = new THREE.Group(); g.position.set(p.x, p.y, p.z);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r * 0.96, 0.45, 22), p.bouncy ? bounceMat : topMat);
        top.position.y = -0.225; top.receiveShadow = true; ToonKit.addOutline(top, 0.045); g.add(top);
        if (!p.bouncy) {
          const base = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.92, p.r * 0.45, isl.h, 14), sideMat);
          base.position.y = -0.45 - isl.h / 2; ToonKit.addOutline(base, 0.05); g.add(base);
        }
        this.group.add(g);
        M.plat.set(p.id, { obj: g, p });
      } else {
        const bd = def.boxes.find((b) => b.id === p.id);
        const mat = p.ghost ? ToonKit.makeMaterial(0x5ce1e6, { transparent: true, opacity: 0.24, emissive: 0x38bdf8, emissiveIntensity: 0.4, unique: true }) : bd.accent ? accentMat : topMat;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), mat);
        mesh.position.set(p.x, p.y - p.h / 2, p.z); mesh.receiveShadow = !p.ghost; ToonKit.addOutline(mesh, 0.04);
        this.group.add(mesh);
        M.plat.set(p.id, { obj: mesh, p, ghostMat: p.ghost ? mat : null });
      }
    }

    // Arus angin: cincin naik
    for (const u of state.updrafts) {
      const g = new THREE.Group(); g.position.set(u.x, u.y, u.z);
      const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      rm.userData.unique = true;
      const rings = [];
      for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(u.r * 0.45, u.r * 0.62, 20), rm); r.rotation.x = -Math.PI / 2; g.add(r); rings.push(r); }
      this.group.add(g); M.updrafts.push({ u, rings });
    }

    // Benih Cahaya
    const seedMat = ToonKit.makeMaterial(0xffd147, { emissive: 0xf59e0b, emissiveIntensity: 0.55, rimColor: 0xffffff });
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb }); haloMat.userData.unique = true; this._owned.push(haloMat);
    for (const s of state.seeds) {
      const g = new THREE.Group(); g.position.set(s.x, s.y, s.z);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), seedMat); ToonKit.addOutline(core, 0.04);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.06, 8, 24), haloMat);
      g.add(core, halo); g.visible = !s.collected; this.group.add(g);
      M.seeds.push({ s, g, halo });
    }
    const coinMat = ToonKit.makeMaterial(0x5ce1e6, { emissive: 0x0284c7, emissiveIntensity: 0.35 });
    const coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 14); this._owned.push(coinGeo);
    for (const c of state.coins) {
      const m = new THREE.Mesh(coinGeo, coinMat); m.rotation.x = Math.PI / 2; m.position.set(c.x, c.y, c.z);
      ToonKit.addOutline(m, 0.03); this.group.add(m); M.coins.push({ c, m });
    }
    for (const cp of state.checkpoints) {
      const g = new THREE.Group(); g.position.set(cp.x, cp.y, cp.z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.8, 10), sideMat); post.position.y = 0.9; ToonKit.addOutline(post, 0.03);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), ToonKit.makeMaterial(0x94a3b8, { unique: true, emissive: 0x000000 })); bulb.position.y = 1.95; ToonKit.addOutline(bulb, 0.03);
      g.add(post, bulb); this.group.add(g); M.cps.push({ cp, bulb });
    }
    if (state.portal) {
      const p = state.portal, g = new THREE.Group(); g.position.set(p.x, p.y, p.z);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.28, 12, 28, Math.PI), ToonKit.makeMaterial(0xffd147)); arch.position.y = 1.6; ToonKit.addOutline(arch, 0.045);
      const swirl = new THREE.Mesh(new THREE.CircleGeometry(1.55, 24), new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
      swirl.material.userData.unique = true; swirl.position.y = 1.6;
      g.add(arch, swirl); this.group.add(g); M.portal = { p, g, swirl, was: false };
    }

    // Puzzle
    for (const s of state.switches) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.25, 16), ToonKit.makeMaterial(0xf472b6, { emissive: 0xf472b6, emissiveIntensity: 0.3, unique: true }));
      m.position.set(s.x, s.y + 0.12, s.z); ToonKit.addOutline(m, 0.03); this.group.add(m); M.switches.push({ s, m });
    }
    for (const b of state.blocks) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.size, b.size, b.size), ToonKit.makeMaterial(0x5ce1e6, { rimColor: 0xffffff }));
      ToonKit.addOutline(m, 0.04); this.group.add(m); M.blocks.push({ b, m });
    }
    for (const c of state.crystals) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), ToonKit.makeMaterial(0x64748b, { unique: true, emissive: 0x000000, rimColor: 0xffffff }));
      m.scale.set(0.8, 1.9, 0.8); m.position.set(c.x, c.y + 1.5, c.z); ToonKit.addOutline(m, 0.04); this.group.add(m); M.crystals.push({ c, m });
    }

    if (def.lantern) {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 2.4, 16), ToonKit.makeMaterial(0xffd147));
      ped.position.set(def.lantern.x, 1.2, def.lantern.z); ToonKit.addOutline(ped, 0.05);
      this.lantern = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 1), ToonKit.makeMaterial(0x94a3b8, { emissive: 0xffd147, emissiveIntensity: 0.25, unique: true }));
      this.lantern.position.set(def.lantern.x, def.lantern.y, def.lantern.z); ToonKit.addOutline(this.lantern, 0.05);
      this.group.add(ped, this.lantern);
    }

    buildDecor(def, this.group, quality.decor, this.scene);
  }

  igniteLantern() {
    if (!this.lantern) return;
    this.lantern.material.color.setHex(0xffd147);
    this.lantern.material.emissive.setHex(0xffb703);
    this.lantern.material.emissiveIntensity = 1.4;
    this.lanternLit = true;
  }

  constrainCamera(pivot, desired, out) {
    if (this.state) return this.state.platforms.constrainCamera(pivot, desired, out);
    out.x = desired.x; out.y = desired.y; out.z = desired.z; return out;
  }

  /** Sinkronkan visual dengan state logika (dipanggil tiap frame render). */
  update(time, particles, sound) {
    this.clouds.rotation.y = time * 0.012;
    this.waterMat.uniforms.uTime.value = time;
    const st = this.state;
    if (!st) return;
    const M = this.meshes;

    for (const { obj, p, ghostMat } of M.plat.values()) {
      if (p.move) obj.position.set(p.x, p.type === 'box' ? p.y - p.h / 2 : p.y, p.z);
      if (ghostMat) {
        if (p.permanent) { ghostMat.opacity = 0.92; ghostMat.color.setHex(0x52e3a8); }
        else if (p.solidTimer > 0) { ghostMat.opacity = p.solidTimer < 1.5 && Math.floor(time * 10) % 2 ? 0.45 : 0.92; ghostMat.color.setHex(0x52e3a8); }
        else if (p.locked) { ghostMat.opacity = 0.14; ghostMat.color.setHex(0xa78bfa); }
        else { ghostMat.opacity = 0.24; ghostMat.color.setHex(0x5ce1e6); }
      }
    }
    for (const { u, rings } of M.updrafts) rings.forEach((r, i) => { r.position.y = (time * 3.8 + i * (u.height / 4)) % u.height; r.rotation.z = time * 2 + i; });
    for (const o of M.seeds) {
      o.g.visible = !o.s.collected;
      if (o.g.visible) { o.g.rotation.y = time * 2.2; o.halo.rotation.x = time * 3; o.g.position.y = o.s.y + Math.sin(time * 3.2) * 0.22; }
    }
    for (const o of M.coins) { o.m.visible = !o.c.collected; if (o.m.visible) { o.m.rotation.y = time * 3.2 + o.c.x; o.m.position.y = o.c.y + Math.sin(time * 4 + o.c.z) * 0.16; } }
    for (const o of M.cps) if (o.cp.activated && o.bulb.material.emissiveIntensity < 0.8) { o.bulb.material.color.setHex(0xffd147); o.bulb.material.emissive.setHex(0xf59e0b); o.bulb.material.emissiveIntensity = 0.85; }
    if (M.portal) {
      M.portal.swirl.rotation.z = time * 2.5;
      if (M.portal.p.active && !M.portal.was) { M.portal.was = true; M.portal.swirl.material.color.setHex(0x52e3a8); M.portal.swirl.material.opacity = 0.88; }
    }
    for (const { b, m } of M.blocks) m.position.set(b.x, b.y, b.z);
    for (const { s, m } of M.switches) if (s.active) m.material.color.setHex(0x52e3a8);
    for (const { c, m } of M.crystals) {
      m.rotation.y = time * 0.8;
      if (c.lit) { m.material.color.setHex(0x5eead4); m.material.emissive.setHex(0x2dd4bf); m.material.emissiveIntensity = 0.9 + Math.sin(time * 4) * 0.2; }
    }
    if (this.lantern && !this.lanternLit) this.lantern.rotation.y = time * 0.5;
    else if (this.lantern) { this.lantern.rotation.y = time; }
  }

  dispose() {
    this.unload();
    this.scene.remove(this.group, this.sky, this.clouds, this.water);
    disposeTree(this.clouds);
    this.sky.geometry.dispose(); this.skyMat.dispose(); this.water.geometry.dispose(); this.waterMat.dispose(); this.cloudMat.dispose();
  }
}
