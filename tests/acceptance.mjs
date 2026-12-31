// Uji API end-to-end. Jalankan server dulu: npm run build && npm run dev:api (database lokal kosong).
// Lalu: BASE=http://127.0.0.1:8788 node tests/acceptance.mjs
const BASE = process.env.BASE || 'http://127.0.0.1:8788';
let pass = 0;
const jar = { suami: '', istri: '' };

function check(cond, msg) {
  if (!cond) {
    console.error('✗ GAGAL:', msg);
    process.exit(1);
  }
  pass++;
  console.log('✓', msg);
}

async function api(who, method, path, body, extraHeaders = {}) {
  const headers = { 'content-type': 'application/json', ...extraHeaders };
  if (who && jar[who]) headers.cookie = jar[who];
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const sc = res.headers.get('set-cookie');
  if (who && sc) jar[who] = sc.split(';')[0];
  let data = {};
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data };
}

const s0 = await api(null, 'GET', '/api/status');
check(s0.status === 200 && s0.data.setup_needed === true, 'status awal: perlu pengaturan');

check((await api(null, 'POST', '/api/setup', { pin_suami: '12a4', pin_istri: '5678' })).status === 400, 'setup menolak PIN bukan angka');
check((await api(null, 'POST', '/api/setup', { pin_suami: '1234', pin_istri: '5678' })).status === 200, 'setup PIN berhasil');
check((await api(null, 'POST', '/api/setup', { pin_suami: '0000', pin_istri: '0000' })).status === 409, 'setup kedua ditolak');

check((await api('suami', 'GET', '/api/wallets')).status === 401, 'tanpa masuk ditolak');
const bad = await api('suami', 'POST', '/api/login', { user: 'suami', pin: '9999' });
check(bad.status === 401 && bad.data.remaining === 4, 'PIN salah: sisa 4 percobaan');
check((await api('suami', 'POST', '/api/login', { user: 'suami', pin: '1234' })).status === 200, 'Suami masuk');
check((await api('istri', 'POST', '/api/login', { user: 'istri', pin: '5678' })).status === 200, 'Istri masuk');

// Kunci setelah 5 kali salah (pakai sesi terpisah)
for (let i = 0; i < 4; i++) await api(null, 'POST', '/api/login', { user: 'istri', pin: '0000' });
const lock = await api(null, 'POST', '/api/login', { user: 'istri', pin: '0000' });
check(lock.status === 429 && lock.data.locked_seconds > 0, 'Istri terkunci setelah 5 kali salah');
check((await api(null, 'POST', '/api/login', { user: 'istri', pin: '5678' })).status === 429, 'PIN benar pun ditolak saat terkunci');
check((await api('istri', 'GET', '/api/wallets')).status === 200, 'sesi Istri yang sudah masuk tetap jalan');

// Lintas situs ditolak
check(
  (await api('suami', 'POST', '/api/wallets', { name: 'X', type: 'tunai', owner: 'suami' }, { origin: 'https://jahat.example' })).status === 403,
  'permintaan lintas situs ditolak',
);

// Dompet
const w1 = await api('suami', 'POST', '/api/wallets', { name: 'BCA Bersama', type: 'bank', owner: 'bersama', opening_balance: 5_000_000 });
const w2 = await api('suami', 'POST', '/api/wallets', { name: 'Cash Suami', type: 'tunai', owner: 'suami', opening_balance: 300_000 });
const w3 = await api('istri', 'POST', '/api/wallets', { name: 'GoPay Istri', type: 'ewallet', owner: 'istri', opening_balance: 0 });
check(w1.status === 200 && w2.status === 200 && w3.status === 200, 'tambah 3 dompet');
check((await api('suami', 'POST', '/api/wallets', { name: 'bca bersama', type: 'bank', owner: 'bersama' })).status === 400, 'nama dompet kembar ditolak');
check((await api('suami', 'POST', '/api/wallets', { name: 'Minus', type: 'bank', owner: 'bersama', opening_balance: -5 })).status === 400, 'saldo awal minus ditolak');
const [W1, W2, W3] = [w1.data.id, w2.data.id, w3.data.id];

