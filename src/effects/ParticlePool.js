import * as THREE from 'three';

/** Partikel ter-pool dengan satu InstancedMesh (tanpa alokasi di loop). */
export class ParticlePool {
  constructor(scene, count = 240) {
    this.count = count;
    this.cap = count;
    this.items = [];
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();
    this.geo = new THREE.IcosahedronGeometry(0.14, 0);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Bug asli: bounding sphere dihitung saat semua instans di y=-999 sehingga partikel ter-culling.
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    for (let i = 0; i < count; i++) {
      this.items.push({ active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, scale: 1, gravity: 9.8, spin: 0 });
      this._hide(i);
      this.mesh.setColorAt(i, this.color.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  setCap(n) { this.cap = Math.max(10, Math.min(this.count, n | 0)); }

  _hide(i) {
    this.dummy.position.set(0, -999, 0);
    this.dummy.scale.setScalar(0.001);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(i, this.dummy.matrix);
  }

  spawn(x, y, z, vx, vy, vz, hex, life = 0.6, scale = 1, gravity = 8, spin = 4) {
    for (let i = 0; i < this.cap; i++) {
      const p = this.items[i];
      if (p.active) continue;
      p.active = true;
      p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
      p.life = life; p.maxLife = life; p.scale = scale; p.gravity = gravity; p.spin = spin;
      this.mesh.setColorAt(i, this.color.setHex(hex));
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
      return;
    }
  }

  burst(x, y, z, hex, amount = 10, speed = 4) {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = 0.35 + Math.random() * 0.85;
      const s = speed * (0.4 + Math.random() * 0.7);
      this.spawn(x, y, z, Math.cos(a) * s, up * s, Math.sin(a) * s, hex, 0.45 + Math.random() * 0.35, 0.7 + Math.random() * 0.7, 11);
    }
  }

  /** Cipratan embun kecil saat melayang / jejak sihir. */
  trail(x, y, z, hex, scale = 0.6) {
    this.spawn(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6, hex, 0.5, scale, 0.6, 2);
  }

  confetti(x, y, z) {
    const palette = [0xffd147, 0xff758f, 0x5ce1e6, 0x52e3a8, 0xa78bfa];
    for (let i = 0; i < 65; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 3 + Math.random() * 9;
      this.spawn(x + (Math.random() - 0.5) * 4, y + 2 + Math.random() * 3, z + (Math.random() - 0.5) * 4,
        Math.cos(a) * s, 6 + Math.random() * 8, Math.sin(a) * s, palette[i % palette.length], 1.6 + Math.random() * 1.1, 1.15, 5.5, 9);
    }
  }

  clear() {
    for (let i = 0; i < this.count; i++) { this.items[i].active = false; this._hide(i); }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.count; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; this._hide(i); continue; }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const ratio = Math.max(0.01, p.life / p.maxLife);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.life * p.spin, p.life * p.spin * 0.7, 0);
      this.dummy.scale.setScalar(p.scale * ratio);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(scene) {
    scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
    this.mesh.dispose();
  }
}
