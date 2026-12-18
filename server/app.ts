import { SCHEMA, SCHEMA_VERSION } from './schema';
import { hashPin, randomHex, safeEqual, sha256Hex } from './crypto';
import {
  MAX_AMOUNT,
  OWNERS,
  USERS,
  USER_LABEL,
  WALLET_TYPES,
  isPin,
  isValidDate,
  isValidMonth,
  monthRange,
  todayWIB,
  type Owner,
  type TxKind,
  type UserId,
} from '../shared/logic';

export interface Env {
  DB: D1Database;
}

const COOKIE = 'kk_session';
const SESSION_DAYS = 30;
const MAX_FAILS = 5;
const LOCK_MINUTES = 5;

class HttpError extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}
const fail = (message: string, status = 400, extra: Record<string, unknown> = {}): never => {
  throw new HttpError(status, message, extra);
};

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

const now = () => Date.now();

// ---------- Skema ----------
let schemaReady = false;
async function ensureSchema(db: D1Database) {
  if (schemaReady) return;
  let current = 0;
  try {
    const row = await db.prepare(`SELECT value FROM meta WHERE key='schema_version'`).first<{ value: string }>();
    current = row ? Number(row.value) : 0;
  } catch {
    current = 0;
  }
  if (current !== SCHEMA_VERSION) {
    await db.batch(SCHEMA.map((s) => db.prepare(s)));
  }
  schemaReady = true;
}

// ---------- Konteks permintaan ----------
interface Ctx {
  req: Request;
  db: D1Database;
  url: URL;
  params: string[];
  user: UserId | null;
  body: any;
  setCookie?: string;
}

function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function sessionCookie(req: Request, token: string, maxAgeSec: number): string {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

async function loadUser(ctx: Ctx) {
  const token = readCookie(ctx.req, COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return;
  const th = await sha256Hex(token);
  const row = await ctx.db
    .prepare(`SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?`)
    .bind(th, now())
    .first<{ user_id: UserId }>();
  if (row) ctx.user = row.user_id;
}

function need(ctx: Ctx): UserId {
  if (!ctx.user) fail('Sesi habis, silakan masuk lagi.', 401);
  return ctx.user!;
}

async function createSession(ctx: Ctx, user: UserId) {
  const token = randomHex(32);
  const th = await sha256Hex(token);
  await ctx.db
    .prepare(`INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?,?,?,?)`)
    .bind(th, user, now() + SESSION_DAYS * 86400_000, now())
    .run();
  // Bersihkan sesi kedaluwarsa sesekali.
  await ctx.db.prepare(`DELETE FROM sessions WHERE expires_at<?`).bind(now()).run();
  ctx.setCookie = sessionCookie(ctx.req, token, SESSION_DAYS * 86400);
}

async function audit(ctx: Ctx, action: string, entity: string, entityId: number | null, detail: unknown = {}) {
  await ctx.db
    .prepare(`INSERT INTO audit (at, user_id, action, entity, entity_id, detail) VALUES (?,?,?,?,?,?)`)
    .bind(now(), ctx.user ?? '-', action, entity, entityId, JSON.stringify(detail))
    .run();
}

// ---------- Validasi ----------
function str(v: unknown, field: string, max: number, required = true): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) fail(`${field} wajib diisi.`);
  if (s.length > max) fail(`${field} maksimal ${max} karakter.`);
  return s;
}
function amountOf(v: unknown, field = 'Nominal', allowZero = false): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) fail(`${field} harus berupa angka bulat rupiah.`);
  const n = v as number;
  if (n < (allowZero ? 0 : 1)) fail(allowZero ? `${field} tidak boleh minus.` : `${field} harus lebih dari 0.`);
  if (n > MAX_AMOUNT) fail(`${field} terlalu besar.`);
  return n;
}
function oneOf<T extends string>(v: unknown, list: readonly T[], field: string): T {
  if (!list.includes(v as T)) fail(`${field} tidak valid.`);
  return v as T;
}
function idOf(v: unknown, field: string): number {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n <= 0) fail(`${field} tidak valid.`);
  return n;
}

