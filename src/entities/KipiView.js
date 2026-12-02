import * as THREE from 'three';
import { ToonKit } from '../render/ToonKit.js';

/**
 * Kipi — kunang-kunang kristal berhelm daun. Mengikuti Lumo di sisi kanan-atas relatif kamera
 * (tidak menutupi pandangan), menunjuk tujuan saat dimintai petunjuk, dan bereaksi pada peristiwa.
 */
export class KipiView {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), ToonKit.makeMaterial(0xffd147, { emissive: 0xffb703, emissiveIntensity: 0.65 }));
    ToonKit.addOutline(body, 0.022);
    this.bodyMat = body.material;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 6), ToonKit.makeMaterial(0x52e3a8, { rimColor: 0xffffff }));
    leaf.position.y = 0.2; leaf.rotation.z = 0.35; ToonKit.addOutline(leaf, 0.015);
    this.wingMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
    this.wL = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.12), this.wingMat);
    this.wR = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.12), this.wingMat);
    this.wL.position.set(-0.17, 0.06, 0); this.wR.position.set(0.17, 0.06, 0);
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xfff3a8, transparent: true, opacity: 0.25, depthWrite: false });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), this.glowMat);
    this.group.add(body, leaf, this.wL, this.wR, this.glow);
    scene.add(this.group);
    this.flash = 0; this.spin = 0; this.guide = null; this.guideT = 0; this.trailT = 0;
    this._tmp = new THREE.Vector3();
    this.position = this.group.position;
  }

  setVisible(v) { this.group.visible = v; }
  reset(pos) { this.group.position.set(pos.x + 1, pos.y + 1.8, pos.z); }

  react(kind) {
    this.flash = 0.6;
    if (kind === 'seed' || kind === 'portal') this.spin = 1;
    if (kind === 'danger') this.glowMat.color.setHex(0xff758f);
    else this.glowMat.color.setHex(0xfff3a8);
  }

  /** Terbang menuju `target` selama `sec` detik. */
  guideTo(target, sec = 4) { this.guide = target; this.guideT = sec; }

  update(dt, playerPos, camYaw, time, particles) {
    dt = Math.min(dt, 0.05);
    this.flash = Math.max(0, this.flash - dt);
    this.spin = Math.max(0, this.spin - dt * 1.4);
    let tx, ty, tz;
    if (this.guideT > 0 && this.guide) {
      this.guideT -= dt;
      const dx = this.guide.x - playerPos.x, dz = this.guide.z - playerPos.z, dy = this.guide.y - playerPos.y;
      const d = Math.max(0.01, Math.hypot(dx, dz));
      const reach = Math.min(d - 1.5, 5);
      tx = playerPos.x + (dx / d) * Math.max(1.5, reach); tz = playerPos.z + (dz / d) * Math.max(1.5, reach);
      ty = playerPos.y + 1.8 + Math.max(0, Math.min(3, dy * 0.4)) + Math.sin(time * 6) * 0.15;
      this.trailT -= dt;
      if (this.trailT <= 0 && particles) { this.trailT = 0.07; particles.trail(this.group.position.x, this.group.position.y, this.group.position.z, 0xfff3a8, 0.7); }
      if (this.guideT <= 0) this.guide = null;
    } else {
      // Sisi kanan kamera & sedikit di atas, agar tidak menghalangi garis pandang
      tx = playerPos.x + Math.cos(camYaw) * 1.3;
      tz = playerPos.z - Math.sin(camYaw) * 1.3;
      ty = playerPos.y + 1.9 + Math.sin(time * 4.2) * 0.14;
    }
    const k = 1 - Math.exp(-6 * dt);
    const g = this.group.position;
    g.x += (tx - g.x) * k; g.y += (ty - g.y) * k; g.z += (tz - g.z) * k;
    this.group.rotation.y = camYaw + this.spin * Math.PI * 2;
    const flap = Math.sin(time * 28) * 0.55;
    this.wL.rotation.z = flap; this.wR.rotation.z = -flap;
    const pulse = 1 + Math.sin(time * 5) * 0.12 + this.flash * 0.9;
    this.glow.scale.setScalar(pulse);
    this.glowMat.opacity = 0.22 + this.flash * 0.35;
    this.bodyMat.emissiveIntensity = 0.65 + this.flash * 1.2;
  }

  dispose() {
    this.scene.remove(this.group);
    const geos = new Set();
    this.group.traverse((o) => { if (o.geometry) geos.add(o.geometry); });
    geos.forEach((g) => g.dispose());
    this.wingMat.dispose(); this.glowMat.dispose();
  }
}
