import { useEffect, useState } from 'react';
import { get } from '../api';
import { useData } from '../data';
import { Chips, ErrorBox, Loading, MonthPicker } from '../components/ui';
import { TxRow } from '../components/TxRow';
import { dateLabel, type Owner, type TxKind } from '../../shared/logic';
import { rupiah } from '../money';
import type { Tx } from '../types';

type OwnerF = 'semua' | Owner;
type KindF = 'semua' | TxKind;

export default function Transaksi({ query }: { query: URLSearchParams }) {
  const { today, version, openTx, wallets } = useData();
  const walletId = Number(query.get('wallet')) || 0;
  const [month, setMonth] = useState(today.slice(0, 7));
  const [owner, setOwner] = useState<OwnerF>('semua');
  const [kind, setKind] = useState<KindF>('semua');
  const [list, setList] = useState<Tx[] | null>(null);
  const [err, setErr] = useState('');

  const load = () => {
    setErr('');
    const p = new URLSearchParams({ month });
    if (owner !== 'semua') p.set('owner', owner);
    if (kind !== 'semua') p.set('kind', kind);
    if (walletId) p.set('wallet_id', String(walletId));
    get(`/transactions?${p}`)
      .then((d) => setList(d.transactions))
      .catch((e) => setErr(e.message));
  };
  useEffect(load, [month, owner, kind, walletId, version]);

  const wallet = wallets.find((w) => w.id === walletId);

  const groups: { date: string; items: Tx[]; net: number }[] = [];
  let masuk = 0;
  let keluar = 0;
  for (const t of list ?? []) {
    let g = groups[groups.length - 1];
    if (!g || g.date !== t.date) groups.push((g = { date: t.date, items: [], net: 0 }));
    g.items.push(t);
    if (t.kind === 'masuk') (g.net += t.amount), (masuk += t.amount);
    if (t.kind === 'keluar') (g.net -= t.amount), (keluar += t.amount);
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Transaksi</h1>
        <MonthPicker month={month} onChange={setMonth} />
      </header>

      {wallet && (
        <div className="filter-pill">
          Dompet: <b>{wallet.name}</b> · saldo {rupiah(wallet.balance)}
          <a href="#/transaksi" aria-label="Hapus filter dompet">
            ✕
          </a>
        </div>
      )}

      <Chips<OwnerF>
        small
        value={owner}
        onChange={setOwner}
        options={[
          { value: 'semua', label: 'Semua' },
          { value: 'bersama', label: 'Bersama' },
          { value: 'suami', label: 'Suami' },
          { value: 'istri', label: 'Istri' },
        ]}
      />
      <Chips<KindF>
        small
        value={kind}
        onChange={setKind}
        options={[
          { value: 'semua', label: 'Semua jenis' },
          { value: 'keluar', label: 'Keluar' },
          { value: 'masuk', label: 'Masuk' },
          { value: 'transfer', label: 'Transfer' },
          { value: 'penyesuaian', label: 'Penyesuaian' },
        ]}
      />

      {err ? (
        <ErrorBox error={err} onRetry={load} />
      ) : !list ? (
        <Loading />
      ) : list.length === 0 ? (
        <div className="state">
          <p>Belum ada transaksi di bulan ini.</p>
          <button className="btn btn-primary" onClick={() => openTx()}>
            + Catat transaksi
          </button>
        </div>
      ) : (
        <>
          <div className="sumrow">
            <span>
              Masuk <b className="pos">{rupiah(masuk)}</b>
            </span>
            <span>
              Keluar <b className="neg">{rupiah(keluar)}</b>
            </span>
          </div>
          {groups.map((g) => (
            <section className="card day" key={g.date}>
              <div className="day-head">
                <span>{g.date === today ? 'Hari ini' : dateLabel(g.date)}</span>
                {g.net !== 0 && <b className={g.net < 0 ? 'neg' : 'pos'}>{(g.net > 0 ? '+' : '−') + rupiah(Math.abs(g.net))}</b>}
              </div>
              {g.items.map((t) => (
                <TxRow key={t.id} tx={t} walletFocus={walletId || undefined} onClick={() => openTx(t)} />
              ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}
