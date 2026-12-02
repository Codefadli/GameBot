import * as THREE from 'three';
import { ToonKit } from '../render/ToonKit.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const dummy = new THREE.Object3D();
const col = new THREE.Color();

/** Buat InstancedMesh dari daftar {x,y,z,sx,sy,sz,ry,rx,color}. */
function instanced(group, geo, mat, items, useColor = false) {
  if (!items.length) { geo.dispose(); return null; }
  const m = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rx || 0, it.ry || 0, 0);
    dummy.scale.set(it.sx ?? 1, it.sy ?? it.sx ?? 1, it.sz ?? it.sx ?? 1);
    dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    if (useColor) m.setColorAt(i, col.setHex(it.color));
  });
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  if (m.computeBoundingSphere) m.computeBoundingSphere();
  group.add(m);
  return m;
}

/** Titik acak di atas pulau (hindari pusat bila `ring`). */
function onIsland(r, isl, minR, maxR) {
  const a = r() * Math.PI * 2, d = isl.r * (minR + r() * (maxR - minR));
  return { x: isl.x + Math.cos(a) * d, z: isl.z + Math.sin(a) * d, a };
}

/**
 * Dekorasi per tema area (deterministik). Kepadatan mengikuti preset kualitas (density 0.35–1).
 * Semua dibuat sebagai InstancedMesh -> sedikit draw call; dibuang bersama levelGroup.
 */
