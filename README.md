# SignTalk AI

Aplikasi web interaktif untuk mempelajari dan menerjemahkan gerakan bahasa isyarat. Dibangun dengan React, Vite, Three.js, React Three Fiber, GSAP, dan MediaPipe Tasks Vision.

## Fitur

- Kamus dan panduan bentuk isyarat.
- Deteksi landmark tangan melalui kamera menggunakan MediaPipe di browser.
- Kalibrasi isyarat dan klasifikasi berbasis aturan serta prototipe lokal.
- Latihan, penyusunan kalimat, dan riwayat yang disimpan di browser.
- Visualisasi 3D dan animasi antarmuka.

## Menjalankan secara lokal

Persyaratan: Node.js 22 atau lebih baru dan npm.

```bash
npm ci
npm run dev
```

Buka URL lokal yang ditampilkan Vite. Akses kamera memerlukan izin pengguna dan secure context (localhost atau HTTPS).

## Build produksi

```bash
npm ci
npm run build
npm run preview
```

Hasil produksi dibuat di direktori `dist/`.

## Deploy ke GitHub Pages

Workflow GitHub Actions di `.github/workflows/deploy.yml` otomatis menjalankan build dan deploy setiap ada push ke branch `main`.

1. Buka **Settings → Pages** pada repositori GitHub.
2. Pada **Build and deployment → Source**, pilih **GitHub Actions**.
3. Push ke `main` atau jalankan workflow **Deploy to GitHub Pages** secara manual.
4. Situs akan tersedia di `https://thegreenjacket1.github.io/signtalk-ai/` setelah workflow berhasil.

Fitur kamera hanya berfungsi pada HTTPS atau localhost dan setelah izin kamera diberikan.

## Catatan

- Model dan runtime MediaPipe dimuat dari CDN saat fitur kamera digunakan; koneksi internet diperlukan.
- Data kalibrasi, tema, dan riwayat disimpan di `localStorage` browser pengguna.
- Hasil deteksi merupakan bantuan pembelajaran, bukan penerjemah bahasa isyarat profesional atau pengganti juru bahasa.
