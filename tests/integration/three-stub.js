// STUB Three.js — hanya untuk uji integrasi logika/wiring di lingkungan tanpa WebGL/npm.
// BUKAN pengganti three asli: tidak merender apa pun. Objek mengikuti API publik yang dipakai game.
export class Vector2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } clone() { return new Vector2(this.x, this.y); } }
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { return this.set(s, s, s); }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
  lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
  length() { return Math.hypot(this.x, this.y, this.z); }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); }
  setFromMatrixPosition(m) { return this; }
}
export class Euler { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(e) { return this.set(e.x, e.y, e.z); } }
export class Color {
  constructor(c) { this.r = 1; this.g = 1; this.b = 1; if (c !== undefined) this.set(c); }
  set(c) { if (c && c.isColor) return this.copy(c); if (typeof c === 'number') this.setHex(c); return this; }
  setHex(h) { this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255; return this; }
  setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
  copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  clone() { return new Color().copy(this); }
  lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
  lerpColors(a, b, t) { this.r = a.r + (b.r - a.r) * t; this.g = a.g + (b.g - a.g) * t; this.b = a.b + (b.b - a.b) * t; return this; }
  multiplyScalar(s) { this.r *= s; this.g *= s; this.b *= s; return this; }
  setHSL(h, s, l) { this.r = this.g = this.b = l; return this; }
  getHex() { return (Math.round(this.r * 255) << 16) | (Math.round(this.g * 255) << 8) | Math.round(this.b * 255); }
}
Color.prototype.isColor = true;
export class Matrix4 { constructor() { this.elements = new Array(16).fill(0); } }

export const MathUtils = {
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  degToRad: (d) => d * Math.PI / 180,
  radToDeg: (r) => r * 180 / Math.PI,
  damp: (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt)),
  smoothstep: (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); },
  randFloat: (a, b) => a + Math.random() * (b - a),
  randFloatSpread: (r) => r * (0.5 - Math.random()),
  euclideanModulo: (n, m) => ((n % m) + m) % m
};

let _id = 1;
export const stats = (globalThis.__threeStats = { geometries: 0, materials: 0, textures: 0, disposedGeo: 0, disposedMat: 0, disposedTex: 0, renders: 0, composerRenders: 0, objects: 0 });

export class Object3D {
  constructor() {
    this.id = _id++; this.name = ''; this.children = []; this.parent = null;
    this.position = new Vector3(); this.rotation = new Euler(); this.scale = new Vector3(1, 1, 1);
    this.visible = true; this.userData = {}; this.matrixAutoUpdate = true; this.frustumCulled = true;
    this.castShadow = false; this.receiveShadow = false; this.renderOrder = 0; this.layers = { set() {}, enable() {} };
    stats.objects++;
  }
  add(...o) { for (const c of o) { if (c === this) throw new Error('add self'); if (c.parent) c.parent.remove(c); c.parent = this; this.children.push(c); } return this; }
  remove(...o) { for (const c of o) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } } return this; }
  clear() { this.children.length = 0; return this; }
  traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse(fn); }
  lookAt() { return this; }
  updateMatrix() {} updateMatrixWorld() {}
  getWorldPosition(t) { let x = 0, y = 0, z = 0, o = this; while (o) { x += o.position.x; y += o.position.y; z += o.position.z; o = o.parent; } return t.set(x, y, z); }
  getObjectByName(n) { let r = null; this.traverse((o) => { if (!r && o.name === n) r = o; }); return r; }
}
export class Group extends Object3D {}
export class Scene extends Object3D { constructor() { super(); this.fog = null; this.background = null; } }
export class Mesh extends Object3D { constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; this.isMesh = true; } }
export class InstancedMesh extends Mesh {
  constructor(g, m, count) { super(g, m); this.count = count; this.instanceMatrix = { needsUpdate: false, setUsage() {} }; this.instanceColor = null; this.isInstancedMesh = true; this._m = new Array(count); }
  setMatrixAt(i, m) { if (i < 0 || i >= this._m.length) throw new RangeError('instance index ' + i); this._m[i] = m; }
  setColorAt(i, c) { if (i < 0 || i >= this._m.length) throw new RangeError('instance index ' + i); this.instanceColor = this.instanceColor || { needsUpdate: false }; }
  dispose() {}
}
export class PerspectiveCamera extends Object3D {
  constructor(fov, aspect, near, far) { super(); this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; this.up = new Vector3(0, 1, 0); this.quaternion = { setFromEuler() {}, copy() {} }; }
  updateProjectionMatrix() {}
}
class Light extends Object3D { constructor(a, b, c) { super(); this.color = new Color(a); this.intensity = c ?? b; this.isLight = true; } }
export class HemisphereLight extends Light { constructor(sky, ground, i) { super(sky, i, i); this.groundColor = new Color(ground); this.intensity = i; } }
export class DirectionalLight extends Light {
  constructor(c, i) { super(c, i, i); this.target = new Object3D(); this.shadow = { camera: { left: 0, right: 0, top: 0, bottom: 0, near: 0, far: 0, updateProjectionMatrix() {} }, mapSize: new Vector2(512, 512), bias: 0, map: null }; }
}
export class Fog { constructor(c, n, f) { this.color = new Color(c); this.near = n; this.far = f; } }
export class Texture { constructor() { this.needsUpdate = false; stats.textures++; } dispose() { stats.disposedTex++; } }
export class DataTexture extends Texture { constructor(d, w, h, f) { super(); this.image = { data: d, width: w, height: h }; } }

