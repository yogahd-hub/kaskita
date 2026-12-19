import { useMemo, useState } from 'react';
import { del, post, put, store } from '../api';
import { useData, type TxPreset } from '../data';
import { Chips, MoneyInput, Sheet, toast } from './ui';
import { USER_LABEL, dateLabel, type Owner } from '../../shared/logic';
import { rupiah } from '../money';
import type { Tx } from '../types';

type Kind = 'keluar' | 'masuk' | 'transfer';
const OWNER_SHORT: Record<Owner, string> = { bersama: 'Bersama', suami: 'Suami', istri: 'Istri' };

export function TxForm({ tx, preset, onClose }: { tx?: Tx; preset?: TxPreset; onClose: () => void }) {
  const { wallets, categories, today, reload, me, ai } = useData();
  const active = wallets.filter((w) => !w.archived || w.id === tx?.wallet_id || w.id === tx?.to_wallet_id);
  const editing = !!tx;

  const lastWallet = Number(store.get('last_wallet_' + me)) || 0;
  const defWallet =
    active.find((w) => w.id === preset?.wallet_id && !w.archived) ??
    active.find((w) => w.id === lastWallet && !w.archived) ??
    active.find((w) => !w.archived);

  const initKind: Kind = (tx?.kind as Kind) ?? preset?.kind ?? 'keluar';
  const [kind, setKind] = useState<Kind>(initKind);
  const [amount, setAmount] = useState<number | null>(tx?.amount ?? null);
  const [categoryId, setCategoryId] = useState<number | null>(
    tx?.category_id ?? (initKind === 'transfer' ? categories.find((c) => c.system_key === 'pindah')?.id ?? null : null),
  );
  const [aiText, setAiText] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiInfo, setAiInfo] = useState('');
  const [walletId, setWalletId] = useState<number | null>(tx?.wallet_id ?? defWallet?.id ?? null);
  const [toWalletId, setToWalletId] = useState<number | null>(tx?.to_wallet_id ?? null);
  const [owner, setOwner] = useState<Owner>(tx?.owner ?? defWallet?.owner ?? 'bersama');
  const [ownerTouched, setOwnerTouched] = useState(editing);
  const [date, setDate] = useState(tx?.date ?? today);
  const [note, setNote] = useState(tx?.note ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  const cats = useMemo(
    () => categories.filter((c) => c.kind === kind && (!c.archived || c.id === tx?.category_id)),
    [categories, kind, tx],
  );

  function pickKind(k: Kind) {
    setKind(k);
    setErr('');
    const first = categories.find((c) => c.kind === k && !c.archived && (k !== 'transfer' || c.system_key === 'pindah'));
    setCategoryId(k === 'transfer' ? first?.id ?? null : null);
  }

  function pickWallet(id: number) {
    setWalletId(id);
    const w = wallets.find((x) => x.id === id);
    if (w && !ownerTouched) setOwner(w.owner);
  }

  if (wallets.filter((w) => !w.archived).length === 0 && !editing)
    return (
      <Sheet title="Catat transaksi" onClose={onClose}>
        <p className="muted">Belum ada dompet. Tambahkan dompet dulu (misalnya Tunai, BCA, atau GoPay) di menu Dompet.</p>
        <a className="btn btn-primary btn-block" href="#/dompet" onClick={onClose}>
          Ke menu Dompet
        </a>
      </Sheet>
    );

  async function fillWithAi() {
    if (!aiText.trim()) return;
    setErr('');
    setAiInfo('');
    setAiBusy(true);
    try {
      const { result: r, remaining } = await post('/ai/parse', { text: aiText });
      setKind(r.kind);
      if (r.amount) setAmount(r.amount);
      setCategoryId(r.category_id ?? (r.kind === 'transfer' ? categories.find((c) => c.system_key === 'pindah')?.id ?? null : null));
      if (r.wallet_id) setWalletId(r.wallet_id);
      setToWalletId(r.to_wallet_id);
      if (r.owner) {
        setOwner(r.owner);
        setOwnerTouched(true);
      }
      if (r.date) setDate(r.date);
      if (r.note) setNote(r.note);
      const missing = [!r.amount && 'nominal', !r.category_id && 'kategori', !r.wallet_id && 'dompet'].filter(Boolean);
      setAiInfo(
        (missing.length ? `Cek lagi: ${missing.join(', ')} belum terisi. ` : 'Terisi ✓ Cek dulu sebelum simpan. ') + `Sisa AI hari ini: ${remaining}.`,
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setAiBusy(false);
    }
  }

  async function save() {
    setErr('');
    if (!amount) return setErr('Isi nominalnya dulu.');
    if (!categoryId) return setErr('Pilih kategorinya.');
    if (!walletId) return setErr('Pilih dompetnya.');
    if (kind === 'transfer' && !toWalletId) return setErr('Pilih dompet tujuan.');
    setBusy(true);
    const body = {
      kind,
      amount,
      category_id: categoryId,
      wallet_id: walletId,
      to_wallet_id: kind === 'transfer' ? toWalletId : null,
      owner,
      date,
      note,
    };
    try {
      if (editing) await put('/transactions/' + tx!.id, body);
      else await post('/transactions', body);
      store.set('last_wallet_' + me, String(walletId));
      toast(editing ? 'Perubahan disimpan' : 'Tercatat ✓');
      await reload();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await del('/transactions/' + tx!.id);
      toast('Transaksi dihapus');
      await reload();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  if (tx?.kind === 'penyesuaian')
    return (
      <Sheet title="Penyesuaian Saldo" onClose={onClose}>
        <div className="kv">
          <span>Dompet</span>
          <b>{tx.wallet_name}</b>
          <span>Selisih</span>
          <b>{(tx.amount > 0 ? '+' : '') + rupiah(tx.amount)}</b>
          <span>Tanggal</span>
          <b>{dateLabel(tx.date)}</b>
          <span>Dicatat oleh</span>
          <b>{USER_LABEL[tx.created_by]}</b>
        </div>
        <p className="muted">
          Penyesuaian tidak dihitung sebagai pemasukan atau pengeluaran. Kalau salah, hapus lalu sesuaikan ulang saldonya dari menu
          Dompet.
        </p>
        {err && <p className="form-err">{err}</p>}
        {confirmDel ? (
          <div className="row-2">
            <button className="btn" onClick={() => setConfirmDel(false)}>
              Batal
            </button>
            <button className="btn btn-danger" disabled={busy} onClick={remove}>
              Ya, hapus
            </button>
          </div>
        ) : (
          <button className="btn btn-danger-ghost btn-block" onClick={() => setConfirmDel(true)}>
            Hapus penyesuaian
          </button>
        )}
      </Sheet>
    );

  const walletOpts = active.filter((w) => !w.archived || w.id === walletId);

  return (
    <Sheet title={editing ? 'Ubah transaksi' : 'Catat transaksi'} onClose={onClose}>
      {ai && !editing && (
        <div className="aibox">
          <input
            value={aiText}
            maxLength={200}
            placeholder="✨ Ketik: bakso 25rb pakai gopay istri"
            onChange={(e) => setAiText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fillWithAi()}
          />
          <button className="btn btn-sm" disabled={aiBusy || !aiText.trim()} onClick={fillWithAi}>
            {aiBusy ? '…' : 'Isi'}
          </button>
          {aiInfo && <p className="hint">{aiInfo}</p>}
        </div>
      )}
      <Chips<Kind>
        value={kind}
        onChange={pickKind}
        options={[
          { value: 'keluar', label: 'Pengeluaran' },
          { value: 'masuk', label: 'Pemasukan' },
          { value: 'transfer', label: 'Transfer' },
        ]}
      />

      <label className="field">
        <span>Nominal</span>
        <MoneyInput value={amount} onChange={setAmount} autoFocus={!editing} big />
      </label>

      <div className="field">
        <span>Kategori</span>
        <div className="catgrid">
          {cats.map((c) => (
            <button
              key={c.id}
              type="button"
              className={'cat' + (categoryId === c.id ? ' on' : '')}
              onClick={() => setCategoryId(c.id)}
            >
              <span className="cat-ic" aria-hidden>
                {c.icon}
              </span>
              <span className="cat-nm">{c.name}</span>
            </button>
          ))}
        </div>
        {kind === 'transfer' && (
          <p className="hint">
            Transfer tidak dihitung sebagai pengeluaran. Nafkah: dari dompet Suami ke dompet Istri. Tabungan: ke dompet tabungan.
          </p>
        )}
      </div>

      <div className={kind === 'transfer' ? 'stack' : 'row-2'}>
        <label className="field">
          <span>{kind === 'transfer' ? 'Dari dompet' : kind === 'masuk' ? 'Masuk ke dompet' : 'Bayar dari dompet'}</span>
          <select value={walletId ?? ''} onChange={(e) => pickWallet(Number(e.target.value))}>
            <option value="" disabled>
              Pilih…
            </option>
            {walletOpts.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} · {rupiah(w.balance)}
              </option>
            ))}
          </select>
        </label>
        {kind === 'transfer' && (
          <button
            type="button"
            className="swap"
            aria-label="Tukar arah transfer"
            onClick={() => {
              const a = walletId;
              setWalletId(toWalletId);
              setToWalletId(a);
            }}
          >
            ⇅ Tukar arah
          </button>
        )}
        {kind === 'transfer' && (
          <label className="field">
            <span>Ke dompet</span>
            <select value={toWalletId ?? ''} onChange={(e) => setToWalletId(Number(e.target.value))}>
              <option value="" disabled>
                Pilih…
              </option>
              {active
                .filter((w) => w.id !== walletId && (!w.archived || w.id === toWalletId))
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>

      <div className="field">
        <span>Milik</span>
        <Chips<Owner>
          small
          value={owner}
          onChange={(o) => (setOwner(o), setOwnerTouched(true))}
          options={(['bersama', 'suami', 'istri'] as Owner[]).map((o) => ({ value: o, label: OWNER_SHORT[o] }))}
        />
      </div>

      <div className="row-2">
        <label className="field">
          <span>Tanggal</span>
          <input type="date" value={date} max="2100-12-31" min="2000-01-01" onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Catatan (opsional)</span>
          <input value={note} maxLength={200} placeholder="mis. bakso depan gang" onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>

      {editing && (
        <p className="hint">
          Dicatat oleh {USER_LABEL[tx!.created_by]}
          {tx!.updated_by !== tx!.created_by || tx!.updated_at !== tx!.created_at ? ` · terakhir diubah ${USER_LABEL[tx!.updated_by]}` : ''}
        </p>
      )}
      {err && (
        <p className="form-err" role="alert">
          {err}
        </p>
      )}

      <button className="btn btn-primary btn-block" disabled={busy} onClick={save}>
        {busy ? 'Menyimpan…' : 'Simpan'}
      </button>
      {editing &&
        (confirmDel ? (
          <div className="row-2 mt">
            <button className="btn" onClick={() => setConfirmDel(false)}>
              Batal
            </button>
            <button className="btn btn-danger" disabled={busy} onClick={remove}>
              Ya, hapus
            </button>
          </div>
        ) : (
          <button className="btn btn-danger-ghost btn-block mt" onClick={() => setConfirmDel(true)}>
            Hapus transaksi
          </button>
        ))}
    </Sheet>
  );
}
