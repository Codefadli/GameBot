const K = { speaker: 'Kipi', icon: '✨', bg: '#fde68a' };
const L = { speaker: 'Lumo', icon: '💧', bg: '#7dd3fc' };
const B = { speaker: 'Baron Jelaga', icon: '🎩', bg: '#c4b5fd' };
const d = (who, text) => ({ ...who, text });

/** Dialog per area: intro (sebelum bermain) dan outro (setelah selesai). */
export const STORY = [
  {
    intro: [
      d(K, 'Lumo! Lihat ke atas! Baron Jelaga membawa kabur sembilan Benih Cahaya dari Lentera Embun!'),
      d(B, 'Hatsyi! M-maaf ya… Di puncak awan gelap sekali. Aku takut gelap, jadi kubawa dulu cahayanya!'),
      d(L, 'Tenang, Kipi. Dengan topi jamurku kita bisa melayang dan mengambilnya kembali dengan baik-baik!')
    ],
    outro: [
      d(K, 'Hebat! Tiga Benih Cahaya dari Lembah Embun Pagi sudah kembali!'),
      d(L, 'Topi jamurku berkilau ungu! Ayo masuk ke Rimba Kabut Kristal!')
    ]
  },
  {
    intro: [
      d(K, 'Kabutnya tebal sekali! Jembatan kristalnya tembus pandang!'),
      d(L, 'Coba kutekan topiku (tombol E). Gelombang Kristal pasti bisa membangunkan kristal dan mendorong batu rune!')
    ],
    outro: [
      d(K, 'Teka-teki rune terpecahkan! Enam Benih Cahaya sudah bersinar hangat!'),
      d(L, 'Tinggal Puncak Awan Senja. Ayo melompat lebih tinggi!')
    ]
  },
  {
    intro: [
      d(L, 'Wah, langit senjanya hangat! Awan di sini membal seperti trampolin!'),
      d(K, 'Topimu berevolusi lagi! Tekan X atau C di udara untuk meluncur cepat — Air Dash!')
    ],
    outro: [
      d(K, 'Sembilan Benih Cahaya di tangan! Pintu ke Menara Lentera Langit terbuka!'),
      d(L, 'Ayo temui Baron Jelaga di puncak menara.')
    ]
  },
  {
    intro: [
      d(B, 'Aku… tidak pernah diundang ke festival cahaya. Semua orang punya lentera, hanya aku yang sendirian di kegelapan.'),
      d(B, 'Kutelan Benih Cahaya karena takut gelap — sekarang badanku membesar tak terkendali! Tolong aku, Lumo!'),
      d(K, 'Itu sebabnya! Pantulkan Bom Jelaga dengan Gelombang Kristal (E) agar cahayanya keluar dari tubuhnya!'),
      d(L, 'Bertahanlah, Baron. Kami datang untuk membantumu, bukan melawanmu!')
    ],
    outro: [
      d(B, 'Huff… tubuhku kembali ringan. Maafkan aku, Lumo. Aku hanya ingin punya teman untuk melihat cahaya…'),
      d(L, 'Lentera Embun bersinar untuk semua penghuni langit, termasuk kamu. Ayo kita nyalakan bersama!'),
      d(K, 'Hore! Festival Cahaya dimulai — dan kali ini, Baron Jelaga yang jadi tamu kehormatan!')
    ]
  }
];

export const BOSS_LINES = {
  phase2: 'Aduh! Aku makin panik… awas hujan jelaga!',
  phase3: 'Kumohon… jangan biarkan gelap menelanku lagi! (Baron mulai menyerbu — setelah itu ia terbuka!)'
};