// ---------- Saldo ----------
const BALANCE_SQL = `
  w.opening_balance
  + COALESCE((SELECT SUM(CASE t.kind WHEN 'masuk' THEN t.amount WHEN 'keluar' THEN -t.amount
                                     WHEN 'penyesuaian' THEN t.amount WHEN 'transfer' THEN -t.amount END)
              FROM transactions t WHERE t.deleted=0 AND t.wallet_id=w.id), 0)
  + COALESCE((SELECT SUM(t.amount) FROM transactions t
              WHERE t.deleted=0 AND t.kind='transfer' AND t.to_wallet_id=w.id), 0)`;

async function walletsWithBalance(db: D1Database) {
  const { results } = await db
    .prepare(`SELECT w.id, w.name, w.type, w.owner, w.opening_balance, w.archived, (${BALANCE_SQL}) AS balance
              FROM wallets w ORDER BY w.archived, CASE w.owner WHEN 'bersama' THEN 0 WHEN 'suami' THEN 1 ELSE 2 END, w.name COLLATE NOCASE`)
    .all();
  return results as any[];
}

async function walletBalance(db: D1Database, id: number): Promise<number> {
  const row = await db.prepare(`SELECT (${BALANCE_SQL}) AS balance FROM wallets w WHERE w.id=?`).bind(id).first<{ balance: number }>();
  return row?.balance ?? 0;
}

async function getWallet(db: D1Database, id: number) {
  const w = await db.prepare(`SELECT * FROM wallets WHERE id=?`).bind(id).first<any>();
  if (!w) fail('Dompet tidak ditemukan.', 404);
  return w;
}

// ---------- Handler ----------
type Handler = (ctx: Ctx) => Promise<unknown>;
const routes: { method: string; re: RegExp; h: Handler }[] = [];
const on = (method: string, path: string, h: Handler) =>
  routes.push({ method, re: new RegExp('^' + path.replace(/:\w+/g, '(\\d+)') + '$'), h });

// Status & akun
on('GET', '/api/status', async (ctx) => {
  const { results } = await ctx.db.prepare(`SELECT id, failed, locked_until FROM users`).all<any>();
  const locks: Record<string, number> = {};
  for (const r of results) if (r.locked_until > now()) locks[r.id] = Math.ceil((r.locked_until - now()) / 1000);
  return { setup_needed: results.length < 2, me: ctx.user, locks, today: todayWIB() };
});

on('POST', '/api/setup', async (ctx) => {
  const { pin_suami, pin_istri } = ctx.body;
  if (!isPin(pin_suami) || !isPin(pin_istri)) fail('PIN harus 4 angka.');
  const c = await ctx.db.prepare(`SELECT COUNT(*) AS n FROM users`).first<{ n: number }>();
  if ((c?.n ?? 0) > 0) fail('Aplikasi sudah diatur sebelumnya.', 409);
  const stmts = [];
  for (const [id, pin] of [['suami', pin_suami], ['istri', pin_istri]] as const) {
    const salt = randomHex(16);
    stmts.push(
      ctx.db
        .prepare(`INSERT INTO users (id, name, pin_hash, pin_salt, created_at) VALUES (?,?,?,?,?)`)
        .bind(id, USER_LABEL[id], await hashPin(pin, salt), salt, now()),
    );
  }
  await ctx.db.batch(stmts);
  await audit(ctx, 'setup', 'users', null, {});
  return { ok: true };
});

