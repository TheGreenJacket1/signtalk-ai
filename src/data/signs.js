export const SIGNS = [
  { id: 'halo', word: 'Halo', art: 'sapaan', how: 'Buka telapak penuh, lambaikan tangan ke kiri dan kanan.', cam: 1, f: [0, 0, 0, 0], t: 0, motion: 'wave' },
  { id: 'stop', word: 'Stop', art: 'menahan / berhenti', how: 'Buka telapak penuh menghadap kamera, tahan diam.', cam: 1, f: [0, 0, 0, 0], t: 0 },
  { id: 'ya', word: 'Ya', art: 'setuju', how: 'Kepalkan jari, acungkan jempol ke atas.', cam: 1, f: [1, 1, 1, 1], t: 0 },
  { id: 'tidak', word: 'Tidak', art: 'menolak', how: 'Kepalkan jari, arahkan jempol ke bawah.', cam: 1, f: [1, 1, 1, 1], t: 0, rot: 180 },
  { id: 'tahan', word: 'Tahan', art: 'menggenggam / menunggu', how: 'Kepalkan seluruh jari, tahan diam.', cam: 1, f: [1, 1, 1, 1], t: 0.9 },
  { id: 'semangat', word: 'Semangat', art: 'menyemangati', how: 'Kepalkan tangan, gerakkan naik dan turun berulang.', cam: 1, f: [1, 1, 1, 1], t: 0.9, motion: 'pump' },
  { id: 'satu', word: 'Satu', art: 'angka 1 / menunjuk', how: 'Buka telunjuk saja, jari lain mengepal.', cam: 1, f: [0, 1, 1, 1], t: 0.9 },
  { id: 'ini', word: 'Ini', art: 'menunjuk ke bawah', how: 'Telunjuk saja, arahkan lurus ke bawah.', cam: 1, f: [0, 1, 1, 1], t: 0.9, rot: 180 },
  { id: 'dua', word: 'Dua', art: 'angka 2 / damai', how: 'Buka telunjuk dan jari tengah membentuk V, jempol terlipat.', cam: 1, f: [0, 0, 1, 1], t: 0.9 },
  { id: 'tiga', word: 'Tiga', art: 'angka 3', how: 'Buka jempol, telunjuk, dan jari tengah.', cam: 1, f: [0, 0, 1, 1], t: 0 },
  { id: 'empat', word: 'Empat', art: 'angka 4', how: 'Buka empat jari tanpa jempol.', cam: 1, f: [0, 0, 0, 0], t: 0.9 },
  { id: 'cinta', word: 'Cinta', art: 'I love you', how: 'Buka jempol, telunjuk, dan kelingking.', cam: 1, f: [0, 1, 1, 0], t: 0 },
  { id: 'telepon', word: 'Telepon', art: 'hubungi aku', how: 'Buka jempol dan kelingking, jari lain mengepal.', cam: 1, f: [1, 1, 1, 0], t: 0 },
  { id: 'ok', word: 'Oke', art: 'mengerti / baik', how: 'Sentuhkan ujung jempol dan telunjuk membentuk lingkaran, tiga jari lain terbuka.', cam: 1, f: [0.75, 0, 0, 0], t: 0.5 },
  { id: 'uang', word: 'Uang', art: 'uang / biaya', how: 'Jepit ujung jempol dan telunjuk, tiga jari lain mengepal.', cam: 1, f: [0.75, 1, 1, 1], t: 0.5 }
];

export const SIGN_MAP = Object.fromEntries(SIGNS.map((s) => [s.id, s]));

export const ALIAS = {
  halo: ['halo', 'hai'],
  stop: ['stop', 'berhenti'],
  ok: ['ok', 'oke', 'baik'],
  semangat: ['semangat', 'ayo'],
  satu: ['satu', '1'],
  dua: ['dua', '2'],
  tiga: ['tiga', '3'],
  empat: ['empat', '4']
};

export const PRESETS = [
  { name: 'Halo, ya, oke.', steps: [{ id: 'halo' }, { id: 'ya' }, { id: 'ok' }] },
  { name: 'Satu, dua, tiga, empat.', steps: [{ id: 'satu' }, { id: 'dua' }, { id: 'tiga' }, { id: 'empat' }] },
  { name: 'Halo, semangat, cinta.', steps: [{ id: 'halo' }, { id: 'semangat' }, { id: 'cinta' }] }
];

export const DEMO_IDS = ['halo', 'ya', 'tidak', 'satu', 'dua', 'tiga', 'ok', 'cinta', 'telepon'];

export const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];
