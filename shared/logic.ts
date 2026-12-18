// Logika bersama untuk server dan tampilan.

export type UserId = 'suami' | 'istri';
export type Owner = UserId | 'bersama';
export type WalletType = 'tunai' | 'bank' | 'ewallet';
export type TxKind = 'masuk' | 'keluar' | 'transfer' | 'penyesuaian';
export type CategoryKind = 'masuk' | 'keluar' | 'transfer';

export const USERS: UserId[] = ['suami', 'istri'];
export const OWNERS: Owner[] = ['suami', 'istri', 'bersama'];
export const WALLET_TYPES: WalletType[] = ['tunai', 'bank', 'ewallet'];

export const OWNER_LABEL: Record<Owner, string> = {
  suami: 'Pribadi Suami',
  istri: 'Pribadi Istri',
  bersama: 'Bersama',
};
export const USER_LABEL: Record<UserId, string> = { suami: 'Suami', istri: 'Istri' };
export const WALLET_TYPE_LABEL: Record<WalletType, string> = {
  tunai: 'Tunai',
  bank: 'Rekening bank',
  ewallet: 'E-wallet',
};
export const KIND_LABEL: Record<TxKind, string> = {
  masuk: 'Pemasukan',
  keluar: 'Pengeluaran',
  transfer: 'Transfer',
  penyesuaian: 'Penyesuaian Saldo',
};

export const MAX_AMOUNT = 1_000_000_000_000; // Rp1 triliun

/** Format angka menjadi "Rp1.250.000" (negatif: "-Rp1.250.000"). */
export function rupiah(n: number): string {
  const sign = n < 0 ? '-' : '';
  const s = Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp${s}`;
}

/** Ambil angka dari ketikan seperti "1.250.000" atau "Rp 25rb" tidak didukung: hanya digit. */
export function parseRupiah(input: string): number | null {
  const digits = String(input).replace(/[^\d]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

/** Tanggal hari ini (WIB) dalam format YYYY-MM-DD. */
export function todayWIB(now: Date = new Date()): string {
  const wib = new Date(now.getTime() + 7 * 3600_000);
  return wib.toISOString().slice(0, 10);
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** Validasi tanggal YYYY-MM-DD yang benar-benar ada di kalender. */
export function isValidDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d && y >= 2000 && y <= 2100;
}

export function isValidMonth(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

/** Rentang bulan kalender: tanggal 1 sampai akhir bulan. */
export function monthRange(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(last).padStart(2, '0')}` };
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${BULAN[m - 1]} ${y}`;
}

export function dateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${HARI[dow]}, ${d} ${BULAN[m - 1]} ${y}`;
}

export function isPin(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}$/.test(s);
}

/**
 * Pengaruh satu transaksi ke saldo sebuah dompet.
 * masuk: +amount ke wallet; keluar: -amount dari wallet;
 * transfer: -amount dari wallet, +amount ke to_wallet;
 * penyesuaian: amount bertanda (+/-) ke wallet.
 */
export function walletEffect(
  tx: { kind: TxKind; amount: number; wallet_id: number; to_wallet_id: number | null },
  walletId: number,
): number {
  switch (tx.kind) {
    case 'masuk':
      return tx.wallet_id === walletId ? tx.amount : 0;
    case 'keluar':
      return tx.wallet_id === walletId ? -tx.amount : 0;
    case 'penyesuaian':
      return tx.wallet_id === walletId ? tx.amount : 0;
    case 'transfer':
      return (tx.wallet_id === walletId ? -tx.amount : 0) + (tx.to_wallet_id === walletId ? tx.amount : 0);
  }
}

export const AI_DAILY_LIMIT = 30;

/**
 * Baca nominal dari teks bebas: "25rb", "25 ribu", "25k", "1,5jt", "1.5 juta", "25.000", "Rp 25.000".
 * Mengembalikan angka pertama yang ditemukan, atau null.
 */
export function amountFromText(text: string): number | null {
  const re = /(?:rp\.?\s*)?(\d+(?:[.,]\d+)*)\s*(rb|ribu|k|jt|juta|m)?\b/i;
  const m = String(text).toLowerCase().match(re);
  if (!m) return null;
  let num = m[1];
  const unit = m[2];
  let value: number;
  if (unit) {
    // Dengan satuan, koma/titik tunggal dianggap desimal (1,5jt = 1.500.000).
    const parts = num.split(/[.,]/);
    value = parts.length === 2 && parts[1].length !== 3 ? Number(parts[0] + '.' + parts[1]) : Number(num.replace(/[.,]/g, ''));
    value *= unit === 'jt' || unit === 'juta' ? 1_000_000 : unit === 'm' ? 1_000_000 : 1_000;
  } else {
    value = Number(num.replace(/[.,]/g, ''));
  }
  value = Math.round(value);
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_AMOUNT ? value : null;
}
