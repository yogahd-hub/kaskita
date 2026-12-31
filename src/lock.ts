// Kunci otomatis: bila aplikasi ditinggal lebih dari LOCK_AFTER_MS, minta PIN lagi.
import { useEffect, useState } from 'react';
import { store } from './api';

export const LOCK_AFTER_MS = 5 * 60_000;

const stamp = () => store.set('last_active', String(Date.now()));
const idleTooLong = () => {
  const last = Number(store.get('last_active') || 0);
  return !!last && Date.now() - last > LOCK_AFTER_MS;
};

export function useAutoLock(active: boolean) {
  // Saat aplikasi baru dibuka: terkunci bila terakhir dipakai lebih dari 5 menit lalu.
  const [locked, setLocked] = useState(() => idleTooLong());
  useEffect(() => {
    if (!active) return;
    if (!locked) stamp();
    const onVis = () => {
      if (document.visibilityState === 'hidden') stamp();
      else if (idleTooLong()) setLocked(true);
      else stamp();
    };
    const tick = setInterval(() => document.visibilityState === 'visible' && !locked && stamp(), 30_000);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', stamp);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', stamp);
    };
  }, [active, locked]);
  return {
    locked: active && locked,
    unlock: () => {
      stamp();
      setLocked(false);
    },
  };
}
