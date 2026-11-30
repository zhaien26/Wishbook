import { handleRelayRequest } from './relay';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const notFound = () =>
  new Response(JSON.stringify({ ok: false, code: 'BAD_REQUEST', message: 'Not found.' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

/**
 * Cloudflare entry point. wrangler.jsonc sends only /api/* here; the website itself is
 * served straight from static assets without running any code.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/relay') return handleRelayRequest(request);
    if (pathname.startsWith('/api/')) return notFound();
    return env.ASSETS.fetch(request);
  },
};
