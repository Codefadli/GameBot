import { stats, Vector2 } from './three-stub.js';
export class EffectComposer { constructor(r) { this.passes = []; } addPass(p) { this.passes.push(p); } setSize() {} render() { stats.composerRenders++; } dispose() {} }
export class RenderPass { constructor() { this.enabled = true; } }
export class UnrealBloomPass { constructor(res, s, r, t) { this.resolution = res || new Vector2(); this.strength = s; this.enabled = true; } }
export class ShaderPass { constructor(shader) { this.uniforms = shader.uniforms; this.enabled = true; } }
