import { OWNER_LABEL } from '../../shared/logic';
import { rupiah } from '../money';
import type { Tx } from '../types';

export function TxRow({ tx, onClick, walletFocus }: { tx: Tx; onClick: () => void; walletFocus?: number }) {
  let title = tx.category_name ?? 'Penyesuaian Saldo';
  let sub = tx.wallet_name;
  let amountText: string;
  let cls = '';
  if (tx.kind === 'masuk') {
    amountText = '+' + rupiah(tx.amount);
    cls = 'pos';
  } else if (tx.kind === 'keluar') {
    amountText = '−' + rupiah(tx.amount);
    cls = 'neg';
  } else if (tx.kind === 'transfer') {
    sub = `${tx.wallet_name} → ${tx.to_wallet_name}`;
    if (walletFocus) {
      const incoming = tx.to_wallet_id === walletFocus;
      amountText = (incoming ? '+' : '−') + rupiah(tx.amount);
      cls = incoming ? 'pos' : 'neg';
    } else amountText = rupiah(tx.amount);
    cls += ' tr';
  } else {
    title = 'Penyesuaian Saldo';
    amountText = (tx.amount > 0 ? '+' : '−') + rupiah(Math.abs(tx.amount));
    cls = 'adj';
  }
  return (
    <button className="txrow" onClick={onClick}>
      <span className={'tx-ic tx-' + tx.kind} aria-hidden>
        {tx.kind === 'penyesuaian' ? '⚖️' : tx.category_icon}
      </span>
      <span className="tx-main">
        <span className="tx-title">
          {title}
          {tx.note ? <em> · {tx.note}</em> : null}
        </span>
        <span className="tx-sub">
          {sub} · <span className={'own own-' + tx.owner}>{OWNER_LABEL[tx.owner].replace('Pribadi ', '')}</span>
        </span>
      </span>
      <span className={'tx-amt ' + cls}>{amountText}</span>
    </button>
  );
}
