# Panduan Deploy Kas Kita

Alamat: **https://kaskita.yogahade1.workers.dev**
Akun Cloudflare: **yogahade1** · Repo: **yogahd-hub/kaskita** (private) · Biaya: **Rp0**

Aplikasi berjalan sebagai **Cloudflare Worker** (tampilan + API dalam satu Worker) dengan database **D1 `kaskita-db`**.
Database tersambung lewat `wrangler.jsonc` (binding `DB`), jadi tidak perlu diatur di dashboard.
Setiap push ke `main` otomatis dibangun dan tayang dalam ±2 menit.

## 1. Database (sudah dibuat)
D1 `kaskita-db`, ID `20757572-0748-469e-90c3-7902174d5df1`. Tabel dibuat otomatis saat aplikasi pertama kali dibuka.

## 2. Project Worker dari GitHub
1. **Workers & Pages → Create application → Import a repository**, lalu pilih **yogahd-hub/kaskita**.
2. Isi pengaturannya:
   - Project name: `kaskita` (harus sama dengan `name` di `wrangler.jsonc`)
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Root directory: **kosongkan**
3. Klik **Deploy**.

## 3. Kalau build gagal
- *"root directory not found"*: kosongkan Root directory (**Settings → Build**).
- *"Missing entry-point"*: pastikan file `wrangler.jsonc` ada di repo dan Root directory kosong.
- Lainnya: buka **Deployments → View build → Copy build log**, lalu kirim lognya ke Claude.

## 4. Atur PIN (segera setelah deploy)
1. Buka https://kaskita.yogahade1.workers.dev di HP.
2. Buat PIN Suami (2 kali), lalu PIN Istri (2 kali).
3. Lakukan langkah ini **segera**. Selama PIN belum diatur, siapa pun yang tahu alamatnya bisa mengatur PIN lebih dulu.

## 5. Pasang di layar HP
- **Android (Chrome):** menu ⋮ → *Tambahkan ke layar utama* / *Instal aplikasi*.
- **iPhone (Safari):** tombol Bagikan → *Add to Home Screen*.

## Masalah umum
| Gejala | Penyebab & solusi |
|---|---|
| "Database belum tersambung…" | Cek `database_id` di `wrangler.jsonc` sama dengan ID `kaskita-db`. |
| Perubahan belum tampil | Tunggu ±2 menit, lalu muat ulang (Ctrl+F5 di laptop; di HP tutup lalu buka lagi). |
| Lupa PIN | Pasangan masuk, lalu buka **Lainnya → Atur ulang PIN**. |
| Terkunci setelah 5 kali salah PIN | Tunggu 5 menit, atau minta pasangan mengatur ulang PIN. |
| HP hilang | Masuk dari HP lain lalu **Ganti PIN saya**. Semua sesi lama otomatis keluar. |
| Build gagal | Buka Deployments → View details untuk melihat log, lalu kirim lognya ke Claude. |

## Untuk pengembangan (opsional)
```
npm install
npm run build
npm run dev:api        # Worker lokal + database lokal di http://127.0.0.1:8788
npm test               # uji rumus + uji API (server lokal harus jalan, database kosong)
```
