/** Skala resolusi adaptif: turun bila FPS rendah bertahan, naik pelan bila stabil. */
export class AdaptiveScaler {
  constructor({ min = 0.6, max = 1, lowFps = 42, highFps = 57, window = 90 } = {}) {
    Object.assign(this, { min, max, lowFps, highFps, window });
    this.scale = max;
    this.frames = 0;
    this.time = 0;
    this.enabled = true;
  }

  /** @returns true bila skala berubah */
  tick(dt) {
    if (!this.enabled || dt <= 0) return false;
    this.frames++;
    this.time += dt;
    if (this.frames < this.window) return false;
    const fps = this.frames / this.time;
    this.frames = 0;
    this.time = 0;
    const prev = this.scale;
    if (fps < this.lowFps) this.scale = Math.max(this.min, this.scale - 0.1);
    else if (fps > this.highFps) this.scale = Math.min(this.max, this.scale + 0.05);
    return this.scale !== prev;
  }

  reset() { this.scale = this.max; this.frames = 0; this.time = 0; }
}
