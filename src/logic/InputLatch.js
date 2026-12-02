/**
 * Latch tombol: sebuah "tekan" bertahan sampai dikonsumsi oleh fixed-step.
 * Memperbaiki bug asli: pada layar 144 Hz ada frame tanpa fixed-step sehingga tekanan lompat hilang,
 * dan pada frame lambat satu tekanan dieksekusi berkali-kali.
 */
export class InputLatch {
  constructor() { this.held = new Set(); this.edges = new Set(); }
  press(name) { if (!this.held.has(name)) this.edges.add(name); this.held.add(name); }
  release(name) { this.held.delete(name); }
  isHeld(name) { return this.held.has(name); }
  wasPressed(name) { return this.edges.has(name); }
  endStep() { this.edges.clear(); }
  releaseAll() { this.held.clear(); this.edges.clear(); }
}
