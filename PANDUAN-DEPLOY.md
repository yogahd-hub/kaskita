# Panduan Deploy Kas Kita

Alamat tujuan: **https://kaskita.pages.dev**
Akun Cloudflare: **yogahade1** · Repo: **yogahd-hub/kaskita** (private) · Biaya: **Rp0**

Deploy hanya perlu diatur sekali. Setelah itu, setiap perubahan yang di-push ke GitHub akan tampil otomatis dalam ±2 menit.

## 1. Buat database
1. Masuk ke https://dash.cloudflare.com dengan akun **yogahade1**.
2. Buka menu kiri **Storage & Databases → D1 SQL Database → Create**.
3. Isi nama: `kaskita-db`, lalu klik **Create**.

## 2. Buat project Pages dari GitHub
1. Buka menu **Workers & Pages → Create**.
2. Pilih tab **Pages**. Kalau yang muncul halaman Workers, klik tulisan *"Looking to deploy Pages? Get started"*.
3. Klik **Connect to Git** (Import an existing Git repository) dan pilih akun GitHub **yogahd-hub**.
   - Kalau repo `kaskita` belum muncul, klik *Configure GitHub App* lalu beri izin untuk repo `kaskita`.
4. Pilih repo **kaskita**, lalu klik **Begin setup**.
5. Isi pengaturannya:
   - Project name: `kaskita` (nama ini akan menjadi alamat `kaskita.pages.dev`)
   - Production branch: `main`
   - Framework preset: `None`
   - Build command: `npm run build`
   - Build output directory: `dist`
6. Klik **Save and Deploy** dan tunggu sampai selesai.

> Kalau alamat yang muncul berbeda, misalnya `kaskita-abc.pages.dev`, artinya nama `kaskita` sudah dipakai orang lain. Aplikasinya tetap bisa dipakai di alamat itu.

## 3. Sambungkan database
1. Buka project **kaskita → Settings → Bindings → Add → D1 database**.
2. Variable name: `DB` (huruf besar semua). Database: `kaskita-db`. Klik **Save**.
3. Buka tab **Deployments**, klik titik tiga pada deploy teratas, lalu pilih **Retry deployment**. Binding database baru aktif setelah deploy ulang ini.

## 4. Atur PIN (segera setelah deploy)
1. Buka https://kaskita.pages.dev di HP.
2. Buat PIN Suami (2 kali), lalu PIN Istri (2 kali).
3. Lakukan langkah ini **segera**. Selama PIN belum diatur, siapa pun yang tahu alamatnya bisa mengatur PIN lebih dulu.

## 5. Pasang di layar HP
- **Android (Chrome):** menu ⋮ → *Tambahkan ke layar utama* / *Instal aplikasi*.
- **iPhone (Safari):** tombol Bagikan → *Add to Home Screen*.

## Masalah umum
| Gejala | Penyebab & solusi |
|---|---|
| "Database belum tersambung…" | Binding `DB` belum ada, atau deploy belum diulang. Ulangi langkah 3. |
| Perubahan belum tampil | Tunggu ±2 menit, lalu muat ulang (Ctrl+F5 di laptop; di HP tutup lalu buka lagi). |
| Lupa PIN | Pasangan masuk, lalu buka **Lainnya → Atur ulang PIN**. |
| Terkunci setelah 5 kali salah PIN | Tunggu 5 menit, atau minta pasangan mengatur ulang PIN. |
| HP hilang | Masuk dari HP lain lalu **Ganti PIN saya**. Semua sesi lama otomatis keluar. |
| Build gagal | Buka Deployments → View details untuk melihat log, lalu kirim lognya ke Claude. |

## Untuk pengembangan (opsional)
```
npm install
npm run build
npm run dev:api        # server lokal + database lokal di http://127.0.0.1:8788
npm test               # uji rumus + uji API (server lokal harus jalan, database kosong)
```
