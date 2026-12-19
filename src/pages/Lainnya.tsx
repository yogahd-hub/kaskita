import { useEffect, useState } from 'react';
import { get, post, put } from '../api';
import { useData } from '../data';
import { Chips, ErrorBox, Loading, Sheet, toast } from '../components/ui';
import { USER_LABEL, isPin, type UserId } from '../../shared/logic';
import { rupiah } from '../money';
import type { AuditRow, Category } from '../types';
import { INSTALL_HELP_IOS, INSTALL_HELP_OTHER, useInstall } from '../install';

export default function Lainnya({ sub, onLogout }: { sub: string; onLogout: () => void }) {
  const { me } = useData();
  const [sheet, setSheet] = useState<'pin' | 'reset' | null>(null);
  const partner: UserId = me === 'suami' ? 'istri' : 'suami';
  const inst = useInstall();

  if (sub === 'kategori') return <Kategori />;
  if (sub === 'riwayat') return <Riwayat />;

  return (
    <div className="page">
      <header className="page-head">
        <a href="#/beranda" className="link">
          ‹ Beranda
        </a>
        <h1>Lainnya</h1>
        <span />
      </header>
      <section className="card">
        <p className="muted">Masuk sebagai</p>
        <h2>
          {me === 'suami' ? '👨' : '👩'} {USER_LABEL[me]}
        </h2>
      </section>
      <section className="card menu">
        <a href="#/lainnya/kategori">
          🏷️ Kategori <span>›</span>
        </a>
        <a href="#/lainnya/riwayat">
          🕘 Riwayat perubahan <span>›</span>
        </a>
        {!inst.installed && (
          <button
            onClick={async () => {
              if (inst.canPrompt) await inst.install();
              else toast(inst.ios ? INSTALL_HELP_IOS : INSTALL_HELP_OTHER);
            }}
          >
            📲 Pasang sebagai aplikasi <span>›</span>
          </button>
        )}
        <button onClick={() => setSheet('pin')}>
          🔑 Ganti PIN saya <span>›</span>
        </button>
        <button onClick={() => setSheet('reset')}>
          🔓 Atur ulang PIN {USER_LABEL[partner]} <span>›</span>
        </button>
      </section>
      <section className="card menu">
        <button
          className="danger"
          onClick={async () => {
            try {
              await post('/logout');
            } finally {
              onLogout();
            }
          }}
        >
          Keluar
        </button>
      </section>
      <p className="muted center small">Kas Kita · v2</p>
      {sheet === 'pin' && <GantiPin onClose={() => setSheet(null)} />}
      {sheet === 'reset' && <ResetPin partner={partner} onClose={() => setSheet(null)} />}
    </div>
  );
}

function PinField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        className="pin-input"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
      />
    </label>
  );
}

