export function calcStars({ coins, totalCoins, hp }) {
  const ratio = totalCoins > 0 ? coins / totalCoins : 1;
  let stars = 1;
  if (ratio >= 0.5) stars = 2;
  if (ratio >= 0.8 && hp >= 4) stars = 3;
  return stars;
}

export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function achievements({ seeds, totalSeeds, deaths, time }) {
  const list = [];
  if (seeds >= totalSeeds) list.push('🌟 Penjaga Sembilan Benih');
  if (deaths === 0) list.push('💖 Hati Tangguh (tanpa Game Over)');
  if (time <= 900) list.push('⚡ Kilat Embun (≤ 15 menit)');
  if (!list.length) list.push('🌱 Petualang Embun');
  return list;
}