on('POST', '/api/login', async (ctx) => {
  const user = oneOf(ctx.body.user, USERS, 'Pengguna');
  const pin = ctx.body.pin;
  if (!isPin(pin)) fail('PIN harus 4 angka.');
  const u = await ctx.db.prepare(`SELECT * FROM users WHERE id=?`).bind(user).first<any>();
  if (!u) fail('Aplikasi belum diatur.', 409);
  if (u.locked_until > now()) {
    const sec = Math.ceil((u.locked_until - now()) / 1000);
    fail(`Terlalu banyak salah PIN. Coba lagi dalam ${Math.ceil(sec / 60)} menit.`, 429, { locked_seconds: sec });
  }
  const ok = safeEqual(await hashPin(pin, u.pin_salt), u.pin_hash);
  if (!ok) {
    const failed = u.failed + 1;
    if (failed >= MAX_FAILS) {
      const until = now() + LOCK_MINUTES * 60_000;
      await ctx.db.prepare(`UPDATE users SET failed=0, locked_until=? WHERE id=?`).bind(until, user).run();
      await audit({ ...ctx, user }, 'kunci_pin', 'users', null, { menit: LOCK_MINUTES });
      fail(`PIN salah ${MAX_FAILS} kali. Akses ${USER_LABEL[user]} dikunci ${LOCK_MINUTES} menit.`, 429, {
        locked_seconds: LOCK_MINUTES * 60,
      });
    }
    await ctx.db.prepare(`UPDATE users SET failed=? WHERE id=?`).bind(failed, user).run();
    fail(`PIN salah. Sisa ${MAX_FAILS - failed} kali percobaan.`, 401, { remaining: MAX_FAILS - failed });
  }
  await ctx.db.prepare(`UPDATE users SET failed=0, locked_until=0 WHERE id=?`).bind(user).run();
  await createSession(ctx, user);
  ctx.user = user;
  await audit(ctx, 'masuk', 'users', null, {});
  return { ok: true, me: user };
});

on('POST', '/api/logout', async (ctx) => {
  const token = readCookie(ctx.req, COOKIE);
  if (token) await ctx.db.prepare(`DELETE FROM sessions WHERE token_hash=?`).bind(await sha256Hex(token)).run();
  ctx.setCookie = sessionCookie(ctx.req, '', 0);
  return { ok: true };
});

on('POST', '/api/pin', async (ctx) => {
  const me = need(ctx);
  const { old_pin, new_pin } = ctx.body;
  if (!isPin(old_pin) || !isPin(new_pin)) fail('PIN harus 4 angka.');
  const u = await ctx.db.prepare(`SELECT * FROM users WHERE id=?`).bind(me).first<any>();
  if (!safeEqual(await hashPin(old_pin, u.pin_salt), u.pin_hash)) fail('PIN lama salah.', 401);
  const salt = randomHex(16);
  await ctx.db.prepare(`UPDATE users SET pin_hash=?, pin_salt=? WHERE id=?`).bind(await hashPin(new_pin, salt), salt, me).run();
  // Semua sesi lama (mis. di HP yang hilang) otomatis keluar.
  await ctx.db.prepare(`DELETE FROM sessions WHERE user_id=?`).bind(me).run();
  await createSession(ctx, me);
  await audit(ctx, 'ganti_pin', 'users', null, {});
  return { ok: true };
});

// Atur ulang PIN pasangan (bila lupa). Keduanya punya akses penuh, jadi ini dicatat di riwayat.
on('POST', '/api/pin/reset', async (ctx) => {
  const me = need(ctx);
  const target = oneOf(ctx.body.user, USERS, 'Pengguna');
  if (target === me) fail('Untuk PIN sendiri gunakan Ganti PIN.');
  if (!isPin(ctx.body.new_pin)) fail('PIN harus 4 angka.');
  const salt = randomHex(16);
  await ctx.db
    .prepare(`UPDATE users SET pin_hash=?, pin_salt=?, failed=0, locked_until=0 WHERE id=?`)
    .bind(await hashPin(ctx.body.new_pin, salt), salt, target)
    .run();
  await ctx.db.prepare(`DELETE FROM sessions WHERE user_id=?`).bind(target).run();
  await audit(ctx, 'reset_pin', 'users', null, { untuk: target });
  return { ok: true };
});

// Kategori
on('GET', '/api/categories', async (ctx) => {
  need(ctx);
  const { results } = await ctx.db.prepare(`SELECT * FROM categories ORDER BY kind, sort, name COLLATE NOCASE`).all();
  return { categories: results };
});

