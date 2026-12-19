// Tampilan nominal yang bisa disembunyikan (mode privasi). Disimpan per HP.
import { rupiah as plain } from '../shared/logic';
import { store } from './api';

let hidden = store.get('hide') === '1';

export const isHidden = () => hidden;

export function setHiddenFlag(v: boolean) {
  hidden = v;
  store.set('hide', v ? '1' : '0');
  document.body.classList.toggle('amt-hidden', v);
}
document.body.classList.toggle('amt-hidden', hidden);

/** Sama seperti rupiah(), tetapi menjadi "Rp •••••" saat nominal disembunyikan. */
export function rupiah(n: number): string {
  return hidden ? 'Rp •••••' : plain(n);
}
