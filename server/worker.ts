import { handle, type Env } from './app';

// Pintu masuk saat aplikasi dijalankan sebagai Cloudflare Worker (bukan Pages).
// File tampilan di folder dist dilayani lewat ASSETS; semua /api/* ditangani handle().
export default {
  async fetch(req: Request, env: Env & { ASSETS: Fetcher }): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) return handle(req, env);
    return env.ASSETS.fetch(req);
  },
};