on('POST', '/api/categories', async (ctx) => {
  need(ctx);
  const name = str(ctx.body.name, 'Nama kategori', 40);
  const kind = oneOf(ctx.body.kind, ['masuk', 'keluar'] as const, 'Jenis kategori');
  const icon = str(ctx.body.icon ?? '•', 'Ikon', 8, false) || '•';
  const dup = await ctx.db
    .prepare(`SELECT id FROM categories WHERE kind=? AND archived=0 AND lower(name)=lower(?)`)
    .bind(kind, name)
    .first();
  if (dup) fail('Kategori dengan nama itu sudah ada.');
  const r = await ctx.db.prepare(`INSERT INTO categories (name, kind, icon, sort) VALUES (?,?,?,500)`).bind(name, kind, icon).run();
  const id = r.meta.last_row_id;
  await audit(ctx, 'tambah', 'kategori', id, { name, kind });
  return { ok: true, id };
});

on('PUT', '/api/categories/:id', async (ctx) => {
  need(ctx);
  const id = idOf(ctx.params[0], 'Kategori');
  const c = await ctx.db.prepare(`SELECT * FROM categories WHERE id=?`).bind(id).first<any>();
  if (!c) fail('Kategori tidak ditemukan.', 404);
  const name = ctx.body.name !== undefined ? str(ctx.body.name, 'Nama kategori', 40) : c.name;
  const icon = ctx.body.icon !== undefined ? str(ctx.body.icon, 'Ikon', 8, false) || '•' : c.icon;
  const archived = ctx.body.archived !== undefined ? (ctx.body.archived ? 1 : 0) : c.archived;
  if (archived && c.system_key === 'pindah') fail('Kategori Pindah Dompet tidak bisa diarsipkan.');
  await ctx.db.prepare(`UPDATE categories SET name=?, icon=?, archived=? WHERE id=?`).bind(name, icon, archived, id).run();
  await audit(ctx, 'ubah', 'kategori', id, { dari: { name: c.name, archived: c.archived }, jadi: { name, archived } });
  return { ok: true };
});

// Dompet
on('GET', '/api/wallets', async (ctx) => {
  need(ctx);
  return { wallets: await walletsWithBalance(ctx.db) };
});

on('POST', '/api/wallets', async (ctx) => {
  need(ctx);
  const name = str(ctx.body.name, 'Nama dompet', 40);
  const type = oneOf(ctx.body.type, WALLET_TYPES, 'Jenis dompet');
  const owner = oneOf(ctx.body.owner, OWNERS, 'Pemilik');
  const opening = amountOf(ctx.body.opening_balance ?? 0, 'Saldo awal', true);
  const dup = await ctx.db.prepare(`SELECT id FROM wallets WHERE archived=0 AND lower(name)=lower(?)`).bind(name).first();
  if (dup) fail('Sudah ada dompet dengan nama itu.');
  const t = now();
  const r = await ctx.db
    .prepare(
      `INSERT INTO wallets (name, type, owner, opening_balance, created_at, created_by, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?)`,
    )
    .bind(name, type, owner, opening, t, ctx.user, t, ctx.user)
    .run();
  const id = r.meta.last_row_id;
  await audit(ctx, 'tambah', 'dompet', id, { name, type, owner, saldo_awal: opening });
  return { ok: true, id };
});

on('PUT', '/api/wallets/:id', async (ctx) => {
  need(ctx);
  const id = idOf(ctx.params[0], 'Dompet');
  const w = await getWallet(ctx.db, id);
  const b = ctx.body;
  const name = b.name !== undefined ? str(b.name, 'Nama dompet', 40) : w.name;
  const type = b.type !== undefined ? oneOf(b.type, WALLET_TYPES, 'Jenis dompet') : w.type;
  const owner = b.owner !== undefined ? oneOf(b.owner, OWNERS, 'Pemilik') : w.owner;
  const opening = b.opening_balance !== undefined ? amountOf(b.opening_balance, 'Saldo awal', true) : w.opening_balance;
  const archived = b.archived !== undefined ? (b.archived ? 1 : 0) : w.archived;
  if (name.toLowerCase() !== String(w.name).toLowerCase() || (!archived && w.archived)) {
    const dup = await ctx.db
      .prepare(`SELECT id FROM wallets WHERE archived=0 AND lower(name)=lower(?) AND id<>?`)
      .bind(name, id)
      .first();
    if (dup) fail('Sudah ada dompet dengan nama itu.');
  }
  if (archived && !w.archived) {
    const bal = (await walletBalance(ctx.db, id)) + (opening - w.opening_balance);
    if (bal !== 0) fail('Saldo dompet masih ada. Pindahkan dulu saldonya ke dompet lain sebelum diarsipkan.');
  }
  await ctx.db
    .prepare(`UPDATE wallets SET name=?, type=?, owner=?, opening_balance=?, archived=?, updated_at=?, updated_by=? WHERE id=?`)
    .bind(name, type, owner, opening, archived, now(), ctx.user, id)
    .run();
  await audit(ctx, 'ubah', 'dompet', id, {
    dari: { name: w.name, type: w.type, owner: w.owner, saldo_awal: w.opening_balance, archived: w.archived },
    jadi: { name, type, owner, saldo_awal: opening, archived },
  });
  return { ok: true };
});

