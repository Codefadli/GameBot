# Test Report

Tanggal: 2026-12-02. Lingkungan: sandbox Linux tanpa jaringan/npm; Node 22; Chromium + Playwright bawaan sandbox.

## Hasil nyata
| Suite | Perintah | Hasil |
|---|---|---|
| Statis | `node tests/static-check.mjs` | 27 modul, 91 ID HTML: 0 galat, 9 peringatan (ekspor tak terpakai yang dipakai tes; dokumen belum ada saat dijalankan) |
| Unit/regresi/gameplay | `node --test "tests/unit/*.test.mjs"` | **43/43 lulus** |
| Integrasi | `node tests/integration/run.mjs` | **52/52 lulus** |

### Cakupan unit (Node)
Simpan (validasi, migrasi v1, data rusak), fisika (coyote, buffer, lompat variabel, glide, dash, terminal velocity, batas kecepatan), level (data valid, **keterjangkauan semua benih/portal lewat simulasi fisika nyata**, Area 3 butuh Air Dash), platform (carry, waktu pause-safe), boss (fase, invuln, bom/pantulan, defeat).

### Cakupan integrasi (Chromium headless, Three.js DIGANTIKAN STUB)
Boot tanpa error; semua layar menu; New Game→dialog→bermain; gerak/lompat; pause (waktu berhenti), resume, restart checkpoint/area; jatuh→damage+respawn; game over+retry; koleksi 9 benih & portal Area 1–3 dengan simpanan; boss 3 fase→kalah→ending dengan statistik; Continue setelah reload; pengaturan persisten; save rusak; layar sentuh 844×390 + joystick; tanpa WebGL → pesan galat; **stabilitas resource (geometri/material/tekstur) setelah 32 pergantian level**. Tes ini menemukan dan membantu memperbaiki kebocoran resource nyata.

## BELUM diverifikasi (tidak diklaim lulus)
- Render WebGL asli, shader (sky/air/rim), bloom, kualitas visual.
- `npm install` & `vite build` (tidak ada jaringan).
- FPS, memori, dan perf di perangkat nyata; efektivitas skala adaptif.
- Kompatibilitas Safari/Firefox/mobile nyata; haptik/gamepad fisik.
- Audio sebenarnya; playtest manusia & keseimbangan kesulitan.
- Pertumbuhan memori GPU sebenarnya (hanya penghitung dispose di stub).

Kesimpulan: logika dan alur permainan terverifikasi otomatis; **kesiapan produksi penuh belum terbukti** sampai langkah di atas dijalankan di mesin dengan jaringan dan GPU.
