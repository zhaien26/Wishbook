import type { IncomingMessage } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { handleRelayRequest } from './relay.ts';

const MAX_BODY_BYTES = 16 * 1024;

async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const middleware: Connect.NextHandleFunction = async (req, res, next) => {
  if (!req.url?.startsWith('/api/relay')) return next();

  try {
    const body = await readBody(req);
    if (body === null) {
      res.statusCode = 413;
      res.end();
      return;
    }
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (Array.isArray(value)) value.forEach((item) => headers.append(name, item));
      else if (value !== undefined) headers.set(name, value);
    }
    const method = req.method ?? 'GET';
    const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url}`, {
      method,
      headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : body,
    });

    const response = await handleRelayRequest(request);
    res.statusCode = response.status;
    response.headers.forEach((value, name) => res.setHeader(name, value));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: false, code: 'UPSTREAM_ERROR', message: 'The relay failed unexpectedly.' }));
  }
};

/** Runs the same relay as the production Worker inside `vite dev` and `vite preview`. */
export function relayPlugin(): Plugin {
  return {
    name: 'wishbook-relay',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
