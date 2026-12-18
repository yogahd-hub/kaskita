import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { get } from './api';
import type { Category, Wallet } from './types';
import type { UserId } from '../shared/logic';

interface DataCtx {
  me: UserId;
  today: string;
  wallets: Wallet[];
  categories: Category[];
  loading: boolean;
  error: string;
  /** Angka yang naik setiap kali ada perubahan data, dipakai halaman untuk memuat ulang. */
  version: number;
  reload: () => Promise<void>;
  openTx: (tx?: any) => void;
}

const Ctx = createContext<DataCtx>(null as any);
export const useData = () => useContext(Ctx);

export function DataProvider({
  me,
  today,
  openTx,
  children,
}: {
  me: UserId;
  today: string;
  openTx: (tx?: any) => void;
  children: ReactNode;
}) {
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  const reload = useCallback(async () => {
    setError('');
    try {
      const [w, c] = await Promise.all([get('/wallets'), get('/categories')]);
      setWallets(w.wallets);
      setCategories(c.categories);
      setVersion((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <Ctx.Provider value={{ me, today, wallets, categories, loading, error, version, reload, openTx }}>{children}</Ctx.Provider>
  );
}
