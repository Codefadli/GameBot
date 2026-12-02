import * as THREE from 'three';

/**
 * Gaya kartun: MeshToonMaterial 4-tone + rim light Fresnel + outline inverted-hull.
 * Material standar di-cache dan dipakai ulang (tidak menumpuk antar level).
 * Material `unique: true` dibuat per pemakaian (mis. jembatan hantu yang berubah warna)
 * dan WAJIB di-dispose oleh pemiliknya (lihat disposeTree()).
 */
let gradientMap = null;
const cache = new Map();
const outlineCache = new Map();

function getGradient() {
  if (!gradientMap) {
    const data = new Uint8Array([95, 95, 110, 255, 155, 155, 170, 255, 215, 215, 222, 255, 255, 255, 255, 255]);
    gradientMap = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

function build(color, o) {
  const mat = new THREE.MeshToonMaterial({
    color,
    gradientMap: getGradient(),
    emissive: o.emissive || 0x000000,
    emissiveIntensity: o.emissiveIntensity || 0,
    transparent: !!o.transparent,
    opacity: o.opacity !== undefined ? o.opacity : 1
  });
  if (o.rimColor) {
    const rimCol = new THREE.Color(o.rimColor);
    const power = o.rimPower || 2.8;
    const strength = o.rimStrength || 0.55;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uRimColor = { value: rimCol };
      shader.uniforms.uRimPower = { value: power };
      shader.uniforms.uRimStrength = { value: strength };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uRimPower;\nuniform float uRimStrength;')
        .replace(
          '#include <dithering_fragment>',
          'float rimF = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), uRimPower);\n gl_FragColor.rgb += uRimColor * rimF * uRimStrength;\n #include <dithering_fragment>'
        );
    };
    mat.customProgramCacheKey = () => `rim${power}`;
  }
  return mat;
}

export const ToonKit = {
  makeMaterial(color, o = {}) {
    if (o.unique) {
      const m = build(color, o);
      m.userData.unique = true;
      return m;
    }
    const key = [color, o.emissive, o.emissiveIntensity, o.transparent, o.opacity, o.rimColor, o.rimPower, o.rimStrength].join('|');
    let m = cache.get(key);
    if (!m) { m = build(color, o); cache.set(key, m); }
    return m;
  },

  /** Outline inverted-hull; material outline dibagi per (ketebalan, warna). */
  addOutline(mesh, thickness = 0.045, color = 0x24192b) {
    const key = `${thickness}|${color}`;
    let mat = outlineCache.get(key);
    if (!mat) {
      mat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: { uThickness: { value: thickness }, uColor: { value: new THREE.Color(color) } },
        vertexShader: 'uniform float uThickness;\nvoid main(){ vec3 d = position + normalize(normal) * uThickness; gl_Position = projectionMatrix * modelViewMatrix * vec4(d, 1.0); }',
        fragmentShader: 'uniform vec3 uColor;\nvoid main(){ gl_FragColor = vec4(uColor, 1.0); }'
      });
      outlineCache.set(key, mat);
    }
    const o = new THREE.Mesh(mesh.geometry, mat);
    o.renderOrder = -1;
    o.userData.isOutline = true;
    mesh.add(o);
    return o;
  },

  disposeAll() {
    cache.forEach((m) => m.dispose());
    outlineCache.forEach((m) => m.dispose());
    cache.clear();
    outlineCache.clear();
    if (gradientMap) { gradientMap.dispose(); gradientMap = null; }
  }
};

/** Lepas semua resource GPU milik sebuah pohon objek (geometri + material unik). */
export function disposeTree(root) {
  const geos = new Set();
  root.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => { if (m.userData && m.userData.unique) m.dispose(); });
    if (o.isInstancedMesh && o.dispose) o.dispose();
  });
  geos.forEach((g) => g.dispose());
}
