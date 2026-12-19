import { useEffect, useState } from 'react';
import { get, post } from '../api';
import { useData } from '../data';
import { Chips, ErrorBox, Loading, MonthPicker, toast } from '../components/ui';
import { USER_LABEL, monthLabel, type Owner } from '../../shared/logic';
import { isHidden, rupiah } from '../money';

type F = 'semua' | Owner;
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const shortMonth = (m: string) => BULAN[Number(m.slice(5)) - 1];

/** Angka ringkas untuk sumbu: 1,5 jt / 250 rb. */
function compact(n: number) {
  if (isHidden()) return n === 0 ? '0' : '•••';
  if (n >= 1_000_000) return (n / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
  if (n >= 1_000) return Math.round(n / 1_000) + ' rb';
  return String(n);
}

function niceMax(v: number) {
  if (v <= 0) return 1_000_000;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

interface TrendRow {
  month: string;
  masuk: number;
  keluar: number;
}

function TrendChart({ rows }: { rows: TrendRow[] }) {
  const [sel, setSel] = useState(rows.length - 1);
  const [table, setTable] = useState(false);
  const W = 340;
  const H = 190;
  const padL = 44;
  const padB = 24;
  const padT = 8;
  const max = niceMax(Math.max(...rows.map((r) => Math.max(r.masuk, r.keluar))));
  const plotH = H - padB - padT;
  const groupW = (W - padL) / rows.length;
  const barW = Math.min(16, (groupW - 14) / 2);
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const r = rows[sel];

  // Batang dengan ujung atas membulat 4px dan menempel di garis dasar.
  const bar = (x: number, v: number, color: string, key: string) => {
    const h = Math.max(0, (v / max) * plotH);
    if (h === 0) return null;
    const rad = Math.min(4, h, barW / 2);
    const top = padT + plotH - h;
    const base = padT + plotH;
    const d = `M${x},${base} V${top + rad} Q${x},${top} ${x + rad},${top} H${x + barW - rad} Q${x + barW},${top} ${x + barW},${top + rad} V${base} Z`;
    return <path key={key} d={d} fill={color} />;
  };

  return (
    <div className="viz">
      <div className="viz-head">
        <div className="legend">
          <span>
            <i style={{ background: 'var(--series-1)' }} /> Pemasukan
          </span>
          <span>
            <i style={{ background: 'var(--series-2)' }} /> Pengeluaran
          </span>
        </div>
        <button className="link" onClick={() => setTable((t) => !t)}>
          {table ? 'Lihat grafik' : 'Lihat tabel'}
        </button>
      </div>
      {table ? (
        <table className="vtable">
          <thead>
            <tr>
              <th>Bulan</th>
              <th>Pemasukan</th>
              <th>Pengeluaran</th>
              <th>Selisih</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.month}>
                <td>{monthLabel(row.month)}</td>
                <td>{rupiah(row.masuk)}</td>
                <td>{rupiah(row.keluar)}</td>
                <td>{rupiah(row.masuk - row.keluar)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          <div className="viz-tip" aria-live="polite">
            <b>{monthLabel(r.month)}</b>
            <span>Masuk {rupiah(r.masuk)}</span>
            <span>Keluar {rupiah(r.keluar)}</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="viz-svg" role="img" aria-label="Tren pemasukan dan pengeluaran 6 bulan">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={padL} x2={W} y1={y(t)} y2={y(t)} className="grid" />
                <text x={padL - 6} y={y(t) + 4} textAnchor="end" className="axis">
                  {compact(t)}
                </text>
              </g>
            ))}
            {rows.map((row, i) => {
              const gx = padL + i * groupW;
              const cx = gx + groupW / 2;
              return (
                <g key={row.month}>
                  {i === sel && <rect x={gx + 2} y={padT} width={groupW - 4} height={plotH} rx={6} className="sel" />}
                  {bar(cx - barW - 1, row.masuk, 'var(--series-1)', 'm')}
                  {bar(cx + 1, row.keluar, 'var(--series-2)', 'k')}
                  <text x={cx} y={H - 6} textAnchor="middle" className={'axis' + (i === sel ? ' axis-on' : '')}>
                    {shortMonth(row.month)}
                  </text>
                  {/* Area sentuh lebih besar dari batangnya */}
                  <rect
                    x={gx}
                    y={0}
                    width={groupW}
                    height={H}
                    fill="transparent"
                    onMouseEnter={() => setSel(i)}
                    onClick={() => setSel(i)}
                    style={{ cursor: 'pointer' }}
                  />
                </g>
              );
            })}
          </svg>
        </>
      )}
    </div>
  );
}

