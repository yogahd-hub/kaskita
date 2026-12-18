// Bantuan AI (Cloudflare Workers AI). Semua hasil AI divalidasi ulang sebelum dipakai.
import { OWNERS, amountFromText, isValidDate, rupiah, type Owner } from '../shared/logic';

export const AI_MODEL = '@cf/meta/llama-3.1-8b-instruct';

export interface CatLite {
  id: number;
  name: string;
  kind: string;
}
export interface WalletLite {
  id: number;
  name: string;
  owner: Owner;
}

export function parsePrompt(text: string, cats: CatLite[], wallets: WalletLite[], today: string, me: string) {
  const catList = cats.map((c) => `${c.id}=${c.name} (${c.kind})`).join('; ');
  const walletList = wallets.map((w) => `${w.id}=${w.name} (milik ${w.owner})`).join('; ');
  return [
    {
      role: 'system',
      content:
        'Kamu mengubah kalimat catatan keuangan berbahasa Indonesia menjadi JSON. Jawab HANYA dengan satu objek JSON tanpa penjelasan. ' +
        'Kunci: kind ("keluar"|"masuk"|"transfer"), amount (angka rupiah bulat), category_id (angka dari daftar dan jenisnya harus sama dengan kind), ' +
        'wallet_id (dompet asal/tempat uang), to_wallet_id (hanya untuk transfer, selain itu null), owner ("bersama"|"suami"|"istri"), ' +
        'date (YYYY-MM-DD; "kemarin" = sehari sebelum hari ini), note (keterangan singkat, misal nama barang/tempat). ' +
        'Kalau tidak yakin, isi null. Satuan: rb/ribu/k = ribu, jt/juta = juta.',
    },
    {
      role: 'user',
      content: `Hari ini ${today}. Pengguna: ${me}.\nKategori: ${catList}\nDompet: ${walletList}\nKalimat: "${text}"`,
    },
  ];
}

function extractJson(raw: unknown): any {
  if (raw && typeof raw === 'object') return raw;
  const s = String(raw ?? '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start < 0 || end <= start) return {};
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    return {};
  }
}

/** Ambil hanya nilai yang valid dari jawaban AI; nominal dicocokkan dengan angka di kalimat. */
export function sanitizeParse(raw: unknown, text: string, cats: CatLite[], wallets: WalletLite[], today: string) {
  const o = extractJson(raw);
  const kind = ['keluar', 'masuk', 'transfer'].includes(o.kind) ? o.kind : 'keluar';
  const fromText = amountFromText(text);
  let amount: number | null = Number.isSafeInteger(Number(o.amount)) && Number(o.amount) > 0 ? Number(o.amount) : null;
  // Angka yang jelas tertulis di kalimat lebih dipercaya daripada tebakan AI.
  if (fromText) amount = fromText;
  const cat = cats.find((c) => c.id === Number(o.category_id) && c.kind === kind);
  const wallet = wallets.find((w) => w.id === Number(o.wallet_id));
  const toWallet = kind === 'transfer' ? wallets.find((w) => w.id === Number(o.to_wallet_id) && w.id !== wallet?.id) : undefined;
  const owner = OWNERS.includes(o.owner) ? (o.owner as Owner) : wallet?.owner ?? null;
  const date = isValidDate(o.date) && o.date <= today ? o.date : today;
  const note = typeof o.note === 'string' ? o.note.trim().slice(0, 200) : '';
  return {
    kind,
    amount,
    category_id: cat?.id ?? null,
    wallet_id: wallet?.id ?? null,
    to_wallet_id: toWallet?.id ?? null,
    owner,
    date,
    note,
  };
}

export interface SummaryInput {
  month: string;
  owner: string;
  masuk: number;
  keluar: number;
  prev_masuk: number;
  prev_keluar: number;
  categories: { name: string; total: number; prev: number; budget: number | null }[];
  top: { name: string; note: string; amount: number; date: string }[];
}

export function summaryPrompt(d: SummaryInput) {
  const lines = [
    `Bulan ${d.month}, data ${d.owner}.`,
    `Pemasukan ${rupiah(d.masuk)} (bulan lalu ${rupiah(d.prev_masuk)}).`,
    `Pengeluaran ${rupiah(d.keluar)} (bulan lalu ${rupiah(d.prev_keluar)}).`,
    'Pengeluaran per kategori (bulan ini / bulan lalu / jatah pos):',
    ...d.categories.map((c) => `- ${c.name}: ${rupiah(c.total)} / ${rupiah(c.prev)} / ${c.budget === null ? 'tanpa pos' : rupiah(c.budget)}`),
    'Pengeluaran terbesar:',
    ...d.top.map((t) => `- ${t.date} ${t.name}${t.note ? ' (' + t.note + ')' : ''}: ${rupiah(t.amount)}`),
  ];
  return [
    {
      role: 'system',
      content:
        'Kamu asisten keuangan keluarga yang ramah dan jujur. Tulis ringkasan bulanan dalam bahasa Indonesia santai untuk pasangan suami istri. ' +
        'Format: 4-6 poin pendek diawali "• ". Bahas perubahan penting dibanding bulan lalu, pos yang lewat atau hampir habis, dan 1-2 saran hemat yang konkret. ' +
        'Gunakan HANYA angka yang ada di data; jangan mengarang angka. Jangan memberi saran investasi.',
    },
    { role: 'user', content: lines.join('\n') },
  ];
}

export function aiText(res: any): string {
  if (typeof res === 'string') return res;
  if (typeof res?.response === 'string') return res.response;
  if (res?.response && typeof res.response === 'object') return JSON.stringify(res.response);
  const c = res?.choices?.[0]?.message?.content;
  return typeof c === 'string' ? c : '';
}