const cats = (await api('suami', 'GET', '/api/categories')).data.categories;
const cat = (k) => cats.find((c) => c.system_key === k).id;
check(cats.length >= 16, 'kategori bawaan tersedia');

const month = (await api(null, 'GET', '/api/status')).data.today.slice(0, 7);
const today = `${month}-01`;

check((await api('suami', 'POST', '/api/transactions', { kind: 'masuk', amount: 8_000_000, date: today, category_id: cat('gaji'), wallet_id: W1, owner: 'bersama' })).status === 200, 'catat gaji');
check((await api('istri', 'POST', '/api/transactions', { kind: 'keluar', amount: 25_000, date: today, category_id: cat('makan'), wallet_id: W1, owner: 'bersama', note: 'Bakso' })).status === 200, 'catat makan');
check((await api('suami', 'POST', '/api/transactions', { kind: 'transfer', amount: 1_000_000, date: today, category_id: cat('nafkah'), wallet_id: W2, to_wallet_id: W3 })).status === 200, 'catat nafkah (transfer)');
check((await api('suami', 'POST', '/api/transactions', { kind: 'keluar', amount: 25_000, date: today, category_id: cat('gaji'), wallet_id: W1 })).status === 400, 'kategori tidak cocok ditolak');
check((await api('suami', 'POST', '/api/transactions', { kind: 'transfer', amount: 1, date: today, category_id: cat('pindah'), wallet_id: W1, to_wallet_id: W1 })).status === 400, 'transfer ke dompet sama ditolak');
check((await api('suami', 'POST', '/api/transactions', { kind: 'keluar', amount: 0, date: today, category_id: cat('makan'), wallet_id: W1 })).status === 400, 'nominal 0 ditolak');
check((await api('suami', 'POST', '/api/transactions', { kind: 'keluar', amount: 10.5, date: today, category_id: cat('makan'), wallet_id: W1 })).status === 400, 'nominal pecahan ditolak');
check((await api('suami', 'POST', '/api/transactions', { kind: 'keluar', amount: 10, date: '2026-02-30', category_id: cat('makan'), wallet_id: W1 })).status === 400, 'tanggal tidak ada di kalender ditolak');

let wallets = (await api('suami', 'GET', '/api/wallets')).data.wallets;
const bal = (id) => wallets.find((w) => w.id === id).balance;
check(bal(W1) === 5_000_000 + 8_000_000 - 25_000, 'saldo BCA benar');
check(bal(W2) === 300_000 - 1_000_000, 'saldo Cash Suami benar (boleh minus bila terlewat dicatat)');
check(bal(W3) === 1_000_000, 'saldo GoPay Istri bertambah dari nafkah');

// Penyesuaian saldo
const adj = await api('suami', 'POST', `/api/wallets/${W2}/adjust`, { actual_balance: 50_000 });
check(adj.status === 200 && adj.data.diff === 50_000 - (300_000 - 1_000_000), 'penyesuaian mencatat selisih');
check((await api('suami', 'POST', `/api/wallets/${W2}/adjust`, { actual_balance: 50_000 })).status === 400, 'penyesuaian saldo sama ditolak');
wallets = (await api('suami', 'GET', '/api/wallets')).data.wallets;
check(bal(W2) === 50_000, 'saldo Cash Suami = saldo sebenarnya');

// Beranda: transfer & penyesuaian tidak dihitung pemasukan/pengeluaran
const dash = (await api('istri', 'GET', `/api/dashboard?month=${month}`)).data;
check(dash.summary.bersama.masuk === 8_000_000 && dash.summary.bersama.keluar === 25_000, 'ringkasan bersama benar');
check(dash.summary.suami.keluar === 0 && dash.summary.istri.masuk === 0, 'nafkah & penyesuaian tidak masuk ringkasan');