export function buildDecor(def, group, density, scene) {
  const rnd = rng(def.id.length * 7919 + def.islands.length * 131);
  const pal = def.palette;
  const isls = def.islands.filter((i) => !i.bouncy && i.r >= 2.5);
  const big = isls.filter((i) => i.r >= 4.5);
  const n = (base) => Math.max(0, Math.round(base * density));
  const side = ToonKit.makeMaterial(pal.groundSide);
  const accent = ToonKit.makeMaterial(pal.accent);

  if (def.theme === 'meadow') {
    const trunks = [], crowns = [], rocks = [], flowers = [], caps = [], stems = [];
    big.forEach((isl, k) => {
      const p = onIsland(rnd, isl, 0.55, 0.78);
      trunks.push({ x: p.x, y: isl.y + 0.75, z: p.z, ry: p.a });
      crowns.push({ x: p.x, y: isl.y + 1.9, z: p.z, sx: 1.05 + (k % 3) * 0.15 });
      const q = onIsland(rnd, isl, 0.5, 0.7);
      rocks.push({ x: q.x, y: isl.y + 0.35, z: q.z, sx: 1.1, sy: 0.75, sz: 0.9, ry: q.a, rx: 0.2 });
    });
    isls.forEach((isl) => {
      for (let i = 0; i < n(isl.r * 2.2); i++) {
        const p = onIsland(rnd, isl, 0.15, 0.88);
        flowers.push({ x: p.x, y: isl.y + 0.1, z: p.z, sx: 0.8 + rnd() * 0.8, color: [0xfda4af, 0xfde047, 0xffffff, 0xc4b5fd][(rnd() * 4) | 0] });
      }
      for (let i = 0; i < n(isl.r * 0.35); i++) {
        const p = onIsland(rnd, isl, 0.3, 0.85);
        stems.push({ x: p.x, y: isl.y + 0.18, z: p.z, sx: 0.8 });
        caps.push({ x: p.x, y: isl.y + 0.36, z: p.z, sx: 1, color: [0xff758f, 0xfb923c][(rnd() * 2) | 0] });
      }
    });
    instanced(group, new THREE.CylinderGeometry(0.22, 0.32, 1.5, 8), side, trunks);
    instanced(group, new THREE.DodecahedronGeometry(1.05, 1), accent, crowns);
    instanced(group, new THREE.DodecahedronGeometry(0.65, 0), side, rocks);
    instanced(group, new THREE.SphereGeometry(0.13, 6, 5), ToonKit.makeMaterial(0xffffff), flowers, true);
    instanced(group, new THREE.CylinderGeometry(0.07, 0.09, 0.36, 6), ToonKit.makeMaterial(0xfef3c7), stems);
    instanced(group, new THREE.SphereGeometry(0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), ToonKit.makeMaterial(0xffffff), caps, true);
  } else if (def.theme === 'crystal') {
    const crystals = [], mush = [], mushStem = [], pillars = [];
    isls.forEach((isl) => {
      for (let i = 0; i < n(isl.r * 0.8); i++) {
        const p = onIsland(rnd, isl, 0.6, 0.95);
        crystals.push({ x: p.x, y: isl.y + 0.9, z: p.z, sx: 0.4 + rnd() * 0.5, sy: 1.4 + rnd() * 1.6, ry: rnd() * 3, rx: (rnd() - 0.5) * 0.4, color: [0xf472b6, 0x5eead4, 0xc084fc][(rnd() * 3) | 0] });
      }
      for (let i = 0; i < n(isl.r * 0.9); i++) {
        const p = onIsland(rnd, isl, 0.2, 0.9);
        const s = 0.8 + rnd() * 1.1;
        mushStem.push({ x: p.x, y: isl.y + 0.2 * s, z: p.z, sx: s });
        mush.push({ x: p.x, y: isl.y + 0.4 * s, z: p.z, sx: s, color: [0x5eead4, 0xf0abfc, 0xa5b4fc][(rnd() * 3) | 0] });
      }
    });
    big.forEach((isl) => { const p = onIsland(rnd, isl, 0.7, 0.85); pillars.push({ x: p.x, y: isl.y + 1.2, z: p.z, sy: 1 + rnd() * 0.6, ry: p.a }); });
    instanced(group, new THREE.OctahedronGeometry(0.6, 0), ToonKit.makeMaterial(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.35, rimColor: 0xffffff }), crystals, true);
    instanced(group, new THREE.CylinderGeometry(0.07, 0.1, 0.4, 6), ToonKit.makeMaterial(0xe2e8f0), mushStem);
    instanced(group, new THREE.SphereGeometry(0.26, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), ToonKit.makeMaterial(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.5 }), mush, true);
    instanced(group, new THREE.CylinderGeometry(0.45, 0.55, 2.4, 8), ToonKit.makeMaterial(0x64748b), pillars);
    // Bank kabut transparan (dekoratif) di dekat lautan awan
    const fogMat = new THREE.MeshBasicMaterial({ color: 0xc4b5fd, transparent: true, opacity: 0.16, depthWrite: false });
    fogMat.userData.unique = true;
    for (let i = 0; i < n(10); i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(6 + rnd() * 5, 10, 8), fogMat);
      f.position.set((rnd() - 0.5) * 50, -4 + rnd() * 5, -rnd() * 90); f.scale.y = 0.35; group.add(f);
    }
  } else if (def.theme === 'sunset') {
    const pillars = [], caps = [], floaters = [];
    big.forEach((isl) => {
      for (let i = 0; i < 2; i++) { const p = onIsland(rnd, isl, 0.7, 0.88); const h = 1.6 + rnd() * 1.4; pillars.push({ x: p.x, y: isl.y + h / 2, z: p.z, sy: h }); caps.push({ x: p.x, y: isl.y + h + 0.1, z: p.z, sx: 1 }); }
    });
    for (let i = 0; i < n(26); i++) floaters.push({ x: (rnd() - 0.5) * 90, y: 2 + rnd() * 26, z: -rnd() * 100 + 10, sx: 0.8 + rnd() * 2, sy: 0.6 + rnd() * 1.2, ry: rnd() * 3, rx: rnd() });
    instanced(group, new THREE.CylinderGeometry(0.4, 0.5, 1, 8), ToonKit.makeMaterial(0xfff1f2), pillars);
    instanced(group, new THREE.BoxGeometry(1.2, 0.25, 1.2), ToonKit.makeMaterial(0xfcd34d), caps);
    instanced(group, new THREE.DodecahedronGeometry(1, 0), ToonKit.makeMaterial(0xfda4af), floaters);
    const sun = new THREE.Mesh(new THREE.CircleGeometry(16, 32), new THREE.MeshBasicMaterial({ color: 0xfff1b8, fog: false }));
    sun.material.userData.unique = true;
    sun.position.set(-130, 26, -50); sun.lookAt(0, 20, 0); group.add(sun);
  } else if (def.theme === 'tower') {
    const pillars = [], orbs = [], puffs = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, x = Math.cos(a) * 16, z = Math.sin(a) * 16;
      pillars.push({ x, y: 3.2, z, sy: 1 }); orbs.push({ x, y: 7, z, sx: 1 });
    }
    for (let i = 0; i < n(18); i++) { const a = rnd() * Math.PI * 2, d = 40 + rnd() * 30; puffs.push({ x: Math.cos(a) * d, y: -4 + rnd() * 18, z: Math.sin(a) * d, sx: 5 + rnd() * 6, sy: 2 + rnd() * 2 }); }
    instanced(group, new THREE.CylinderGeometry(0.6, 0.8, 6.4, 10), ToonKit.makeMaterial(0xc7d2fe), pillars);
    instanced(group, new THREE.OctahedronGeometry(0.9, 1), ToonKit.makeMaterial(0xffd147, { emissive: 0xffd147, emissiveIntensity: 0.8 }), orbs);
    instanced(group, new THREE.DodecahedronGeometry(1, 1), ToonKit.makeMaterial(0x3b0764), puffs);
  }
  if (scene) scene.updateMatrixWorld();
}
