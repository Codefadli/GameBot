import * as THREE from 'three';
import { ToonKit, disposeTree } from '../render/ToonKit.js';

/**
 * Visual Baron Jelaga (awan jelaga bertopi tinggi) + telegraf serangan, gelombang kejut,
 * bom jelaga, zona hujan jelaga, garis serbuan, bintang pusing, animasi transisi fase & kekalahan.
 */
export class BossView {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.fx = new THREE.Group();
    scene.add(this.group, this.fx);

    this.cloudMat = ToonKit.makeMaterial(0x2e1065, { rimColor: 0xc084fc, rimStrength: 0.85, unique: true });
    const hatMat = ToonKit.makeMaterial(0x1e1b4b);
    const gold = ToonKit.makeMaterial(0xffd147);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.body = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 1), this.cloudMat);
    ToonKit.addOutline(this.body, 0.07);
    const hat = new THREE.Group(); hat.position.set(0.35, 2.0, 0); hat.rotation.z = -0.22;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.16, 18), hatMat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 1.55, 18), hatMat); crown.position.y = 0.8;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.25, 18), gold); ribbon.position.y = 0.2;
    ToonKit.addOutline(crown, 0.05); hat.add(brim, crown, ribbon);
    this.eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), this.eyeMat); this.eyeL.position.set(-0.68, 0.45, 1.85);
    this.eyeR = new THREE.Mesh(this.eyeL.geometry, this.eyeMat); this.eyeR.position.set(0.68, 0.45, 1.85);
    const monocle = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 20), gold); monocle.position.set(0.68, 0.45, 1.98);
    this.group.add(this.body, hat, this.eyeL, this.eyeR, monocle);

    // Bintang pusing saat terbuka
    this.stars = new THREE.Group();
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), gold); this.stars.add(s); }
    this.stars.visible = false; this.group.add(this.stars);

    // Aset efek bersama
    this.geoRing = new THREE.RingGeometry(1.2, 1.85, 40); this.geoRing.rotateX(-Math.PI / 2);
    this.geoDisc = new THREE.CircleGeometry(1, 32); this.geoDisc.rotateX(-Math.PI / 2);
    this.geoBox = new THREE.BoxGeometry(1, 0.05, 1);
    this.geoBomb = new THREE.SphereGeometry(0.55, 14, 12);
    this.matWarn = new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
    this.matLive = new THREE.MeshBasicMaterial({ color: 0xff758f, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    this.bombMat = ToonKit.makeMaterial(0xffd147, { emissive: 0xf59e0b, emissiveIntensity: 0.65 });
    this.bombReflMat = ToonKit.makeMaterial(0x52e3a8, { emissive: 0x10b981, emissiveIntensity: 0.7 });

    this.map = { shock: new Map(), bomb: new Map(), zone: new Map() };
    this.tele = { ring: new THREE.Mesh(this.geoRing, this.matWarn), disc: new THREE.Mesh(this.geoDisc, this.matWarn), line: new THREE.Mesh(this.geoBox, this.matWarn) };
    Object.values(this.tele).forEach((m) => { m.visible = false; this.fx.add(m); });
    this.scale = 1; this.trailT = 0; this.defeatT = 0; this.phaseSeen = 1;
    this.group.visible = false;
  }

  show(v) { this.group.visible = v; if (!v) this.clearFx(); }

  clearFx() {
    for (const k of Object.keys(this.map)) { this.map[k].forEach((m) => { this.fx.remove(m); if (m.userData.ownMat) m.material.dispose(); }); this.map[k].clear(); }
    Object.values(this.tele).forEach((m) => { m.visible = false; });
  }

  reset() { this.clearFx(); this.scale = 1; this.defeatT = 0; this.group.scale.setScalar(1); this.group.visible = true; this.cloudMat.color.setHex(0x2e1065); this.stars.visible = false; }

  _sync(kind, list, make, upd) {
    const m = this.map[kind];
    const alive = new Set();
    for (const it of list) {
      alive.add(it.id);
      let mesh = m.get(it.id);
      if (!mesh) { mesh = make(it); m.set(it.id, mesh); this.fx.add(mesh); }
      upd(mesh, it);
    }
    for (const [id, mesh] of m) if (!alive.has(id)) { this.fx.remove(mesh); if (mesh.userData.ownMat) mesh.material.dispose(); m.delete(id); }
  }

  update(dt, boss, player, time, particles) {
    const b = boss;
    if (!this.group.visible) return;
    const t = time;
    // Warna per fase + transisi
    if (b.phase !== this.phaseSeen) { this.phaseSeen = b.phase; this.cloudMat.color.setHex(b.phase === 2 ? 0x581c87 : 0x9d174d); }
    this.group.position.set(b.x, b.y, b.z);
    this.group.lookAt(player.x, b.y, player.z);

    // Skala: mengecil seiring HP; berdenyut saat telegraf bom/hit/transisi
    let target = 0.65 + (b.hp / b.maxHp) * 0.55;
    if (b.state === 'transition') target *= 1 + Math.sin(t * 30) * 0.08;
    if (b.hurtFlash > 0) target *= 1 + Math.sin(b.hurtFlash * 40) * 0.12;
    if (b.state === 'telegraph' && b.pending && b.pending.kind === 'bomb') target *= 1 + (1 - b.pending.t / b.pending.total) * 0.18;
    if (b.state === 'defeated') { this.defeatT += dt; target = Math.max(0.28, 0.65 - this.defeatT * 0.15); this.group.position.y += this.defeatT * 0.35; }
    this.scale += (target - this.scale) * Math.min(1, 8 * dt);
    this.group.scale.setScalar(this.scale);
    this.eyeMat.color.setHex(b.state === 'telegraph' || b.state === 'charging' ? 0xff758f : b.state === 'defeated' ? 0xfef9c3 : 0xfef08a);

    this.stars.visible = b.state === 'exposed';
    if (this.stars.visible) this.stars.children.forEach((s, i) => { const a = t * 4 + (i * Math.PI * 2) / 3; s.position.set(Math.cos(a) * 1.4, 3.9, Math.sin(a) * 1.4); s.rotation.y = t * 3; });

    // Jejak jelaga
    this.trailT -= dt;
    if (this.trailT <= 0 && particles && b.state !== 'defeated') { this.trailT = 0.09; particles.spawn(b.x + (Math.random() - 0.5) * 3, b.y - 1, b.z + (Math.random() - 0.5) * 3, 0, -0.4, 0, 0x4c1d95, 0.8, 1.2, -1, 2); }

    // Telegraf
    const pd = b.pending;
    const T = this.tele;
    T.ring.visible = T.disc.visible = T.line.visible = false;
    if (b.state === 'telegraph' && pd) {
      const f = 1 - pd.t / pd.total, pulse = 1 + Math.sin(t * 22) * 0.08;
      if (pd.kind === 'shock') { T.ring.visible = true; T.ring.position.set(b.x, 0.12, b.z); T.ring.scale.set((1.5 + f * 2.5) * pulse, 1, (1.5 + f * 2.5) * pulse); }
      else if (pd.kind === 'rain') { T.disc.visible = true; T.disc.position.set(pd.tx, 0.1, pd.tz); T.disc.scale.set(3 * pulse, 1, 3 * pulse); }
      else if (pd.kind === 'charge') {
        const dx = pd.tx - b.x, dz = pd.tz - b.z, d = Math.max(0.01, Math.hypot(dx, dz)), len = Math.min(26, d + 8);
        T.line.visible = true; T.line.scale.set(3.2, 1, len);
        T.line.position.set(b.x + (dx / d) * len / 2, 0.1, b.z + (dz / d) * len / 2); T.line.rotation.y = Math.atan2(dx, dz);
      }
    }

    this._sync('shock', b.shocks,
      () => { const m = new THREE.Mesh(this.geoRing, this.matLive.clone()); m.userData.ownMat = true; return m; },
      (m, s) => { m.position.set(s.x, 0.18, s.z); const k = s.radius / 1.5; m.scale.set(k, 1, k); m.material.opacity = Math.max(0, 0.9 - s.radius / s.maxR); });
    this._sync('zone', b.zones,
      () => new THREE.Mesh(this.geoDisc, this.matWarn),
      (m, z) => { m.position.set(z.x, 0.12, z.z); const live = z.age > z.warm; m.material = live ? this.matLive : this.matWarn; const k = z.r * (live ? 1 : 0.4 + 0.6 * (z.age / z.warm)); m.scale.set(k, 1, k); });
    this._sync('bomb', b.bombs,
      () => { const m = new THREE.Mesh(this.geoBomb, this.bombMat); return m; },
      (m, o) => { m.position.set(o.x, o.y, o.z); m.material = o.reflected ? this.bombReflMat : this.bombMat; m.rotation.y = t * 4; });
  }

  dispose() {
    this.clearFx();
    this.scene.remove(this.group, this.fx);
    disposeTree(this.group);
    [this.geoRing, this.geoDisc, this.geoBox, this.geoBomb].forEach((g) => g.dispose());
    [this.matWarn, this.matLive, this.eyeMat].forEach((m) => m.dispose());
    this.cloudMat.dispose();
  }
}