function GantiPin({ onClose }: { onClose: () => void }) {
  const [o, setO] = useState('');
  const [n, setN] = useState('');
  const [n2, setN2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setErr('');
    if (!isPin(o) || !isPin(n)) return setErr('PIN harus 4 angka.');
    if (n !== n2) return setErr('PIN baru dan ulangannya tidak sama.');
    setBusy(true);
    try {
      await post('/pin', { old_pin: o, new_pin: n });
      toast('PIN diganti. HP lain yang masuk dengan akun ini otomatis keluar.');
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Sheet title="Ganti PIN saya" onClose={onClose}>
      <PinField label="PIN lama" value={o} onChange={setO} />
      <PinField label="PIN baru" value={n} onChange={setN} />
      <PinField label="Ulangi PIN baru" value={n2} onChange={setN2} />
      {err && <p className="form-err">{err}</p>}
      <button className="btn btn-primary btn-block" disabled={busy} onClick={save}>
        Simpan PIN
      </button>
    </Sheet>
  );
}

function ResetPin({ partner, onClose }: { partner: UserId; onClose: () => void }) {
  const [n, setN] = useState('');
  const [n2, setN2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setErr('');
    if (!isPin(n)) return setErr('PIN harus 4 angka.');
    if (n !== n2) return setErr('PIN dan ulangannya tidak sama.');
    setBusy(true);
    try {
      await post('/pin/reset', { user: partner, new_pin: n });
      toast(`PIN ${USER_LABEL[partner]} sudah diatur ulang`);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Sheet title={'Atur ulang PIN ' + USER_LABEL[partner]} onClose={onClose}>
      <p className="muted">
        Pakai ini kalau {USER_LABEL[partner]} lupa PIN atau terkunci. {USER_LABEL[partner]} akan keluar dari semua HP, lalu masuk
        lagi dengan PIN baru ini. Tindakan ini tercatat di riwayat.
      </p>
      <PinField label="PIN baru" value={n} onChange={setN} />
      <PinField label="Ulangi PIN baru" value={n2} onChange={setN2} />
      {err && <p className="form-err">{err}</p>}
      <button className="btn btn-primary btn-block" disabled={busy} onClick={save}>
        Atur ulang
      </button>
    </Sheet>
  );
}

function Kategori() {
  const { categories, reload } = useData();
  const [kind, setKind] = useState<'keluar' | 'masuk' | 'transfer'>('keluar');
  const [edit, setEdit] = useState<Category | 'new' | null>(null);
  const list = categories.filter((c) => c.kind === kind);
  return (
    <div className="page">
      <header className="page-head">
        <a href="#/lainnya" className="link">
          ‹ Lainnya
        </a>
        <h1>Kategori</h1>
        {kind !== 'transfer' ? (
          <button className="btn btn-primary btn-sm" onClick={() => setEdit('new')}>
            + Kategori
          </button>
        ) : (
          <span />
        )}
      </header>
      <Chips
        small
        value={kind}
        onChange={setKind}
        options={[
          { value: 'keluar', label: 'Pengeluaran' },
          { value: 'masuk', label: 'Pemasukan' },
          { value: 'transfer', label: 'Transfer' },
        ]}
      />
      <section className="card menu">
        {list.map((c) => (
          <button key={c.id} className={c.archived ? 'archived' : ''} onClick={() => setEdit(c)}>
            {c.icon} {c.name} {c.archived ? <small>(diarsipkan)</small> : null}
            <span>›</span>
          </button>
        ))}
      </section>
      {kind === 'transfer' && (
        <p className="hint">Kategori transfer tidak dihitung sebagai pengeluaran: Pindah Dompet, Nafkah, dan Tabungan.</p>
      )}
      {edit && <KategoriForm cat={edit === 'new' ? undefined : edit} kind={kind} onClose={() => setEdit(null)} onSaved={reload} />}
    </div>
  );
}

function KategoriForm({ cat, kind, onClose, onSaved }: { cat?: Category; kind: string; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(cat?.name ?? '');
  const [icon, setIcon] = useState(cat?.icon ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>, msg: string) {
    setErr('');
    setBusy(true);
    try {
      await fn();
      toast(msg);
      await onSaved();
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Sheet title={cat ? 'Ubah kategori' : 'Tambah kategori'} onClose={onClose}>
      <div className="row-icon">
        <label className="field">
          <span>Ikon</span>
          <input value={icon} maxLength={4} placeholder="🧴" onChange={(e) => setIcon(e.target.value)} />
        </label>
        <label className="field">
          <span>Nama</span>
          <input value={name} maxLength={40} autoFocus={!cat} onChange={(e) => setName(e.target.value)} />
        </label>
      </div>
      {err && <p className="form-err">{err}</p>}
      <button
        className="btn btn-primary btn-block"
        disabled={busy}
        onClick={() =>
          run(() => (cat ? put('/categories/' + cat.id, { name, icon }) : post('/categories', { name, icon, kind })), 'Kategori disimpan')
        }
      >
        Simpan
      </button>
      {cat && cat.system_key !== 'pindah' && (
        <button
          className={'btn btn-block mt ' + (cat.archived ? '' : 'btn-danger-ghost')}
          disabled={busy}
          onClick={() => run(() => put('/categories/' + cat.id, { archived: !cat.archived }), cat.archived ? 'Kategori aktif lagi' : 'Kategori diarsipkan')}
        >
          {cat.archived ? 'Aktifkan lagi' : 'Arsipkan kategori'}
        </button>
      )}
    </Sheet>
  );
}

const ACTION: Record<string, string> = {
  setup: 'mengatur PIN pertama kali',
  masuk: 'masuk ke aplikasi',
  kunci_pin: 'terkunci karena salah PIN',
  ganti_pin: 'mengganti PIN',
  reset_pin: 'mengatur ulang PIN',
  tambah: 'menambah',
  ubah: 'mengubah',
  hapus: 'menghapus',
  penyesuaian: 'menyesuaikan saldo',
};

function describe(a: AuditRow): string {
  let d: any = {};
  try {
    d = JSON.parse(a.detail);
  } catch {
    /* abaikan */
  }
  const who = a.user_id === '-' ? 'Sistem' : USER_LABEL[a.user_id];
  const act = ACTION[a.action] ?? a.action;
  if (a.action === 'reset_pin') return `${who} ${act} ${USER_LABEL[d.untuk as UserId] ?? ''}`;
  if (a.action === 'penyesuaian') return `${who} ${act}: selisih ${rupiah(d.selisih ?? 0)}`;
  if (a.entity === 'transaksi') {
    const amt = d.amount ?? d.jadi?.amount;
    return `${who} ${act} transaksi${amt ? ' ' + rupiah(amt) : ''}${d.note ? ` (${d.note})` : ''}`;
  }
  if (a.entity === 'dompet') return `${who} ${act} dompet ${d.name ?? d.jadi?.name ?? ''}`;
  if (a.entity === 'kategori') return `${who} ${act} kategori ${d.name ?? d.jadi?.name ?? ''}`;
  return `${who} ${act}`;
}

function Riwayat() {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => {
    setErr('');
    get('/audit')
      .then((d) => setRows(d.audit))
      .catch((e) => setErr(e.message));
  };
  useEffect(load, []);
  return (
    <div className="page">
      <header className="page-head">
        <a href="#/lainnya" className="link">
          ‹ Lainnya
        </a>
        <h1>Riwayat perubahan</h1>
        <span />
      </header>
      {err ? (
        <ErrorBox error={err} onRetry={load} />
      ) : !rows ? (
        <Loading />
      ) : (
        <section className="card">
          <ul className="audit">
            {rows.map((r) => (
              <li key={r.id}>
                <span>{describe(r)}</span>
                <time>
                  {new Date(r.at).toLocaleString('id-ID', {
                    timeZone: 'Asia/Jakarta',
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
