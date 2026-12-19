import { Component, useEffect, useState, type ReactNode } from 'react';
import { useData } from '../data';
import { monthLabel, shiftMonth } from '../../shared/logic';
import { rupiah } from '../money';

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.classList.add('noscroll');
    return () => {
      window.removeEventListener('keydown', k);
      document.body.classList.remove('noscroll');
    };
  }, [onClose]);
  return (
    <div className="sheet-wrap" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Tutup">
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function MoneyInput({
  value,
  onChange,
  autoFocus,
  big,
  id,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  autoFocus?: boolean;
  big?: boolean;
  id?: string;
}) {
  const shown = value === null ? '' : value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (
    <div className={'money' + (big ? ' money-big' : '')}>
      <span>Rp</span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder="0"
        autoFocus={autoFocus}
        value={shown}
        onChange={(e) => {
          const d = e.target.value.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
          if (!d) return onChange(null);
          const n = Number(d);
          if (Number.isSafeInteger(n) && n <= 1_000_000_000_000) onChange(n);
        }}
      />
    </div>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
  small,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  small?: boolean;
}) {
  return (
    <div className={'chips' + (small ? ' chips-sm' : '')} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={'chip' + (value === o.value ? ' on' : '')}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="monthpick">
      <button className="icon-btn" onClick={() => onChange(shiftMonth(month, -1))} aria-label="Bulan sebelumnya">
        ‹
      </button>
      <strong>{monthLabel(month)}</strong>
      <button className="icon-btn" onClick={() => onChange(shiftMonth(month, 1))} aria-label="Bulan berikutnya">
        ›
      </button>
    </div>
  );
}

export function Amount({ n, sign }: { n: number; sign?: 'in' | 'out' | 'auto' }) {
  const cls = sign === 'in' ? 'pos' : sign === 'out' ? 'neg' : sign === 'auto' ? (n < 0 ? 'neg' : n > 0 ? 'pos' : '') : '';
  const prefix = sign === 'in' ? '+' : sign === 'out' ? '−' : sign === 'auto' && n > 0 ? '+' : '';
  return <span className={'amt ' + cls}>{prefix + rupiah(sign === 'in' || sign === 'out' ? Math.abs(n) : n).replace('-', '−')}</span>;
}

export function Loading() {
  return <div className="state">Memuat…</div>;
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="state state-err">
      <p>{error}</p>
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          Coba lagi
        </button>
      )}
    </div>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) {
    return { err };
  }
  render() {
    if (this.state.err)
      return (
        <ErrorBox
          error="Halaman ini mengalami masalah tampilan."
          onRetry={() => {
            this.setState({ err: null });
          }}
        />
      );
    return this.props.children;
  }
}

let toastFn: (m: string) => void = () => {};
export const toast = (m: string) => toastFn(m);
export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    toastFn = (m) => {
      setMsg(m);
      clearTimeout(t);
      t = setTimeout(() => setMsg(null), Math.max(2600, m.length * 60));
    };
  }, []);
  return msg ? (
    <div className="toast" role="status">
      {msg}
    </div>
  ) : null;
}

export function PinDots({ length }: { length: number }) {
  return (
    <div className="pindots" aria-label={`${length} dari 4 angka`}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={i < length ? 'on' : ''} />
      ))}
    </div>
  );
}

export function PinPad({ onDigit, onBack, disabled }: { onDigit: (d: string) => void; onBack: () => void; disabled?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (disabled) return;
      if (/^\d$/.test(e.key)) onDigit(e.key);
      else if (e.key === 'Backspace') onBack();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onDigit, onBack, disabled]);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  return (
    <div className="pinpad">
      {keys.map((k, i) =>
        k === '' ? (
          <span key={i} />
        ) : (
          <button
            key={i}
            type="button"
            disabled={disabled}
            aria-label={k === '⌫' ? 'Hapus' : k}
            onClick={() => (k === '⌫' ? onBack() : onDigit(k))}
          >
            {k}
          </button>
        ),
      )}
    </div>
  );
}

export function EyeToggle() {
  const { hidden, toggleHidden } = useData();
  return (
    <button
      className="icon-btn gear"
      onClick={toggleHidden}
      aria-pressed={hidden}
      aria-label={hidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
      title={hidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
    >
      {hidden ? '🙈' : '👁️'}
    </button>
  );
}