// Ubah & hapus oleh pasangan
const list = (await api('istri', 'GET', `/api/transactions?month=${month}`)).data.transactions;
const makan = list.find((t) => t.note === 'Bakso');
check((await api('suami', 'PUT', `/api/transactions/${makan.id}`, { ...makan, amount: 30_000 })).status === 200, 'Suami mengubah catatan Istri');
const after = (await api('istri', 'GET', `/api/transactions?month=${month}`)).data.transactions.find((t) => t.id === makan.id);
check(after.amount === 30_000 && after.created_by === 'istri' && after.updated_by === 'suami', 'tercatat siapa input & siapa ubah');
const pen = list.find((t) => t.kind === 'penyesuaian');
check((await api('suami', 'PUT', `/api/transactions/${pen.id}`, { ...pen, kind: 'keluar' })).status === 400, 'penyesuaian tidak bisa diubah');
check((await api('istri', 'DELETE', `/api/transactions/${makan.id}`)).status === 200, 'hapus transaksi');
wallets = (await api('suami', 'GET', '/api/wallets')).data.wallets;
check(bal(W1) === 13_000_000, 'saldo kembali setelah hapus');

// Filter
const own = (await api('suami', 'GET', `/api/transactions?month=${month}&owner=suami`)).data.transactions;
check(own.every((t) => t.owner === 'suami') && own.length === 2, 'filter Pribadi Suami');

// Arsip dompet
check((await api('suami', 'PUT', `/api/wallets/${W3}`, { archived: true })).status === 400, 'dompet bersaldo tidak bisa diarsipkan');
await api('istri', 'POST', `/api/wallets/${W3}/adjust`, { actual_balance: 0 });
check((await api('suami', 'PUT', `/api/wallets/${W3}`, { archived: true })).status === 200, 'dompet saldo 0 bisa diarsipkan');
check((await api('suami', 'POST', '/api/transactions', { kind: 'keluar', amount: 5, date: today, category_id: cat('makan'), wallet_id: W3 })).status === 400, 'dompet arsip tidak bisa dipakai');

// Kategori baru
check((await api('istri', 'POST', '/api/categories', { name: 'Skincare', kind: 'keluar', icon: '🧴' })).status === 200, 'tambah kategori');
check((await api('istri', 'POST', '/api/categories', { name: 'skincare', kind: 'keluar' })).status === 400, 'kategori kembar ditolak');

// Ganti PIN: sesi lama keluar
const oldCookie = jar.suami;
check((await api('suami', 'POST', '/api/pin', { old_pin: '0000', new_pin: '4321' })).status === 401, 'PIN lama salah ditolak');
check((await api('suami', 'POST', '/api/pin', { old_pin: '1234', new_pin: '4321' })).status === 200, 'ganti PIN');
const stale = await fetch(BASE + '/api/wallets', { headers: { cookie: oldCookie } });
check(stale.status === 401, 'sesi lama keluar setelah ganti PIN');
check((await api('suami', 'GET', '/api/wallets')).status === 200, 'sesi baru tetap masuk');

// Reset PIN pasangan membuka kunci
check((await api('suami', 'POST', '/api/pin/reset', { user: 'istri', new_pin: '1111' })).status === 200, 'Suami atur ulang PIN Istri');
check((await api(null, 'POST', '/api/login', { user: 'istri', pin: '1111' })).status === 200, 'Istri masuk dengan PIN baru');

const aud = (await api('suami', 'GET', '/api/audit')).data.audit;
check(aud.some((a) => a.action === 'reset_pin') && aud.some((a) => a.action === 'penyesuaian'), 'riwayat tercatat');

