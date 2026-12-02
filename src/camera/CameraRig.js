import * as THREE from 'three';

const lerp = THREE.MathUtils.lerp;

/**
 * Kamera orang ketiga: follow + smoothing + look-ahead + anti-tembus (ray-march) + screen shake
 * + FOV dinamis + transisi kamera sinematik (bos / ending) + mode orbit untuk menu.
 */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.yaw = 0;
    this.pitch = 0.34;
    this.distance = 10.5;
    this.sensitivity = 1;
    this.currentPos = new THREE.Vector3(0, 6, 12);
    this.lookTarget = new THREE.Vector3(0, 1.5, 0);
    this.shakeTrauma = 0;
    this.fovBase = 60;
    this.fovPunch = 0;
    this.cine = { weight: 0, target: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), orbit: null };
    this._pivot = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this._safe = { x: 0, y: 0, z: 0 };
    this._finalLook = new THREE.Vector3();
    this._cinePos = new THREE.Vector3();
  }

  reset(yaw = 0, pos = { x: 0, y: 0, z: 0 }) {
    this.yaw = yaw;
    this.pitch = 0.34;
    this.currentPos.set(pos.x + Math.sin(yaw) * this.distance, pos.y + 4.5, pos.z + Math.cos(yaw) * this.distance);
    this.lookTarget.set(pos.x, pos.y + 1.4, pos.z);
    this.cine.weight = 0; this.cine.target = 0; this.cine.orbit = null;
    this.shakeTrauma = 0;
  }

  addShake(a) { this.shakeTrauma = Math.min(1, this.shakeTrauma + a); }
  punchFov(a) { this.fovPunch = Math.max(this.fovPunch, a); }

  /** Sinematik: kamera menuju `pos` memandang `look`. orbit = {center,radius,height,speed} opsional. */
  setCinematic(pos, look, orbit = null) {
    this.cine.pos.set(pos.x, pos.y, pos.z);
    this.cine.look.set(look.x, look.y, look.z);
    this.cine.orbit = orbit;
    this.cine.target = 1;
  }
  endCinematic() { this.cine.target = 0; }

  update(dt, view, input, world, mode, time) {
    if (mode === 'title') {
      const a = time * 0.22;
      this.camera.position.set(Math.sin(a) * 15, 7.5, Math.cos(a) * 15);
      this.camera.lookAt(0, 1.8, 0);
      return;
    }
    this.yaw -= input.x * this.sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch + input.y * this.sensitivity, 0.12, 0.92);

    const pp = view.position; // posisi visual (terinterpolasi)
    const vel = view.velocity;
    this._pivot.set(pp.x + vel.x * 0.14, pp.y + 1.45, pp.z + vel.z * 0.14);
    const hd = Math.cos(this.pitch) * this.distance;
    const vd = Math.sin(this.pitch) * this.distance;
    this._desired.set(this._pivot.x + Math.sin(this.yaw) * hd, this._pivot.y + vd, this._pivot.z + Math.cos(this.yaw) * hd);

    world.constrainCamera(this._pivot, this._desired, this._safe);
    this.currentPos.lerp(this._desired.set(this._safe.x, this._safe.y, this._safe.z), 1 - Math.exp(-11 * dt));
    this.lookTarget.lerp(this._pivot, 1 - Math.exp(-15 * dt));

    // Blend sinematik
    const c = this.cine;
    c.weight += (c.target - c.weight) * (1 - Math.exp(-2.6 * dt));
    if (c.weight < 0.002 && c.target === 0) c.weight = 0;
    let px = this.currentPos.x, py = this.currentPos.y, pz = this.currentPos.z;
    this._finalLook.copy(this.lookTarget);
    if (c.weight > 0) {
      this._cinePos.copy(c.pos);
      if (c.orbit) {
        const a = time * c.orbit.speed;
        this._cinePos.set(c.orbit.center.x + Math.sin(a) * c.orbit.radius, c.orbit.height, c.orbit.center.z + Math.cos(a) * c.orbit.radius);
      }
      px = lerp(px, this._cinePos.x, c.weight);
      py = lerp(py, this._cinePos.y, c.weight);
      pz = lerp(pz, this._cinePos.z, c.weight);
      this._finalLook.lerp(c.look, c.weight);
    }

    // FOV dinamis
    const speed = Math.hypot(vel.x, vel.z);
    const target = (speed > 10 ? 67 : 60) + this.fovPunch * 10;
    this.fovPunch = Math.max(0, this.fovPunch - dt * 1.6);
    if (Math.abs(this.camera.fov - target) > 0.05) {
      this.camera.fov = lerp(this.camera.fov, target, Math.min(1, 7 * dt));
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(px, py, pz);
    if (this.shakeTrauma > 0.001) {
      const s = this.shakeTrauma * this.shakeTrauma * 0.45;
      this.camera.position.x += (Math.random() * 2 - 1) * s;
      this.camera.position.y += (Math.random() * 2 - 1) * s;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - 2.4 * dt);
    }
    this.camera.lookAt(this._finalLook);
  }
}