interface CatRow {
  id: number;
  name: string;
  icon: string;
  total: number;
  prev: number;
}

function CategoryBars({ rows }: { rows: CatRow[] }) {
  const shown = rows.filter((r) => r.total > 0);
  if (!shown.length) return <p className="muted">Belum ada pengeluaran bulan ini.</p>;
  const max = Math.max(...shown.map((r) => r.total));
  const total = shown.reduce((s, r) => s + r.total, 0);
  return (
    <ul className="bars">
      {shown.map((c) => {
        const delta = c.prev ? Math.round(((c.total - c.prev) / c.prev) * 100) : null;
        return (
          <li key={c.id}>
            <div className="bar-label">
              <span>
                {c.icon} {c.name} <small className="muted">{Math.round((c.total / total) * 100)}%</small>
              </span>
              <b>{rupiah(c.total)}</b>
            </div>
            <div className="bar bar-cat">
              <span style={{ width: `${Math.max(2, (c.total / max) * 100)}%` }} />
            </div>
            <small className="delta">
              {delta === null ? 'Bulan lalu: belum ada' : `${delta > 0 ? '▲ naik' : delta < 0 ? '▼ turun' : '= sama'} ${Math.abs(delta)}% dari bulan lalu (${rupiah(c.prev)})`}
            </small>
          </li>
        );
      })}
    </ul>
  );
}

function AiSummary({ month, filter, cached }: { month: string; filter: F; cached: any }) {
  const { ai } = useData();
  const [s, setS] = useState<any>(cached);
  const [busy, setBusy] = useState(false);
  useEffect(() => setS(cached), [cached]);
  if (!ai) return null;
  async function make() {
    setBusy(true);
    try {
      const r = await post('/ai/summary', { month, owner: filter === 'semua' ? null : filter });
      setS(r);
      toast(`Ringkasan dibuat · sisa AI hari ini ${r.remaining}`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card ai-card">
      <div className="card-head">
        <h2>✨ Ringkasan AI</h2>
        {s && (
          <button className="link" disabled={busy} onClick={make}>
            {busy ? 'Membuat…' : 'Perbarui'}
          </button>
        )}
      </div>
      {s ? (
        <>
          <div className="ai-text">{s.text}</div>
          <p className="hint">
            Dibuat {USER_LABEL[s.created_by as 'suami' | 'istri'] ?? ''} ·{' '}
            {new Date(s.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            . Disimpan, jadi membuka ulang tidak memakai kuota.
          </p>
        </>
      ) : (
        <>
          <p className="muted">Ringkasan dan saran hemat dari data bulan ini. Hanya dibuat saat tombol ditekan.</p>
          <button className="btn btn-block" disabled={busy} onClick={make}>
            {busy ? 'Membuat ringkasan…' : 'Buat ringkasan'}
          </button>
        </>
      )}
    </section>
  );
}

export default function Laporan() {
  const { today, version } = useData();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [filter, setFilter] = useState<F>('semua');
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');

  const load = () => {
    setErr('');
    const q = new URLSearchParams({ month });
    if (filter !== 'semua') q.set('owner', filter);
    get(`/report?${q}`)
      .then(setData)
      .catch((e) => setErr(e.message));
  };
  useEffect(load, [month, filter, version]);

  const cur = data?.trend[5];
  const prev = data?.trend[4];
  const pct = (a: number, b: number) => (b ? `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round(((a - b) / b) * 100))}%` : '');

  return (
    <div className="page">
      <header className="page-head">
        <h1>Laporan</h1>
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
      {err ? (
        <ErrorBox error={err} onRetry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <section className="stats">
            <div className="stat">
              <span>Pemasukan</span>
              <b>{rupiah(cur.masuk)}</b>
              <small>{pct(cur.masuk, prev.masuk)} vs bulan lalu</small>
            </div>
            <div className="stat">
              <span>Pengeluaran</span>
              <b>{rupiah(cur.keluar)}</b>
              <small>{pct(cur.keluar, prev.keluar)} vs bulan lalu</small>
            </div>
          </section>
          <section className="card">
            <div className="card-head">
              <h2>Tren 6 bulan</h2>
            </div>
            <TrendChart rows={data.trend} />
          </section>
          <section className="card">
            <div className="card-head">
              <h2>Pengeluaran per kategori</h2>
            </div>
            <CategoryBars rows={data.categories} />
          </section>
          <AiSummary month={month} filter={filter} cached={data.ai_summary} />
        </>
      )}
    </div>
  );
}
