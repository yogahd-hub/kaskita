import { useState } from 'react';
import { post, put } from '../api';
import { useData } from '../data';
import { Chips, ErrorBox, EyeToggle, Loading, MoneyInput, Sheet, toast } from '../components/ui';
import { OWNER_LABEL, WALLET_TYPE_LABEL, type Owner, type WalletType } from '../../shared/logic';
import { rupiah } from '../money';
import type { Wallet } from '../types';

const ICON: Record<WalletType, string> = { tunai: '💵', bank: '🏦', ewallet: '📱' };

export default function Dompet() {
  const { wallets, loading, error, reload } = useData();
  const [edit, setEdit] = useState<Wallet | 'new' | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  const active = wallets.filter((w) => !w.archived);
  const archived = wallets.filter((w) => w.archived);
  const total = active.reduce((s, w) => s + w.balance, 0);

  return (
    <div className="page">
      <header className="page-head">
        <h1>Dompet</h1>
        <div className="head-actions">
          <EyeToggle />
          <button className="btn btn-primary btn-sm" onClick={() => setEdit('new')}>
            + Dompet
          </button>
        </div>
      </header>

      <section className="hero hero-sm">
        <p>Total semua dompet</p>
        <strong className={total < 0 ? 'neg' : ''}>{rupiah(total)}</strong>
      </section>

      {active.length === 0 && (
        <div className="state">
          <p>Belum ada dompet. Tambahkan tempat uang kalian, misalnya Tunai, BCA, atau GoPay.</p>
        </div>
      )}

      {(['bersama', 'suami', 'istri'] as Owner[]).map((o) => {
        const list = active.filter((w) => w.owner === o);
        if (!list.length) return null;
        return (
          <section className="card" key={o}>
            <div className="card-head">
              <h2>{OWNER_LABEL[o]}</h2>
              <b>{rupiah(list.reduce((s, w) => s + w.balance, 0))}</b>
            </div>
            <ul className="wlist">
              {list.map((w) => (
                <li key={w.id}>
                  <button onClick={() => setEdit(w)}>
                    <span className={'w-ic w-' + w.type} aria-hidden>
                      {ICON[w.type]}
                    </span>
                    <span className="w-main">
                      <b>{w.name}</b>
                      <small>{WALLET_TYPE_LABEL[w.type]}</small>
                    </span>
                    <span className={'w-bal' + (w.balance < 0 ? ' neg' : '')}>{rupiah(w.balance)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {archived.length > 0 && (
        <section className="card">
          <button className="link" onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? 'Sembunyikan' : 'Lihat'} dompet diarsipkan ({archived.length})
          </button>
          {showArchived && (
            <ul className="wlist">
              {archived.map((w) => (
                <li key={w.id}>
                  <button onClick={() => setEdit(w)}>
                    <span className="w-ic" aria-hidden>
                      🗄️
                    </span>
                    <span className="w-main">
                      <b>{w.name}</b>
                      <small>Diarsipkan</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {edit && <WalletForm wallet={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function WalletForm({ wallet, onClose }: { wallet?: Wallet; onClose: () => void }) {
  const { reload, me, openTx } = useData();
  const [name, setName] = useState(wallet?.name ?? '');
  const [type, setType] = useState<WalletType>(wallet?.type ?? 'tunai');
  const [owner, setOwner] = useState<Owner>(wallet?.owner ?? me);
  const [opening, setOpening] = useState<number | null>(wallet?.opening_balance ?? null);
  const [actual, setActual] = useState<number | null>(null);
  const [mode, setMode] = useState<'edit' | 'adjust'>('edit');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>, msg: string) {
    setErr('');
    setBusy(true);
    try {
      await fn();
      toast(msg);
      await reload();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const save = () =>
    run(
      () =>
        wallet
          ? put('/wallets/' + wallet.id, { name, type, owner, opening_balance: opening ?? 0 })
          : post('/wallets', { name, type, owner, opening_balance: opening ?? 0 }),
      wallet ? 'Dompet diperbarui' : 'Dompet ditambahkan',
    );

  if (wallet && mode === 'adjust') {
    const diff = actual === null ? null : actual - wallet.balance;
    return (
      <Sheet title={'Sesuaikan saldo ' + wallet.name} onClose={onClose}>
        <div className="kv">
          <span>Saldo di aplikasi</span>
          <b>{rupiah(wallet.balance)}</b>
        </div>
        <label className="field">
          <span>Saldo sebenarnya sekarang</span>
          <MoneyInput value={actual} onChange={setActual} autoFocus big />
        </label>
        {diff !== null && diff !== 0 && (
          <p className="hint">
            Selisih <b>{(diff > 0 ? '+' : '') + rupiah(diff)}</b> akan dicatat sebagai Penyesuaian Saldo dan tidak masuk laporan
            pengeluaran.
          </p>
        )}
        {err && <p className="form-err">{err}</p>}
        <div className="row-2">
          <button className="btn" onClick={() => setMode('edit')}>
            Kembali
          </button>
          <button
            className="btn btn-primary"
            disabled={busy || actual === null}
            onClick={() => run(() => post(`/wallets/${wallet.id}/adjust`, { actual_balance: actual }), 'Saldo disesuaikan')}
          >
            Sesuaikan
          </button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={wallet ? 'Ubah dompet' : 'Tambah dompet'} onClose={onClose}>
      {wallet && !wallet.archived && (
        <div className="wallet-sum">
          <span>Saldo sekarang</span>
          <strong className={wallet.balance < 0 ? 'neg' : ''}>{rupiah(wallet.balance)}</strong>
          <div className="row-3">
            <button
              className="btn btn-sm"
              onClick={() => {
                onClose();
                openTx(undefined, { kind: 'transfer', wallet_id: wallet.id });
              }}
            >
              ⇄ Transfer
            </button>
            <button className="btn btn-sm" onClick={() => setMode('adjust')}>
              ⚖️ Sesuaikan
            </button>
            <a className="btn btn-sm" href={`#/transaksi?wallet=${wallet.id}`} onClick={onClose}>
              🧾 Riwayat
            </a>
          </div>
        </div>
      )}
      <label className="field">
        <span>Nama dompet</span>
        <input value={name} maxLength={40} placeholder="mis. BCA, GoPay Istri, Cash Suami" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="field">
        <span>Jenis</span>
        <Chips<WalletType>
          small
          value={type}
          onChange={setType}
          options={(['tunai', 'bank', 'ewallet'] as WalletType[]).map((t) => ({ value: t, label: ICON[t] + ' ' + WALLET_TYPE_LABEL[t] }))}
        />
      </div>
      <div className="field">
        <span>Milik</span>
        <Chips<Owner>
          small
          value={owner}
          onChange={setOwner}
          options={[
            { value: 'bersama', label: 'Bersama' },
            { value: 'suami', label: 'Suami' },
            { value: 'istri', label: 'Istri' },
          ]}
        />
      </div>
      <label className="field">
        <span>Saldo awal</span>
        <MoneyInput value={opening} onChange={setOpening} />
        <small className="hint">
          {wallet
            ? 'Mengubah saldo awal ikut mengubah saldo sekarang. Kalau saldo hanya perlu dicocokkan, pakai Sesuaikan saldo.'
            : 'Isi saldo yang ada di dompet ini sekarang.'}
        </small>
      </label>
      {err && (
        <p className="form-err" role="alert">
          {err}
        </p>
      )}
      <button className="btn btn-primary btn-block" disabled={busy} onClick={save}>
        {busy ? 'Menyimpan…' : 'Simpan'}
      </button>
      {wallet && (
        <button
          className={'btn btn-block mt ' + (wallet.archived ? '' : 'btn-danger-ghost')}
          disabled={busy}
          onClick={() =>
            run(() => put('/wallets/' + wallet.id, { archived: !wallet.archived }), wallet.archived ? 'Dompet aktif lagi' : 'Dompet diarsipkan')
          }
        >
          {wallet.archived ? 'Aktifkan lagi' : 'Arsipkan dompet'}
        </button>
      )}
      {wallet && !wallet.archived && <p className="hint">Dompet hanya bisa diarsipkan kalau saldonya Rp0. Riwayat transaksinya tetap tersimpan.</p>}
    </Sheet>
  );
}
