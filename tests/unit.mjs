// Uji rumus bersama. Jalankan: node tests/unit.mjs (butuh Node 22.6+ untuk impor .ts)
import assert from 'node:assert/strict';
const L = await import('../shared/logic.ts');

assert.equal(L.rupiah(1250000), 'Rp1.250.000');
assert.equal(L.rupiah(-5000), '-Rp5.000');
assert.equal(L.rupiah(0), 'Rp0');
assert.equal(L.parseRupiah('Rp 1.250.000'), 1250000);
assert.equal(L.parseRupiah(''), null);
assert.equal(L.isValidDate('2028-02-29'), true);
assert.equal(L.isValidDate('2026-02-29'), false);
assert.equal(L.isValidDate('2026-13-01'), false);
assert.deepEqual(L.monthRange('2026-02'), { start: '2026-02-01', end: '2026-02-28' });
assert.deepEqual(L.monthRange('2026-12'), { start: '2026-12-01', end: '2026-12-31' });
assert.equal(L.shiftMonth('2026-01', -1), '2025-12');
assert.equal(L.shiftMonth('2026-12', 1), '2027-01');
// 23:30 UTC = 06:30 WIB keesokan harinya
assert.equal(L.todayWIB(new Date('2026-12-18T23:30:00Z')), '2026-12-19');
assert.equal(L.todayWIB(new Date('2026-12-18T16:59:00Z')), '2026-12-18');
assert.equal(L.dateLabel('2026-12-19'), 'Sabtu, 19 Desember 2026');
const tr = { kind: 'transfer', amount: 100, wallet_id: 1, to_wallet_id: 2 };
assert.equal(L.walletEffect(tr, 1), -100);
assert.equal(L.walletEffect(tr, 2), 100);
assert.equal(L.walletEffect({ kind: 'penyesuaian', amount: -50, wallet_id: 3, to_wallet_id: null }, 3), -50);
assert.equal(L.amountFromText('bakso 25rb pakai gopay'), 25000);
assert.equal(L.amountFromText('bensin 1,5jt'), 1500000);
assert.equal(L.amountFromText('gaji 8 juta'), 8000000);
assert.equal(L.amountFromText('Rp 25.000 makan'), 25000);
assert.equal(L.amountFromText('pulsa 50k'), 50000);
assert.equal(L.amountFromText('token listrik 1.000.000'), 1000000);
assert.equal(L.amountFromText('tidak ada angka'), null);
console.log('✓ Semua uji rumus lulus.');