// Pos Anggaran
const pm = month;
check((await api('suami', 'PUT', '/api/budgets', { month: pm, category_id: cat('makan'), owner: 'bersama', amount: 1_500_000 })).status === 200, 'atur pos makan');
check((await api('suami', 'PUT', '/api/budgets', { month: pm, category_id: cat('gaji'), owner: 'bersama', amount: 5 })).status === 400, 'pos untuk kategori pemasukan ditolak');
check((await api('suami', 'PUT', '/api/budgets', { month: pm, category_id: cat('makan'), owner: 'bersama', amount: 2_000_000 })).status === 200, 'ubah jatah pos (tanpa duplikat)');
await api('suami', 'POST', '/api/transactions', { kind: 'keluar', amount: 400_000, date: today, category_id: cat('makan'), wallet_id: W1, owner: 'bersama' });
await api('suami', 'POST', '/api/transactions', { kind: 'keluar', amount: 99_000, date: today, category_id: cat('makan'), wallet_id: W2, owner: 'suami' });
const bud = (await api('suami', 'GET', `/api/budgets?month=${pm}`)).data;
check(bud.budgets.length === 1 && bud.budgets[0].amount === 2_000_000 && bud.budgets[0].spent === 400_000, 'pos menghitung terpakai sesuai pemilik');
check(bud.income.bersama === 8_000_000, 'pemasukan untuk Belum dianggarkan');
const next = (() => { const [y, m] = pm.split('-').map(Number); const d = new Date(Date.UTC(y, m, 1)); return d.toISOString().slice(0, 7); })();
const cp = await api('suami', 'POST', '/api/budgets/copy', { month: next });
check(cp.status === 200 && cp.data.copied === 1, 'salin pos ke bulan berikutnya');
check((await api('suami', 'POST', '/api/budgets/copy', { month: next })).status === 400, 'salin ulang tidak membuat duplikat');
check((await api('suami', 'PUT', '/api/budgets', { month: next, category_id: cat('makan'), owner: 'bersama', amount: 0 })).status === 200, 'jatah 0 = hapus pos');
const dash2 = (await api('suami', 'GET', `/api/dashboard?month=${pm}`)).data;
check(dash2.budgets.length === 1, 'beranda membawa data pos');

// Laporan
const rep = (await api('suami', 'GET', `/api/report?month=${pm}`)).data;
check(rep.trend.length === 6 && rep.trend[5].month === pm && rep.trend[5].masuk === 8_000_000, 'tren 6 bulan');
const mk = rep.categories.find((c) => c.name === 'Makan');
check(mk && mk.total === 499_000, 'laporan per kategori');
const repS = (await api('suami', 'GET', `/api/report?month=${pm}&owner=suami`)).data;
check(repS.categories.find((c) => c.name === 'Makan').total === 99_000 && repS.trend[5].masuk === 0, 'laporan filter Suami');

// AI tanpa server AI: gagal dengan pesan jelas dan tidak memakan kuota
const ai = await api('suami', 'POST', '/api/ai/parse', { text: 'bakso 25rb pakai bca' });
check(ai.status === 503 && ai.data.error, 'AI gagal ditangani dengan pesan jelas');
const ast = (await api('suami', 'GET', '/api/ai/status')).data;
check(ast.remaining === ast.limit, 'kegagalan AI tidak memakan kuota');

// Buka kunci otomatis
check((await api('suami', 'POST', '/api/unlock', { pin: '0000' })).status === 401, 'buka kunci: PIN salah ditolak');
check((await api('suami', 'POST', '/api/unlock', { pin: '4321' })).status === 200, 'buka kunci: PIN benar');
check((await api(null, 'POST', '/api/unlock', { pin: '4321' })).status === 401, 'buka kunci tanpa sesi ditolak');
check((await api('suami', 'GET', '/api/wallets')).status === 200, 'sesi tetap jalan setelah buka kunci');

check((await api('suami', 'POST', '/api/logout')).status === 200, 'keluar');
check((await api('suami', 'GET', '/api/wallets')).status === 401, 'setelah keluar ditolak');

console.log(`\nSemua ${pass} uji lulus.`);
