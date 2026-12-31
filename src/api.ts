export class ApiError extends Error {
  constructor(message: string, public status: number, public data: any = {}) {
    super(message);
  }
}

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  let res: Response;
  try {
    res = await fetch('/api' + path, {
      method,
      headers: body !== undefined ? { 'content-type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      signal: ctrl.signal,
    });
  } catch {
    throw new ApiError('Tidak bisa terhubung ke server. Periksa internet lalu coba lagi.', 0);
  } finally {
    clearTimeout(timer);
  }
  let data: any = {};
  try {
    data = await res.json();
  } catch {
    if (!res.ok) throw new ApiError('Server sedang bermasalah. Coba lagi sebentar.', res.status);
  }
  if (!res.ok) {
    if (res.status === 401 && path !== '/login' && path !== '/pin' && path !== '/unlock') onUnauthorized();
    throw new ApiError(data.error || 'Terjadi kesalahan.', res.status, data);
  }
  return data as T;
}

export const get = <T = any>(p: string) => api<T>('GET', p);
export const post = <T = any>(p: string, b: unknown = {}) => api<T>('POST', p, b);
export const put = <T = any>(p: string, b: unknown) => api<T>('PUT', p, b);
export const del = <T = any>(p: string) => api<T>('DELETE', p);

export const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem('kk_' + key);
    } catch {
      return null;
    }
  },
  set(key: string, v: string) {
    try {
      localStorage.setItem('kk_' + key, v);
    } catch {
      /* abaikan */
    }
  },
};
