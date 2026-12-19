// Pasang Kas Kita sebagai aplikasi (PWA). Android/Chrome memakai prompt bawaan; iPhone diberi petunjuk.
import { useEffect, useState } from 'react';
import { store } from './api';

let deferred: any = null;
const listeners = new Set<() => void>();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e;
  listeners.forEach((f) => f());
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  listeners.forEach((f) => f());
});

export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return {
    installed: isStandalone(),
    canPrompt: !!deferred,
    ios: isIOS(),
    async install() {
      if (!deferred) return false;
      deferred.prompt();
      const r = await deferred.userChoice;
      deferred = null;
      return r?.outcome === 'accepted';
    },
  };
}

export const INSTALL_HELP_IOS = 'Di Safari: tekan tombol Bagikan (kotak dengan panah ke atas), lalu pilih "Add to Home Screen".';
export const INSTALL_HELP_OTHER = 'Di Chrome: tekan menu ⋮ lalu pilih "Instal aplikasi" atau "Tambahkan ke layar utama".';

export function InstallBanner() {
  const inst = useInstall();
  const [closed, setClosed] = useState(store.get('install_closed') === '1');
  if (inst.installed || closed || (!inst.canPrompt && !inst.ios)) return null;
  return (
    <div className="install">
      <span aria-hidden>📲</span>
      <p>{inst.canPrompt ? 'Pasang Kas Kita di layar HP supaya dibuka seperti aplikasi.' : INSTALL_HELP_IOS}</p>
      {inst.canPrompt && (
        <button className="btn btn-primary btn-sm" onClick={() => inst.install()}>
          Pasang
        </button>
      )}
      <button
        className="x"
        aria-label="Tutup"
        onClick={() => {
          store.set('install_closed', '1');
          setClosed(true);
        }}
      >
        ✕
      </button>
    </div>
  );
}
