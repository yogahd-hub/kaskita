import { useEffect, useState } from 'react';
import { get } from '../api';
import { useData } from '../data';
import { Chips, ErrorBox, EyeToggle, Loading, MonthPicker } from '../components/ui';
import { InstallBanner } from '../install';
import { TxRow } from '../components/TxRow';
import { OWNER_LABEL, USER_LABEL, WALLET_TYPE_LABEL, type Owner } from '../../shared/logic';
import { rupiah } from '../money';
import type { Tx, Wallet } from '../types';
import { BudgetRow, budgetState, type Budget } from './Anggaran';

type Filter = 'semua' | Owner;

export default function Beranda() {
  const { today, version, openTx, me } = useData();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [filter, setFilter] = useState<Filter>('semua');
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');

  const load = () => {
    setErr('');
    get(`/dashboard?month=${month}`)
      .then(setData)
      .catch((e) => setErr(e.message));
  };
  useEffect(load, [month, version]);

  if (err) return <ErrorBox error={err} onRetry={load} />;
  if (!data) return <Loading />;

  const owners: Owner[] = filter === 'semua' ? ['bersama', 'suami', 'istri'] : [filter];
  const masuk = owners.reduce((s, o) => s + data.summary[o].masuk, 0);
  const keluar = owners.reduce((s, o) => s + data.summary[o].keluar, 0);
  const wallets: Wallet[] = data.wallets.filter((w: Wallet) => filter === 'semua' || w.owner === filter);
  const total = wallets.reduce((s, w) => s + w.balance, 0);

  const catMap = new Map<number, { name: string; icon: string; total: number }>();
  for (const r of data.by_category as any[]) {
    if (!owners.includes(r.owner)) continue;
    const c = catMap.get(r.id) ?? { name: r.name, icon: r.icon, total: 0 };
    c.total += r.total;
    catMap.set(r.id, c);
  }
  const budgets: Budget[] = (data.budgets as Budget[]).filter((b) => owners.includes(b.owner));
  const unallocated = masuk - budgets.reduce((s2, b) => s2 + b.amount, 0);
  const alerts = budgets.filter((b) => budgetState(b).pct >= 80).sort((a, b) => budgetState(b).pct - budgetState(a).pct);
  const cats = [...catMap.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  const maxCat = cats[0]?.total || 1;

  return (
    <div className="page">
      <header className="hello">
        <div>
          <p className="muted">Halo,</p>
          <h1>{USER_LABEL[me]}</h1>
        </div>
        <div className="head-actions">
          <EyeToggle />
          <a href="#/lainnya" className="icon-btn gear" aria-label="Lainnya: kategori, PIN, riwayat, keluar">
            ⚙️
          </a>
        </div>
      </header>

      <InstallBanner />

      <div className="row-month">
        <MonthPicker month={month} onChange={setMonth} />
      </div>

      <Chips<Filter>
        small
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'semua', label: 'Semua' },
          { value: 'bersama', label: 'Bersama' },
          { value: 'suami', label: 'Suami' },
          { value: 'istri', label: 'Istri' },
        ]}
      />

      <section className="hero">
        <p>Total saldo {filter === 'semua' ? 'semua dompet' : OWNER_LABEL[filter].toLowerCase()}</p>
        <strong className={total < 0 ? 'neg' : ''}>{rupiah(total)}</strong>
        <div className="hero-row">
          <div>
            <span>Pemasukan</span>
            <b>{rupiah(masuk)}</b>
          </div>
          <div>
            <span>Pengeluaran</span>
            <b>{rupiah(keluar)}</b>
          </div>
          <div>
            <span>Selisih</span>
            <b>{(masuk - keluar > 0 ? '+' : '') + rupiah(masuk - keluar)}</b>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Dompet</h2>
          <a href="#/dompet" className="link">
            Kelola
          </a>
        </div>
        {wallets.length === 0 ? (
          <p className="muted">
            {data.wallets.length === 0 ? (
              <>
                Belum ada dompet. <a href="#/dompet">Tambah dompet pertama</a> untuk mulai mencatat.
              </>
            ) : (
              'Tidak ada dompet untuk pilihan ini.'
            )}
          </p>
        ) : (
          <ul className="wlist">
            {wallets.map((w) => (
              <li key={w.id}>
                <a href={`#/transaksi?wallet=${w.id}`}>
                  <span className={'w-ic w-' + w.type} aria-hidden>
                    {w.type === 'tunai' ? '💵' : w.type === 'bank' ? '🏦' : '📱'}
                  </span>
                  <span className="w-main">
                    <b>{w.name}</b>
                    <small>
                      {WALLET_TYPE_LABEL[w.type]} · {OWNER_LABEL[w.owner]}
                    </small>
                  </span>
                  <span className={'w-bal' + (w.balance < 0 ? ' neg' : '')}>{rupiah(w.balance)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {budgets.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Pos Anggaran</h2>
            <a href="#/anggaran" className="link">
              Semua pos
            </a>
          </div>
          <p className={'unalloc' + (unallocated < 0 ? ' neg' : '')}>
            Belum dianggarkan: <b>{rupiah(unallocated)}</b>
            {unallocated < 0 && ' (pos melebihi pemasukan)'}
          </p>
          {alerts.length === 0 ? (
            <p className="muted small">✓ Semua pos masih aman.</p>
          ) : (
            <div className="budgets">
              {alerts.map((b) => (
                <BudgetRow key={b.id} b={b} onClick={() => (location.hash = '#/anggaran')} />
              ))}
            </div>
          )}
        </section>
      )}

      {cats.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Pengeluaran terbesar</h2>
          </div>
          <ul className="bars">
            {cats.map((c) => (
              <li key={c.name}>
                <div className="bar-label">
                  <span>
                    {c.icon} {c.name}
                  </span>
                  <b>{rupiah(c.total)}</b>
                </div>
                <div className="bar">
                  <span style={{ width: `${Math.max(3, (c.total / maxCat) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Terakhir dicatat</h2>
          <a href="#/transaksi" className="link">
            Semua
          </a>
        </div>
        {data.recent.length === 0 ? (
          <p className="muted">Belum ada transaksi. Tekan tombol + untuk mencatat.</p>
        ) : (
          (data.recent as Tx[]).map((t) => <TxRow key={t.id} tx={t} onClick={() => openTx(t)} />)
        )}
      </section>
    </div>
  );
}
