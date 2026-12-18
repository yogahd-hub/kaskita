# Kas Kita

Catatan keuangan Suami & Istri: dompet, pemasukan, pengeluaran, transfer (termasuk nafkah dan tabungan), dan penyesuaian saldo.
Dibangun dengan Cloudflare Workers (static assets) + D1 (gratis). Alamat: https://kaskita.yogahade1.workers.dev

- Cara deploy: [PANDUAN-DEPLOY.md](PANDUAN-DEPLOY.md)
- Struktur:
  - `server/worker.ts` + `wrangler.jsonc`: pintu masuk Worker (yang dipakai)
  - `functions/api/[[path]].ts`: pintu masuk cadangan bila suatu saat pindah ke Pages
  - `server/`: router, skema database (idempoten, tanpa ALTER TABLE), hash PIN
  - `shared/logic.ts`: rumus bersama (rupiah, tanggal WIB, periode bulan)
  - `src/`: tampilan React (HP dulu)
  - `tests/`: uji rumus, uji API end-to-end, dan screenshot

## Status
**Tahap 1:** PIN Suami/Istri, dompet, transaksi masuk/keluar/transfer, Penyesuaian Saldo, kategori, beranda, riwayat, PWA.
**v2:** transfer cepat dari dompet + tukar arah, Pos Anggaran (peringatan 80%/100%, Belum dianggarkan, salin dari bulan lalu),
Laporan (tren 6 bulan, per kategori vs bulan lalu), AI Workers AI (isi transaksi dari kalimat, ringkasan bulanan tersimpan; batas 30/hari).

**Berikutnya:** utang, piutang, tabungan · ekspor Excel + cadangan ke Google Spreadsheet.

Uji lokal memakai `wrangler.local.jsonc` (tanpa AI, karena AI hanya jalan di Cloudflare asli).
