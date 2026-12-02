# Audit Report — Lumo & Lentera Embun

Sumber yang diaudit: `Ahmad_fadli077-R5B-main.zip` → satu berkas `index.html` (3.699 baris, ±135 KB) dan `README.md` yang rusak (terenkode UTF-16, tidak terbaca sebagai teks). Audit dilakukan dengan membaca kode dan pencarian pola; **original tidak dijalankan di browser** pada lingkungan ini.

## Temuan
| # | Temuan | Dampak | Penanganan |
|---|---|---|---|
| 1 | Semua kode, gaya, dan markup dalam satu berkas | Sulit dipelihara/diuji | Dipecah ke modul ES (`src/`), logika murni dipisah dari render |
| 2 | Three.js dimuat via importmap CDN (jsdelivr) | Tidak jalan offline, risiko ketersediaan | Dependensi lokal via npm + Vite |
| 3 | Tidak ada proyek (package.json, build, tes) | Tidak ada jalur build/tes | Ditambahkan package.json, vite.config.js, skrip tes |
| 4 | Tidak ada penanganan `visibilitychange` / `webglcontextlost` | Game jalan di tab tersembunyi; crash saat konteks hilang | Auto-pause & pesan pemulihan |
| 5 | Pemakaian `dispose()` minim (1 kemunculan) | Potensi kebocoran GPU antar level | Disposal terpusat (`disposeTree`), diuji dengan penghitung |
| 6 | README rusak | Tidak ada dokumentasi | README baru |
| 7 | Jumlah area/benih/boss/save lama tidak sesuai spesifikasi final (4 area, 9 benih, boss 3 fase) | Fitur belum lengkap | Level berbasis data + boss state machine |

Catatan: poin 4–5 berdasar pencarian kata kunci pada kode asli; kedalaman masalah runtime-nya tidak diukur.

## Bug yang ditemukan & diperbaiki selama pengembangan
- Kecepatan horizontal tumbuh tanpa batas (akselerasi > peluruhan overspeed).
- Crash `BossLogic` saat `_hit()` mengosongkan `bombs` di tengah iterasi.
- Platform bergerak & carry tidak sinkron dalam satu tick → ditambah `LevelState.prepare()`.
- Kebocoran resource: material mata jamur dibuat per musuh tanpa dispose; `haloMat`/`coinGeo` tidak pernah dilepas pada level tanpa benih/koin (Area 4) — terdeteksi oleh tes integrasi, diperbaiki.
- Build musuh dipanggil dua kali saat memulai level (dibersihkan).
- Jembatan hantu bisa di-bypass Gelombang, balok dorong keluar pulau, waktu platform ikut berjalan saat pause — semuanya diperbaiki dan diuji.
