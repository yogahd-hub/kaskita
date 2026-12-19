import { useEffect, useState } from 'react';
import { get, post, put } from '../api';
import { useData } from '../data';
import { Chips, ErrorBox, Loading, MoneyInput, MonthPicker, Sheet, toast } from '../components/ui';
import { monthLabel, shiftMonth, type Owner } from '../../shared/logic';
import { rupiah } from '../money';

type F = 'semua' | Owner;
export interface Budget {
  id: number;
  category_id: number;
  owner: Owner;
  amount: number;
  name: string;
  icon: string;
  spent: number;
}

const OWNER_SHORT: Record<Owner, string> = { bersama: 'Bersama', suami: 'Suami', istri: 'Istri' };

/** Status pos: aman (<80%), hampir habis (80–99%), lewat (≥100%). Selalu dengan teks, bukan warna saja. */
export function budgetState(b: { amount: number; spent: number }) {
  const pct = b.amount ? (b.spent / b.amount) * 100 : 0;
  if (pct >= 100) return { pct, cls: 'over', label: b.spent > b.amount ? `Lewat ${rupiah(b.spent - b.amount)}` : 'Habis' };
  if (pct >= 80) return { pct, cls: 'warn', label: 'Hampir habis' };
  return { pct, cls: 'ok', label: `Sisa ${rupiah(b.amount - b.spent)}` };
}

export function BudgetRow({ b, onClick }: { b: Budget; onClick?: () => void }) {
  const st = budgetState(b);
  return (
    <button className="budget" onClick={onClick} disabled={!onClick}>
      <div className="budget-top">
        <span className="budget-name">
          {b.icon} {b.name} <small className={'own own-' + b.owner}>{OWNER_SHORT[b.owner]}</small>
        </span>
        <span className={'badge badge-' + st.cls}>
          {st.cls === 'over' ? '⛔ ' : st.cls === 'warn' ? '⚠️ ' : ''}
          {st.label}
        </span>
      </div>
      <div className={'bar bar-' + st.cls} role="img" aria-label={`${Math.round(st.pct)}% terpakai`}>
        <span style={{ width: `${Math.min(100, Math.max(st.pct, b.spent ? 2 : 0))}%` }} />
      </div>
      <div className="budget-nums">
        <span>
          {rupiah(b.spent)} dari {rupiah(b.amount)}
        </span>
        <span>{Math.round(st.pct)}%</span>
      </div>
    </button>
  );
}

