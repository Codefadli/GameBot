import { SaveManager } from './logic/Save.js';
import { Game } from './core/Game.js';

function fatal(message, detail) {
  const box = document.getElementById('fatal');
  if (!box) return;
  document.getElementById('fatal-msg').textContent = message;
  document.getElementById('fatal-detail').textContent = detail || '';
  box.classList.add('active');
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

function boot() {
  let storage = null;
  try { storage = window.localStorage; } catch { storage = null; }
  const save = new SaveManager(storage);

  if (!webglAvailable()) {
    fatal('Browser/perangkat ini tidak mendukung WebGL.', 'Coba Chrome, Edge, atau Firefox terbaru dan pastikan akselerasi hardware aktif.');
    return;
  }
  try {
    const game = new Game(document.getElementById('game-canvas'), save);
    if (new URLSearchParams(location.search).has('test')) window.__game = game; // kait untuk pengujian otomatis
  } catch (err) {
    console.error(err);
    fatal('Terjadi kesalahan saat memulai game.', String(err && err.message ? err.message : err));
  }
}

// Kesalahan tak tertangani: catat, jangan matikan game
window.addEventListener('unhandledrejection', (e) => console.warn('Promise ditolak:', e.reason));
window.addEventListener('error', (e) => console.warn('Error runtime:', e.message));

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot); else boot();
