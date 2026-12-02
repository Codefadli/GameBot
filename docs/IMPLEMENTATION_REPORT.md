# Implementation Report

## Arsitektur
- **Logika murni (tanpa Three):** `PlayerPhysics` (fixed-step 60 Hz; coyote, jump buffer, variable jump, glide+stamina, air dash, Gelombang Kristal), `LevelState` (platform bergerak, koleksi, checkpoint, puzzle: jembatan hantu, balok dorong, saklar/kristal, gerbang, arus angin), `Enemies`, `BossLogic` (3 fase, telegraph, invuln, transisi, bom yang dapat dipantulkan, tereksposnya boss), `Save` (v2 + migrasi v1 + validasi), `Scoring`, `Quality` (skala adaptif), `Hints`, `InputLatch`.
- **Render:** gaya toon (MeshToonMaterial 4-tone, rim Fresnel, outline inverted-hull), InstancedMesh untuk dekor/partikel, bloom + grade + vinyet via EffectComposer, animasi prosedural Lumo/Kipi/musuh/boss.
- **Orkestrator `Game.js`:** state machine TITLE/DIALOGUE/PLAYING/PAUSED/GAMEOVER/CUTSCENE/VICTORY, akumulator fixed-step dengan interpolasi, event logika → audio/partikel/kamera/UI/simpan.

## Fase
1. Audit → `AUDIT_REPORT.md`. 2. Perbaikan inti (modul, fixed-step, input latch, simpan). 3. Gameplay: 4 area, 9 Benih Cahaya (3 per area utama), Lumo/Kipi/Baron, dialog, boss. 4. Visual & audio prosedural (Web Audio). 5. UI/UX: menu (Baru/Lanjut/Pilih Area/Pengaturan/Kontrol/Kredit), HUD, jeda (ulang checkpoint/area), game over, ending dengan statistik. 6. Optimasi: preset kualitas, skala adaptif, partikel pool, disposal. 7. Pengujian. 8. Finalisasi.

## Input
Keyboard, mouse, gamepad, sentuh (joystick + tombol). Sentuh terbukti menggerakkan pemain di tes integrasi (emulasi touch event).

## Keterbatasan yang diketahui
- Rendering belum pernah dijalankan dengan Three.js nyata/WebGL; kode memakai API Three 0.168 yang umum, tetapi tampilan visual (warna, outline, bloom, shader sky/air) **belum diverifikasi secara visual**.
- Musik/SFX prosedural belum didengarkan; hanya logika pemanggilan yang berjalan tanpa error.
- Keseimbangan kesulitan hanya dianalisis via simulasi keterjangkauan, bukan playtest manusia.
- Boss pada tes integrasi dikalahkan dengan memanggil `_hit()` (white-box), bukan dengan bermain.
- `vite build` belum dijalankan.
