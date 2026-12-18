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
**Tahap 1 selesai:** PIN Suami/Istri (terkunci 5 menit setelah 5 kali salah, sesi 30 hari), dompet (tunai/bank/e-wallet, pemilik, arsip), transaksi masuk/keluar/transfer, Penyesuaian Saldo, kategori bawaan dan tambahan, beranda, riwayat perubahan, PWA.

**Berikutnya:** tahap 2 Pos Anggaran + "Belum dianggarkan" · tahap 3 laporan & grafik · tahap 4 utang, piutang, tabungan · tahap 5 ekspor Excel + cadangan ke Google Spreadsheet.
