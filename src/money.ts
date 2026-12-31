// Mode privasi: nominal tersembunyi setiap aplikasi dibuka atau kembali dari latar belakang.
// Saat ditampilkan, otomatis tersembunyi lagi setelah REVEAL_MS.
import { rupiah as plain } from '../shared/logic';

export const REVEAL_MS = 30_000;

let hidden = true;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<(h: boolean) => void>();

function apply(v: boolean) {
  hidden = v;
  clearTimeout(timer);
  if (!v) timer = setTimeout(() => apply(true), REVEAL_MS);
  document.body.classList.toggle('amt-hidden', v);
  listeners.forEach((f) => f(v));
}
apply(true);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') apply(true);
});

export const isHidden = () => hidden;
export const setHiddenFlag = (v: boolean) => apply(v);
export function onHiddenChange(f: (h: boolean) => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

/** Sama seperti rupiah(), tetapi menjadi "Rp •••••" saat nominal disembunyikan. */
export function rupiah(n: number): string {
  return hidden ? 'Rp •••••' : plain(n);
}
