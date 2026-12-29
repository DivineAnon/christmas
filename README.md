# Damai Natal

Website perayaan Natal untuk umat Katolik dan Kristen, dengan kisah Sinterklas dalam animasi 3D (Three.js).

## Membuka
Di Mac, klik dua kali `Buka Website.command` (menutup jendela Terminal-nya mematikan server). `index.html` juga bisa dibuka langsung, tetapi musik YouTube tidak akan berputar. Font Google dan musik butuh internet; sisanya lokal (`assets/`). Musik mulai saat tombol di layar pembuka ditekan.

## Mengubah isi
- **Teks & jadwal Misa/Ibadah**: edit langsung di `index.html` (cari `<!-- JADWAL -->`). Jadwal bawaan hanya contoh.
- **Musik latar**: tombol "Putar Musik" membuka dan memutar berulang pemutar resmi YouTube untuk "Natal Milik Kita Semua" (Black Productions). Butuh internet, dan halaman harus dibuka lewat web server (`http://` atau `https://`, mis. `python3 -m http.server`); dibuka dari file, YouTube biasanya menolak dengan Error 153. Ganti lagu dengan mengubah ID video (dua tempat) di `data-src` pada `<iframe id="yt">`.
- **Gaya (class Tailwind)** atau **adegan 3D** (`src/scene.js`): setelah mengubah, jalankan build ulang.

## Build ulang
```bash
npm install
npm run build
```
- `npm run css` → `assets/style.css` (Tailwind)
- `npm run js` → `assets/scene.js` (Three.js dibundel dengan esbuild)
- `npm run watch` → build CSS otomatis saat `index.html` berubah

## Saat dipublikasikan
Tambahkan gambar pratinjau link: `<meta property="og:image" content="https://domain-anda/og.jpg">` di `<head>` (lihat komentar di sana).

## Deploy ke cPanel (christmas.andrianus.web.id)
Buat paket: `cp index.html dist/ && cp assets/scene.js assets/style.css dist/assets/ && (cd dist && zip -qr ../christmas-cpanel.zip . -x '*.DS_Store')` (hapus ZIP lama dulu; jalankan `npm run build` bila gaya atau adegan berubah). Unggah `christmas-cpanel.zip` ke folder document root subdomain lewat File Manager, lalu **Extract** (timpa file lama).
