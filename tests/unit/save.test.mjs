import test from 'node:test';
import assert from 'node:assert/strict';
import { SaveManager, sanitizeSave, defaultSave, memoryStorage } from '../../src/logic/Save.js';
import { SAVE_KEY, LEGACY_SAVE_KEY } from '../../src/config.js';

test('storage kosong -> default, Continue nonaktif', () => {
  const s = new SaveManager(memoryStorage());
  assert.equal(s.hasContinue(), false);
  assert.equal(s.progress.unlockedLevel, 0);
});

test('JSON rusak tidak membuat game gagal mulai', () => {
  const st = memoryStorage(); st.setItem(SAVE_KEY, '{rusak!!');
  const s = new SaveManager(st);
  assert.deepEqual(s.data, defaultSave());
});

test('nilai tidak valid disanitasi', () => {
  const d = sanitizeSave({ version: 2, progress: { unlockedLevel: 99, stars: 'x', seeds: [[true, 'ya'], null], bestScore: -5, started: 'true' }, settings: { quality: 'ultra', music: 7, sensitivity: NaN, touchMode: 'zzz' } });
  assert.equal(d.progress.unlockedLevel, 3);
  assert.deepEqual(d.progress.stars, [0, 0, 0, 0]);
  assert.deepEqual(d.progress.seeds[0], [true, false, false]);
  assert.equal(d.progress.bestScore, 0);
  assert.equal(d.progress.started, false);
  assert.equal(d.settings.quality, 'medium');
  assert.equal(d.settings.music, 1);
  assert.equal(d.settings.touchMode, 'auto');
  assert.ok(Number.isFinite(d.settings.sensitivity));
});

test('JSON bertipe salah (array/angka/null) -> default', () => {
  for (const v of [null, 5, 'x', [], true]) assert.deepEqual(sanitizeSave(v), defaultSave());
});

test('migrasi save v1', () => {
  const st = memoryStorage();
  st.setItem(LEGACY_SAVE_KEY, JSON.stringify({ unlockedLevel: 2, bestScore: 900, stars: [3, 2, 1, 0], quality: 'high', musicVol: 0.2, sfxVol: 0.3, touchMode: 'on' }));
  const s = new SaveManager(st);
  assert.equal(s.progress.unlockedLevel, 2);
  assert.equal(s.hasContinue(), true);
  assert.deepEqual(s.progress.seeds[0], [true, true, true]);
  assert.deepEqual(s.progress.seeds[2], [false, false, false]);
  assert.equal(s.settings.quality, 'high');
  assert.equal(s.settings.music, 0.2);
  assert.ok(st.getItem(SAVE_KEY), 'save v2 ditulis');
});

test('storage melempar error (mode privat) -> tetap berjalan di memori', () => {
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('quota'); }, removeItem() {} };
  const s = new SaveManager(bad);
  assert.equal(s.persistent, false);
  s.beginNewGame(); s.markSeed(0, 1);
  assert.equal(s.progress.seeds[0][1], true);
});

test('storage null -> aman', () => { assert.doesNotThrow(() => new SaveManager(null)); });

test('seed hanya bisa ditandai sekali & persisten antar sesi', () => {
  const st = memoryStorage();
  const a = new SaveManager(st); a.beginNewGame();
  assert.equal(a.markSeed(1, 2), true);
  assert.equal(a.markSeed(1, 2), false);
  assert.equal(a.markSeed(9, 0), false);
  const b = new SaveManager(st);
  assert.deepEqual(b.seedsOf(1), [false, false, true]);
  assert.equal(b.totalSeeds(), 1);
});

test('completeLevel membuka area berikut, mencatat skor & status tamat', () => {
  const s = new SaveManager(memoryStorage()); s.beginNewGame();
  s.completeLevel(0, { stars: 3, score: 500, time: 100, deaths: 0 });
  assert.equal(s.progress.unlockedLevel, 1);
  assert.equal(s.progress.completed, false);
  s.completeLevel(3, { stars: 1, score: 2000, time: 640, deaths: 1 });
  assert.equal(s.progress.completed, true);
  assert.equal(s.progress.bestScore, 2000);
  assert.equal(s.progress.bestTime, 640);
});

test('reset progress & reset settings', () => {
  const s = new SaveManager(memoryStorage()); s.beginNewGame(); s.markSeed(0, 0);
  s.updateSettings({ music: 0.1, quality: 'low' });
  s.resetProgress();
  assert.equal(s.hasContinue(), false);
  assert.equal(s.settings.music, 0.1);
  s.resetSettings();
  assert.equal(s.settings.quality, 'medium');
});
