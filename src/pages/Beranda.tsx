import { useEffect, useState } from 'react';
import { get } from '../api';
import { useData } from '../data';
import { ErrorBox, EyeToggle, Loading } from '../components/ui';
import { InstallBanner } from '../install';
import { OWNER_LABEL, USER_LABEL, WALLET_TYPE_LABEL, type Owner } from '../../shared/logic';
import { rupiah } from '../money';
import { budgetState, type Budget } from './Anggaran';
import type { Wallet } from '../types';

const ICON = { tunai: '💵', bank: '🏦', ewallet: '📱' } as const;

/**
 * Beranda dibuat polos supaya aman dibuka di tempat umum: hanya dompet (nominal tersembunyi),
 * tombol cepat, dan peringatan pos tanpa angka. Ringkasan dan riwayat ada di Laporan/Transaksi.
 */
export default function Beranda() {
  const { today, version, openTx, me, wallets, loading, error, reload } = useData();
  const [budgets, setBudgets] = useState<Budget[] | null>(null);

  useEffect(() => {
    get(`/budgets?month=${today.slice(0, 7)}`)
      .then((d) => setBudgets(d.budgets))
      .catch(() => setBudgets([]));
  }, [today, version]);

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading) return <Loading />;

  const active = wallets.filter((w) => !w.archived);
  const total = active.reduce((s, w) => s + w.balance, 0);
  const over = (budgets ?? []).filter((b) => budgetState(b).pct >= 100).length;
  const warn = (budgets ?? []).filter((b) => {
    const p = budgetState(b).pct;
    return p >= 80 && p < 100;
  }).length;
  const groups = (['bersama', 'suami', 'istri'] as Owner[])
    .map((o) => ({ o, list: active.filter((w) => w.owner === o) }))
    .filter((g) => g.list.length);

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

      <div className="total-line">
        <span>Total semua dompet</span>
        <b className={total < 0 ? 'neg' : ''}>{rupiah(total)}</b>
      </div>

      <div className="quick">
        <button className="btn btn-primary" onClick={() => openTx()}>
          + Catat
        </button>
        <button className="btn" onClick={() => openTx(undefined, { kind: 'transfer' })} disabled={active.length < 2}>
          ⇄ Transfer
        </button>
      </div>

      {(over > 0 || warn > 0) && (
        <a href="#/anggaran" className="pos-alert">
          {over > 0 && <span>⛔ {over} pos lewat jatah</span>}
          {warn > 0 && <span>⚠️ {warn} pos hampir habis</span>}
          <b>›</b>
        </a>
      )}

      {active.length === 0 ? (
        <div className="state">
          <p>Belum ada dompet. Tambahkan tempat uang kalian, misalnya Tunai, BCA, atau GoPay.</p>
          <a className="btn btn-primary" href="#/dompet">
            + Tambah dompet
          </a>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.o}>
            <h2 className="group-title">{OWNER_LABEL[g.o]}</h2>
            <div className="wgrid">
              {g.list.map((w: Wallet) => (
                <a key={w.id} className="wcard" href={`#/transaksi?wallet=${w.id}`}>
                  <span className={'w-ic w-' + w.type} aria-hidden>
                    {ICON[w.type]}
                  </span>
                  <b className="wcard-name">{w.name}</b>
                  <small>{WALLET_TYPE_LABEL[w.type]}</small>
                  <strong className={w.balance < 0 ? 'neg' : ''}>{rupiah(w.balance)}</strong>
                </a>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
