import * as THREE from 'three';
import { ToonKit, disposeTree } from '../render/ToonKit.js';

/** Visual musik biasa (soot & jamur lompat) — hanya membaca EnemySet. */
export class EnemyViews {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.views = new Map();
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.mushEyeMat = new THREE.MeshBasicMaterial({ color: 0x24192b });
  }

  clear() {
    this.views.clear();
    disposeTree(this.group);
    while (this.group.children.length) this.group.remove(this.group.children[0]);
  }

  build(enemySet) {
    this.clear();
    const sootMat = ToonKit.makeMaterial(0x312e81, { rimColor: 0xa78bfa, rimStrength: 0.6 });
    const capMat = ToonKit.makeMaterial(0xf472b6, { rimColor: 0xffffff });
    const stemMat = ToonKit.makeMaterial(0xfef3c7);
    for (const e of enemySet.list) {
      const g = new THREE.Group();
      if (e.type === 'soot') {
        const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 1), sootMat);
        body.position.y = 0.62; ToonKit.addOutline(body, 0.04);
        const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), this.eyeMat);
        const e2 = new THREE.Mesh(e1.geometry, this.eyeMat);
        e1.position.set(-0.2, 0.72, 0.52); e2.position.set(0.2, 0.72, 0.52);
        g.add(body, e1, e2);
      } else {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
        cap.position.y = 0.65; ToonKit.addOutline(cap, 0.04);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.65, 12), stemMat);
        stem.position.y = 0.32; ToonKit.addOutline(stem, 0.035);
        const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), this.mushEyeMat);
        const e2 = new THREE.Mesh(e1.geometry, this.mushEyeMat);
        e1.position.set(-0.14, 0.35, 0.34); e2.position.set(0.14, 0.35, 0.34);
        g.add(cap, stem, e1, e2);
      }
      this.group.add(g);
      this.views.set(e.id, g);
    }
  }

  update(enemySet, playerPos) {
    for (const e of enemySet.list) {
      const g = this.views.get(e.id);
      if (!g) continue;
      g.visible = e.alive;
      if (!e.alive) continue;
      g.position.set(e.x, e.y, e.z);
      if (e.type === 'hopper') g.scale.set(e.squash > 1 ? 0.88 : 1.22, e.squash, e.squash > 1 ? 0.88 : 1.22);
      g.lookAt(playerPos.x, e.y, playerPos.z);
    }
  }

  dispose() { this.clear(); this.scene.remove(this.group); this.eyeMat.dispose(); this.mushEyeMat.dispose(); }
}
