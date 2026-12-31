import { useCallback, useEffect, useState } from 'react';
import { get, setUnauthorizedHandler } from './api';
import { DataProvider } from './data';
import { ErrorBoundary, ErrorBox, Loading, Toaster } from './components/ui';
import { TxForm } from './components/TxForm';
import { Login, Setup } from './pages/Auth';
import Beranda from './pages/Beranda';
import Transaksi from './pages/Transaksi';
import Dompet from './pages/Dompet';
import Lainnya from './pages/Lainnya';
import Anggaran from './pages/Anggaran';
import Laporan from './pages/Laporan';
import type { TxPreset } from './data';
import { isHidden, onHiddenChange, setHiddenFlag } from './money';
import { useAutoLock } from './lock';
import { LockScreen } from './pages/Auth';
import type { UserId } from '../shared/logic';
import type { Tx } from './types';

interface Status {
  setup_needed: boolean;
  me: UserId | null;
  locks: Record<string, number>;
  today: string;
  ai: boolean;
}

function useHash() {
  const [hash, setHash] = useState(location.hash || '#/beranda');
  useEffect(() => {
    const f = () => {
      setHash(location.hash || '#/beranda');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return hash;
}

const TABS = [
  { id: 'beranda', label: 'Beranda', icon: '🏠' },
  { id: 'transaksi', label: 'Transaksi', icon: '🧾' },
  { id: 'anggaran', label: 'Anggaran', icon: '🎯' },
  { id: 'laporan', label: 'Laporan', icon: '📊' },
  { id: 'dompet', label: 'Dompet', icon: '👛' },
];
const PAGES = [...TABS.map((t) => t.id), 'lainnya'];

export default function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [err, setErr] = useState('');
  const [txSheet, setTxSheet] = useState<{ tx?: Tx; preset?: TxPreset } | null>(null);
  const hash = useHash();
  const [hidden, setHidden] = useState(isHidden());
  useEffect(() => onHiddenChange(setHidden), []);
  const toggleHidden = useCallback(() => setHiddenFlag(!isHidden()), []);
  const lock = useAutoLock(!!status?.me);

  const loadStatus = useCallback(() => {
    setErr('');
    get<Status>('/status')
      .then(setStatus)
      .catch((e) => setErr(e.message));
  }, []);
  useEffect(loadStatus, [loadStatus]);
  useEffect(() => setUnauthorizedHandler(() => setStatus((s) => (s ? { ...s, me: null } : s))), []);

  const openTx = useCallback((tx?: Tx, preset?: TxPreset) => setTxSheet({ tx, preset }), []);

  // Pintasan dari ikon aplikasi: kaskita…/#/catat langsung membuka form catat.
  useEffect(() => {
    if (status?.me && hash.startsWith('#/catat')) {
      location.replace('#/beranda');
      openTx();
    }
  }, [hash, status?.me, openTx]);

  if (err)
    return (
      <div className="auth">
        <ErrorBox error={err} onRetry={loadStatus} />
      </div>
    );
  if (!status) return <Loading />;
  if (status.setup_needed) return <Setup onDone={loadStatus} />;
  if (!status.me) return <Login locks={status.locks} onLogin={(me) => {
          lock.unlock();
          setStatus({ ...status, me });
        }} />;

  if (lock.locked)
    return (
      <LockScreen
        me={status.me}
        onUnlock={lock.unlock}
        onSwitch={() => {
          lock.unlock();
          setStatus({ ...status, me: null });
        }}
      />
    );

  const [path, qs] = hash.slice(2).split('?');
  const [tab, sub = ''] = path.split('/');
  const query = new URLSearchParams(qs || '');
  const current = PAGES.includes(tab) ? tab : 'beranda';

  return (
    <DataProvider key={status.me} me={status.me} today={status.today} ai={status.ai} hidden={hidden} toggleHidden={toggleHidden} openTx={openTx}>
      <main className="app">
        <ErrorBoundary key={hash}>
          {current === 'beranda' && <Beranda />}
          {current === 'transaksi' && <Transaksi query={query} />}
          {current === 'anggaran' && <Anggaran />}
          {current === 'laporan' && <Laporan />}
          {current === 'dompet' && <Dompet />}
          {current === 'lainnya' && <Lainnya sub={sub} onLogout={() => setStatus({ ...status, me: null })} />}
        </ErrorBoundary>
      </main>
      {current !== 'beranda' && (
        <button className="fab" onClick={() => openTx()} aria-label="Catat transaksi">
          +
        </button>
      )}
      <nav className="tabbar">
        {TABS.map((t) => (
          <a key={t.id} href={'#/' + t.id} className={current === t.id ? 'on' : ''}>
            <span aria-hidden>{t.icon}</span>
            {t.label}
          </a>
        ))}
      </nav>
      {txSheet && <TxForm tx={txSheet.tx} preset={txSheet.preset} onClose={() => setTxSheet(null)} />}
      <Toaster />
    </DataProvider>
  );
}
