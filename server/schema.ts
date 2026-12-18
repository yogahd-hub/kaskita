// Skema database D1. Semua statement aman diulang (idempoten).
// Aturan: JANGAN pakai ALTER TABLE. Perubahan skema berikutnya dibuat dengan tabel baru
// atau UPDATE yang aman diulang, lalu naikkan SCHEMA_VERSION.

export const SCHEMA_VERSION = 2;

export const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,

  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY CHECK (id IN ('suami','istri')),
    name TEXT NOT NULL,
    pin_hash TEXT NOT NULL,
    pin_salt TEXT NOT NULL,
    failed INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,

  `CREATE TABLE IF NOT EXISTS wallets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('tunai','bank','ewallet')),
    owner TEXT NOT NULL CHECK (owner IN ('suami','istri','bersama')),
    opening_balance INTEGER NOT NULL DEFAULT 0,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    created_by TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    updated_by TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('masuk','keluar','transfer')),
    icon TEXT NOT NULL DEFAULT '•',
    system_key TEXT UNIQUE,
    sort INTEGER NOT NULL DEFAULT 100,
    archived INTEGER NOT NULL DEFAULT 0
  )`,

  `CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('masuk','keluar','transfer','penyesuaian')),
    amount INTEGER NOT NULL,
    category_id INTEGER,
    wallet_id INTEGER NOT NULL,
    to_wallet_id INTEGER,
    owner TEXT NOT NULL CHECK (owner IN ('suami','istri','bersama')),
    note TEXT NOT NULL DEFAULT '',
    deleted INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    created_by TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    updated_by TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(deleted, date)`,
  `CREATE INDEX IF NOT EXISTS idx_tx_wallet ON transactions(wallet_id)`,
  `CREATE INDEX IF NOT EXISTS idx_tx_to_wallet ON transactions(to_wallet_id)`,

  `CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id INTEGER,
    detail TEXT NOT NULL DEFAULT '{}'
  )`,
  `CREATE INDEX IF NOT EXISTS idx_audit_at ON audit(at)`,

  // v2: Pos Anggaran, cache AI, pemakaian AI harian
  `CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    month TEXT NOT NULL,
    category_id INTEGER NOT NULL,
    owner TEXT NOT NULL CHECK (owner IN ('suami','istri','bersama')),
    amount INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    updated_by TEXT NOT NULL,
    UNIQUE (month, category_id, owner)
  )`,
  `CREATE TABLE IF NOT EXISTS ai_cache (key TEXT PRIMARY KEY, text TEXT NOT NULL, created_at INTEGER NOT NULL, created_by TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ai_usage (day TEXT PRIMARY KEY, count INTEGER NOT NULL)`,

  // Kategori bawaan. system_key mencegah duplikat saat statement diulang.
  ...(
    [
      // [system_key, nama, jenis, ikon, urutan]
      ['makan', 'Makan', 'keluar', '🍚', 10],
      ['dapur', 'Belanja Dapur', 'keluar', '🧺', 20],
      ['rumah', 'Belanja Rumah', 'keluar', '🏠', 30],
      ['transport', 'Bensin & Transportasi', 'keluar', '⛽', 40],
      ['listrik', 'Air & Listrik', 'keluar', '💡', 50],
      ['internet', 'Wifi & Kuota', 'keluar', '📶', 60],
      ['kesehatan', 'Kesehatan', 'keluar', '💊', 70],
      ['anak', 'Anak', 'keluar', '🧸', 80],
      ['sedekah', 'Sedekah & Infak', 'keluar', '🤲', 90],
      ['hiburan', 'Hiburan', 'keluar', '🎉', 100],
      ['keluar_lain', 'Pengeluaran Lain', 'keluar', '•', 990],
      ['gaji', 'Gaji', 'masuk', '💼', 10],
      ['masuk_lain', 'Pemasukan Lain', 'masuk', '➕', 990],
      ['pindah', 'Pindah Dompet', 'transfer', '🔁', 10],
      ['nafkah', 'Nafkah', 'transfer', '🤝', 20],
      ['tabungan', 'Tabungan', 'transfer', '🐷', 30],
    ] as const
  ).map(
    ([key, name, kind, icon, sort]) =>
      `INSERT OR IGNORE INTO categories (system_key, name, kind, icon, sort) VALUES ('${key}', '${name}', '${kind}', '${icon}', ${sort})`,
  ),

  `INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', '${SCHEMA_VERSION}')`,
];