export default function Anggaran() {
  const { today, version } = useData();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [filter, setFilter] = useState<F>('semua');
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState<Budget | 'new' | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setErr('');
    get(`/budgets?month=${month}`)
      .then(setData)
      .catch((e) => setErr(e.message));
  };
  useEffect(load, [month, version]);

  if (err) return <ErrorBox error={err} onRetry={load} />;
  if (!data) return <Loading />;

  const list: Budget[] = data.budgets.filter((b: Budget) => filter === 'semua' || b.owner === filter);
  const income = filter === 'semua' ? data.income.bersama + data.income.suami + data.income.istri : data.income[filter];
  const totalPos = list.reduce((s, b) => s + b.amount, 0);
  const spent = list.reduce((s, b) => s + b.spent, 0);
  const unallocated = income - totalPos;

  async function copy() {
    setBusy(true);
    try {
      const r = await post('/budgets/copy', { month });
      toast(`${r.copied} pos disalin dari ${monthLabel(shiftMonth(month, -1))}`);
      load();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Anggaran</h1>
        <MonthPicker month={month} onChange={setMonth} />
      </header>
      <Chips<F>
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

      <section className="hero hero-sm">
        <p>Belum dianggarkan</p>
        <strong className={unallocated < 0 ? 'neg' : ''}>{rupiah(unallocated)}</strong>
        <p className="hero-note">
          {unallocated < 0
            ? `⚠️ Total pos melebihi pemasukan sebesar ${rupiah(-unallocated)}.`
            : income === 0
              ? 'Belum ada pemasukan tercatat bulan ini.'
              : unallocated === 0
                ? '✓ Semua pemasukan sudah punya tujuan.'
                : 'Sisa pemasukan yang belum punya pos.'}
        </p>
        <div className="hero-row">
          <div>
            <span>Pemasukan</span>
            <b>{rupiah(income)}</b>
          </div>
          <div>
            <span>Total pos</span>
            <b>{rupiah(totalPos)}</b>
          </div>
          <div>
            <span>Terpakai</span>
            <b>{rupiah(spent)}</b>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Pos {monthLabel(month)}</h2>
          <button className="btn btn-primary btn-sm" onClick={() => setEdit('new')}>
            + Pos
          </button>
        </div>
        {list.length === 0 ? (
          <div className="state">
            <p>Belum ada pos anggaran{filter !== 'semua' ? ' untuk pilihan ini' : ''} di bulan ini.</p>
            {data.prev_count > 0 && data.budgets.length === 0 && (
              <button className="btn" disabled={busy} onClick={copy}>
                📋 Salin {data.prev_count} pos dari {monthLabel(shiftMonth(month, -1))}
              </button>
            )}
          </div>
        ) : (
          <div className="budgets">
            {list.map((b) => (
              <BudgetRow key={b.id} b={b} onClick={() => setEdit(b)} />
            ))}
          </div>
        )}
      </section>
      <p className="hint center">
        Pos anggaran adalah jatah per bulan. Uangnya tetap di dompet masing-masing. Pengeluaran dihitung ke pos bila kategori dan
        pemiliknya sama.
      </p>

      {edit && <PosForm month={month} pos={edit === 'new' ? undefined : edit} existing={data.budgets} onClose={() => setEdit(null)} onSaved={load} />}
    </div>
  );
}

function PosForm({
  month,
  pos,
  existing,
  onClose,
  onSaved,
}: {
  month: string;
  pos?: Budget;
  existing: Budget[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { categories } = useData();
  const cats = categories.filter((c) => c.kind === 'keluar' && (!c.archived || c.id === pos?.category_id));
  const [categoryId, setCategoryId] = useState<number | null>(pos?.category_id ?? null);
  const [owner, setOwner] = useState<Owner>(pos?.owner ?? 'bersama');
  const [amount, setAmount] = useState<number | null>(pos?.amount ?? null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const dup = !pos && existing.some((b) => b.category_id === categoryId && b.owner === owner);

  async function save(amt: number) {
    setErr('');
    if (!categoryId) return setErr('Pilih kategorinya.');
    if (!pos && !amt) return setErr('Isi jatahnya.');
    setBusy(true);
    try {
      await put('/budgets', { month, category_id: categoryId, owner, amount: amt });
      toast(amt ? 'Pos disimpan' : 'Pos dihapus');
      onSaved();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Sheet title={pos ? `Ubah pos ${pos.name}` : 'Tambah pos anggaran'} onClose={onClose}>
      {!pos && (
        <div className="field">
          <span>Kategori</span>
          <div className="catgrid">
            {cats.map((c) => (
              <button key={c.id} type="button" className={'cat' + (categoryId === c.id ? ' on' : '')} onClick={() => setCategoryId(c.id)}>
                <span className="cat-ic" aria-hidden>
                  {c.icon}
                </span>
                <span className="cat-nm">{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {!pos && (
        <div className="field">
          <span>Untuk</span>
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
      )}
      <label className="field">
        <span>Jatah per bulan ({monthLabel(month)})</span>
        <MoneyInput value={amount} onChange={setAmount} big autoFocus={!!pos} />
      </label>
      {dup && <p className="hint">Pos ini sudah ada; menyimpan akan mengganti jatahnya.</p>}
      {err && <p className="form-err">{err}</p>}
      <button className="btn btn-primary btn-block" disabled={busy} onClick={() => save(amount ?? 0)}>
        Simpan
      </button>
      {pos && (
        <button className="btn btn-danger-ghost btn-block" disabled={busy} onClick={() => save(0)}>
          Hapus pos
        </button>
      )}
    </Sheet>
  );
}