// Penyesuaian saldo: isi saldo yang sebenarnya, selisihnya dicatat otomatis.
on('POST', '/api/wallets/:id/adjust', async (ctx) => {
  need(ctx);
  const id = idOf(ctx.params[0], 'Dompet');
  const w = await getWallet(ctx.db, id);
  if (w.archived) fail('Dompet sudah diarsipkan.');
  const actual = amountOf(ctx.body.actual_balance, 'Saldo sebenarnya', true);
  const date = ctx.body.date ?? todayWIB();
  if (!isValidDate(date)) fail('Tanggal tidak valid.');
  const current = await walletBalance(ctx.db, id);
  const diff = actual - current;
  if (diff === 0) fail('Saldo sudah sama, tidak ada yang perlu disesuaikan.');
  const note = str(ctx.body.note ?? '', 'Catatan', 200, false) || `Saldo dicocokkan menjadi ${actual}`;
  const t = now();
  const r = await ctx.db
    .prepare(
      `INSERT INTO transactions (date, kind, amount, category_id, wallet_id, to_wallet_id, owner, note, created_at, created_by, updated_at, updated_by)
       VALUES (?, 'penyesuaian', ?, NULL, ?, NULL, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(date, diff, id, w.owner, note, t, ctx.user, t, ctx.user)
    .run();
  await audit(ctx, 'penyesuaian', 'dompet', id, { saldo_aplikasi: current, saldo_sebenarnya: actual, selisih: diff });
  return { ok: true, id: r.meta.last_row_id, diff };
});

// Transaksi
const TX_SELECT = `SELECT t.*, c.name AS category_name, c.icon AS category_icon, c.system_key AS category_key,
  w.name AS wallet_name, tw.name AS to_wallet_name
  FROM transactions t
  LEFT JOIN categories c ON c.id=t.category_id
  LEFT JOIN wallets w ON w.id=t.wallet_id
  LEFT JOIN wallets tw ON tw.id=t.to_wallet_id`;

on('GET', '/api/transactions', async (ctx) => {
  need(ctx);
  const q = ctx.url.searchParams;
  const month = q.get('month') || todayWIB().slice(0, 7);
  if (!isValidMonth(month)) fail('Bulan tidak valid.');
  const { start, end } = monthRange(month);
  const where = ['t.deleted=0', 't.date BETWEEN ? AND ?'];
  const binds: unknown[] = [start, end];
  const owner = q.get('owner');
  if (owner) {
    oneOf(owner, OWNERS, 'Pemilik');
    where.push('t.owner=?');
    binds.push(owner);
  }
  const wallet = q.get('wallet_id');
  if (wallet) {
    where.push('(t.wallet_id=? OR t.to_wallet_id=?)');
    binds.push(Number(wallet), Number(wallet));
  }
  const kind = q.get('kind');
  if (kind) {
    oneOf(kind, ['masuk', 'keluar', 'transfer', 'penyesuaian'] as const, 'Jenis');
    where.push('t.kind=?');
    binds.push(kind);
  }
  const { results } = await ctx.db
    .prepare(`${TX_SELECT} WHERE ${where.join(' AND ')} ORDER BY t.date DESC, t.id DESC LIMIT 1000`)
    .bind(...binds)
    .all();
  return { month, transactions: results };
});

async function validateTx(ctx: Ctx, b: any, original?: any) {
  const kind = oneOf(b.kind, ['masuk', 'keluar', 'transfer'] as const, 'Jenis transaksi') as TxKind;
  const amount = amountOf(b.amount);
  const date = b.date;
  if (!isValidDate(date)) fail('Tanggal tidak valid.');
  const note = str(b.note ?? '', 'Catatan', 200, false);

  const walletId = idOf(b.wallet_id, kind === 'transfer' ? 'Dompet asal' : 'Dompet');
  const wallet = await getWallet(ctx.db, walletId);
  if (wallet.archived && original?.wallet_id !== walletId) fail(`Dompet ${wallet.name} sudah diarsipkan.`);

  let toWalletId: number | null = null;
  if (kind === 'transfer') {
    toWalletId = idOf(b.to_wallet_id, 'Dompet tujuan');
    if (toWalletId === walletId) fail('Dompet asal dan tujuan tidak boleh sama.');
    const tw = await getWallet(ctx.db, toWalletId);
    if (tw.archived && original?.to_wallet_id !== toWalletId) fail(`Dompet ${tw.name} sudah diarsipkan.`);
  }

  const categoryId = idOf(b.category_id, 'Kategori');
  const cat = await ctx.db.prepare(`SELECT * FROM categories WHERE id=?`).bind(categoryId).first<any>();
  if (!cat) fail('Kategori tidak ditemukan.');
  if (cat.kind !== kind) fail('Kategori tidak cocok dengan jenis transaksi.');
  if (cat.archived && original?.category_id !== categoryId) fail('Kategori sudah diarsipkan.');

  // Pemilik transfer mengikuti dompet asal bila tidak diisi.
  const owner: Owner = b.owner ? oneOf(b.owner, OWNERS, 'Pemilik') : wallet.owner;
  return { kind, amount, date, note, walletId, toWalletId, categoryId, owner };
}

on('POST', '/api/transactions', async (ctx) => {
  need(ctx);
  const v = await validateTx(ctx, ctx.body);
  const t = now();
  const r = await ctx.db
    .prepare(
      `INSERT INTO transactions (date, kind, amount, category_id, wallet_id, to_wallet_id, owner, note, created_at, created_by, updated_at, updated_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(v.date, v.kind, v.amount, v.categoryId, v.walletId, v.toWalletId, v.owner, v.note, t, ctx.user, t, ctx.user)
    .run();
  const id = r.meta.last_row_id;
  await audit(ctx, 'tambah', 'transaksi', id, v);
  return { ok: true, id };
});

on('PUT', '/api/transactions/:id', async (ctx) => {
  need(ctx);
  const id = idOf(ctx.params[0], 'Transaksi');
  const orig = await ctx.db.prepare(`SELECT * FROM transactions WHERE id=? AND deleted=0`).bind(id).first<any>();
  if (!orig) fail('Transaksi tidak ditemukan.', 404);
  if (orig.kind === 'penyesuaian') fail('Penyesuaian saldo tidak bisa diubah. Hapus lalu sesuaikan ulang saldonya.');
  const v = await validateTx(ctx, ctx.body, orig);
  await ctx.db
    .prepare(
      `UPDATE transactions SET date=?, kind=?, amount=?, category_id=?, wallet_id=?, to_wallet_id=?, owner=?, note=?, updated_at=?, updated_by=? WHERE id=?`,
    )
    .bind(v.date, v.kind, v.amount, v.categoryId, v.walletId, v.toWalletId, v.owner, v.note, now(), ctx.user, id)
    .run();
  await audit(ctx, 'ubah', 'transaksi', id, {
    dari: { date: orig.date, kind: orig.kind, amount: orig.amount, category_id: orig.category_id, wallet_id: orig.wallet_id, to_wallet_id: orig.to_wallet_id, owner: orig.owner, note: orig.note },
    jadi: v,
  });
  return { ok: true };
});

on('DELETE', '/api/transactions/:id', async (ctx) => {
  need(ctx);
  const id = idOf(ctx.params[0], 'Transaksi');
  const orig = await ctx.db.prepare(`SELECT * FROM transactions WHERE id=? AND deleted=0`).bind(id).first<any>();
  if (!orig) fail('Transaksi tidak ditemukan.', 404);
  await ctx.db.prepare(`UPDATE transactions SET deleted=1, updated_at=?, updated_by=? WHERE id=?`).bind(now(), ctx.user, id).run();
  await audit(ctx, 'hapus', 'transaksi', id, { date: orig.date, kind: orig.kind, amount: orig.amount, note: orig.note });
  return { ok: true };
});

// Beranda
on('GET', '/api/dashboard', async (ctx) => {
  need(ctx);
  const month = ctx.url.searchParams.get('month') || todayWIB().slice(0, 7);
  if (!isValidMonth(month)) fail('Bulan tidak valid.');
  const { start, end } = monthRange(month);
  const wallets = (await walletsWithBalance(ctx.db)).filter((w) => !w.archived);
  const { results: totals } = await ctx.db
    .prepare(
      `SELECT owner, kind, SUM(amount) AS total FROM transactions
       WHERE deleted=0 AND kind IN ('masuk','keluar') AND date BETWEEN ? AND ? GROUP BY owner, kind`,
    )
    .bind(start, end)
    .all<any>();
  const summary: Record<string, { masuk: number; keluar: number }> = {};
  for (const o of OWNERS) summary[o] = { masuk: 0, keluar: 0 };
  for (const r of totals) summary[r.owner][r.kind as 'masuk' | 'keluar'] = r.total;
  const { results: byCategory } = await ctx.db
    .prepare(
      `SELECT c.id, c.name, c.icon, t.owner, SUM(t.amount) AS total FROM transactions t JOIN categories c ON c.id=t.category_id
       WHERE t.deleted=0 AND t.kind='keluar' AND t.date BETWEEN ? AND ? GROUP BY c.id, t.owner ORDER BY total DESC`,
    )
    .bind(start, end)
    .all();
  const { results: recent } = await ctx.db
    .prepare(`${TX_SELECT} WHERE t.deleted=0 ORDER BY t.date DESC, t.id DESC LIMIT 5`)
    .all();
  return { month, wallets, summary, by_category: byCategory, recent };
});

// Riwayat
on('GET', '/api/audit', async (ctx) => {
  need(ctx);
  const { results } = await ctx.db.prepare(`SELECT * FROM audit ORDER BY id DESC LIMIT 200`).all();
  return { audit: results };
});

// ---------- Pintu masuk ----------
export async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  try {
    if (!env.DB) fail('Database belum tersambung. Tambahkan binding D1 bernama DB di pengaturan Cloudflare Pages.', 500);
    if (req.method !== 'GET') {
      // Tolak permintaan lintas situs.
      const origin = req.headers.get('origin');
      if (origin && new URL(origin).host !== url.host) fail('Permintaan ditolak.', 403);
    }
    await ensureSchema(env.DB);
    const route = routes.find((r) => r.method === req.method && r.re.test(url.pathname));
    if (!route) fail('Alamat API tidak ditemukan.', 404);
    const ctx: Ctx = { req, db: env.DB, url, params: url.pathname.match(route!.re)!.slice(1), user: null, body: {} };
    if (req.method === 'POST' || req.method === 'PUT') {
      try {
        const text = await req.text();
        ctx.body = text.trim() ? JSON.parse(text) ?? {} : {};
      } catch {
        fail('Data yang dikirim tidak valid.');
      }
      if (typeof ctx.body !== 'object' || Array.isArray(ctx.body)) fail('Data yang dikirim tidak valid.');
    }
    await loadUser(ctx);
    const data = await route!.h(ctx);
    return json(data, 200, ctx.setCookie ? { 'set-cookie': ctx.setCookie } : {});
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, ...e.extra }, e.status);
    console.error(e);
    return json({ error: 'Terjadi kesalahan di server. Coba lagi sebentar.' }, 500);
  }
}