export const live = (globalThis.__live = { geo: new Set(), mat: new Set() });
const site = () => (new Error().stack.split('\n').slice(3, 6).map((l) => l.trim().replace(/^at /, '')).join(' < '));
class Geometry { constructor(...a) { this.args = a; this.site = site(); live.geo.add(this); this.attributes = {}; stats.geometries++; this.disposed = false; } dispose() { if (!this.disposed) { this.disposed = true; stats.disposedGeo++; live.geo.delete(this); } } translate() { return this; } rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; } scale() { return this; } setAttribute() { } computeVertexNormals() { } }
export class SphereGeometry extends Geometry {} export class BoxGeometry extends Geometry {} export class CylinderGeometry extends Geometry {}
export class OctahedronGeometry extends Geometry {} export class DodecahedronGeometry extends Geometry {} export class IcosahedronGeometry extends Geometry {}
export class TorusGeometry extends Geometry {} export class RingGeometry extends Geometry {} export class PlaneGeometry extends Geometry {}
export class CircleGeometry extends Geometry {} export class ConeGeometry extends Geometry {}

class Material {
  constructor(p = {}) { Object.assign(this, p); this.color = new Color(p.color ?? 0xffffff); this.emissive = new Color(p.emissive ?? 0); this.uniforms = p.uniforms || {}; this.userData = {}; stats.materials++; this.disposed = false; this.site = site(); live.mat.add(this); }
  dispose() { if (!this.disposed) { this.disposed = true; stats.disposedMat++; live.mat.delete(this); } }
  clone() { return new this.constructor({ ...this }); }
  onBeforeCompile() {}
}
export class MeshBasicMaterial extends Material {} export class MeshToonMaterial extends Material {} export class ShaderMaterial extends Material {}

export class WebGLRenderer {
  constructor(o = {}) { this.domElement = o.canvas; this.shadowMap = { enabled: false, type: 0 }; this.info = { render: { calls: 0 } }; this._pr = 1; }
  setPixelRatio(v) { this._pr = v; } getPixelRatio() { return this._pr; }
  setSize(w, h) { this.w = w; this.h = h; }
  render() { stats.renders++; } dispose() { this.disposed = true; }
}

export const NearestFilter = 1003, RGBAFormat = 1023, DoubleSide = 2, BackSide = 1, FrontSide = 0, PCFSoftShadowMap = 2, ACESFilmicToneMapping = 4, DynamicDrawUsage = 35048;
export class Float32BufferAttribute { constructor(a, n) { this.array = a; this.itemSize = n; } }
export class BufferAttribute extends Float32BufferAttribute {}
