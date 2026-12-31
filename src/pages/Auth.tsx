import { useCallback, useEffect, useRef, useState } from 'react';
import { post, ApiError } from '../api';
import { PinDots, PinPad } from '../components/ui';
import { USER_LABEL, type UserId } from '../../shared/logic';

function Brand({ sub }: { sub: string }) {
  return (
    <div className="brand">
      <div className="brand-mark" aria-hidden>
        K
      </div>
      <h1>Kas Kita</h1>
      <p>{sub}</p>
    </div>
  );
}

/** Mengumpulkan 4 angka lewat papan PIN, lalu memanggil onDone. */
function usePin(onDone: (pin: string) => void, disabled: boolean) {
  const [pin, setPin] = useState('');
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  // Saat 4 angka terkumpul, proses sekali; ketikan berikutnya diabaikan sampai PIN dikosongkan.
  useEffect(() => {
    if (pin.length !== 4) return;
    const t = setTimeout(() => doneRef.current(pin), 120);
    return () => clearTimeout(t);
  }, [pin]);
  const digit = useCallback((d: string) => setPin((p) => (p.length >= 4 ? p : p + d)), []);
  const back = useCallback(() => setPin((p) => p.slice(0, -1)), []);
  return { pin, setPin, digit, back, disabled };
}

export function Setup({ onDone }: { onDone: () => void }) {
  // Langkah: suami, suami-ulang, istri, istri-ulang
  const steps: { who: UserId; confirm: boolean }[] = [
    { who: 'suami', confirm: false },
    { who: 'suami', confirm: true },
    { who: 'istri', confirm: false },
    { who: 'istri', confirm: true },
  ];
  const [step, setStep] = useState(0);
  const [pins, setPins] = useState<Record<UserId, string>>({ suami: '', istri: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const cur = steps[step];

  const done = useCallback(
    async (pin: string) => {
      setMsg('');
      if (!cur.confirm) {
        setPins((p) => ({ ...p, [cur.who]: pin }));
        setStep((s) => s + 1);
        pp.setPin('');
        return;
      }
      if (pin !== pins[cur.who]) {
        setMsg('PIN tidak sama. Ulangi dari awal untuk ' + USER_LABEL[cur.who] + '.');
        setStep((s) => s - 1);
        pp.setPin('');
        return;
      }
      if (step < steps.length - 1) {
        setStep((s) => s + 1);
        pp.setPin('');
        return;
      }
      setBusy(true);
      try {
        await post('/setup', { pin_suami: pins.suami, pin_istri: pin });
        onDone();
      } catch (e) {
        setMsg((e as Error).message);
        pp.setPin('');
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step, pins],
  );
  const pp = usePin(done, busy);

  return (
    <div className="auth">
      <Brand sub="Selamat datang! Atur PIN 4 angka untuk Suami dan Istri. Langkah ini hanya sekali." />
      <div className="auth-card">
        <div className="steps">
          {steps.map((_, i) => (
            <span key={i} className={i <= step ? 'on' : ''} />
          ))}
        </div>
        <h2>
          {cur.confirm ? 'Ulangi PIN ' : 'Buat PIN '}
          {USER_LABEL[cur.who]}
        </h2>
        <PinDots length={pp.pin.length} />
        <p className="auth-msg" role="alert">
          {msg}
        </p>
        <PinPad onDigit={pp.digit} onBack={pp.back} disabled={busy} />
      </div>
    </div>
  );
}

export function Login({ onLogin, locks }: { onLogin: (me: UserId) => void; locks: Record<string, number> }) {
  const [who, setWho] = useState<UserId | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [lockLeft, setLockLeft] = useState<Record<string, number>>(locks);

  useEffect(() => {
    const t = setInterval(() => {
      setLockLeft((l) => {
        const n: Record<string, number> = {};
        for (const k in l) if (l[k] > 1) n[k] = l[k] - 1;
        return n;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const done = useCallback(
    async (pin: string) => {
      if (!who) return;
      setBusy(true);
      setMsg('');
      try {
        await post('/login', { user: who, pin });
        onLogin(who);
      } catch (e) {
        const err = e as ApiError;
        setMsg(err.message);
        if (err.data?.locked_seconds) setLockLeft((l) => ({ ...l, [who]: err.data.locked_seconds }));
        pp.setPin('');
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [who],
  );
  const locked = who ? lockLeft[who] : 0;
  const pp = usePin(done, busy || !!locked);

  if (!who)
    return (
      <div className="auth">
        <Brand sub="Catatan keuangan kita berdua" />
        <div className="who">
          {(['suami', 'istri'] as UserId[]).map((u) => (
            <button key={u} className={'who-btn who-' + u} onClick={() => setWho(u)}>
              <span className="who-ava" aria-hidden>
                {u === 'suami' ? '👨' : '👩'}
              </span>
              <span>{USER_LABEL[u]}</span>
            </button>
          ))}
        </div>
      </div>
    );

  return (
    <div className="auth">
      <Brand sub="" />
      <div className="auth-card">
        <button className="link back" onClick={() => (setWho(null), setMsg(''), pp.setPin(''))}>
          ‹ Ganti pengguna
        </button>
        <h2>PIN {USER_LABEL[who]}</h2>
        <PinDots length={pp.pin.length} />
        <p className="auth-msg" role="alert">
          {locked ? `Terkunci. Coba lagi dalam ${Math.floor(locked / 60)}:${String(locked % 60).padStart(2, '0')}` : msg}
        </p>
        <PinPad onDigit={pp.digit} onBack={pp.back} disabled={busy || !!locked} />
      </div>
    </div>
  );
}

export function LockScreen({ me, onUnlock, onSwitch }: { me: UserId; onUnlock: () => void; onSwitch: () => void }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(0);
  useEffect(() => {
    if (!locked) return;
    const t = setInterval(() => setLocked((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(t);
  }, [locked > 0]);
  const done = useCallback(
    async (pin: string) => {
      setBusy(true);
      setMsg('');
      try {
        await post('/unlock', { pin });
        onUnlock();
      } catch (e) {
        const err = e as ApiError;
        setMsg(err.message);
        if (err.data?.locked_seconds) setLocked(err.data.locked_seconds);
        pp.setPin('');
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const pp = usePin(done, busy || !!locked);
  return (
    <div className="auth">
      <Brand sub="Terkunci karena lama tidak dipakai" />
      <div className="auth-card">
        <h2>
          {me === 'suami' ? '👨' : '👩'} PIN {USER_LABEL[me]}
        </h2>
        <PinDots length={pp.pin.length} />
        <p className="auth-msg" role="alert">
          {locked ? `Terkunci. Coba lagi dalam ${Math.floor(locked / 60)}:${String(locked % 60).padStart(2, '0')}` : msg}
        </p>
        <PinPad onDigit={pp.digit} onBack={pp.back} disabled={busy || !!locked} />
        <button className="link" onClick={onSwitch}>
          Bukan {USER_LABEL[me]}? Ganti pengguna
        </button>
      </div>
    </div>
  );
}
