import {
  GACHA_TYPES,
  PAGE_SIZE,
  type GachaType,
  type RelayFailure,
  type RelayRecord,
  type RelayResponse,
} from '../shared/relay-types.ts';
import { parseWishLink } from '../shared/wish-link.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const UPSTREAM_TIMEOUT_MS = 15_000;
const MAX_BODY_CHARS = 8 * 1024;

const failure = (code: RelayFailure['code'], message: string): RelayFailure => ({ ok: false, code, message });

const isGachaType = (value: unknown): value is GachaType =>
  typeof value === 'string' && (GACHA_TYPES as readonly string[]).includes(value);

function toRecord(item: unknown): RelayRecord | null {
  if (typeof item !== 'object' || item === null) return null;
  const row = item as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');
  const id = text(row.id);
  if (!/^\d{1,20}$/.test(id)) return null;
  const rank = text(row.rank_type);
  if (!/^[1-5]$/.test(rank)) return null;
  return {
    id,
    uid: text(row.uid),
    gachaType: text(row.gacha_type),
    itemId: text(row.item_id),
    name: text(row.name),
    itemType: text(row.item_type),
    rankType: rank,
    time: text(row.time),
  };
}

function interpret(body: unknown, regionFromLink: string | null): RelayResponse {
  const reply = (typeof body === 'object' && body !== null ? body : {}) as {
    retcode?: unknown;
    message?: unknown;
    data?: { list?: unknown; region?: unknown; region_time_zone?: unknown } | null;
  };

  if (reply.retcode !== 0) {
    const retcode = typeof reply.retcode === 'number' ? reply.retcode : null;
    const message = String(reply.message ?? '').toLowerCase();
    if (retcode === -101 || message.includes('authkey timeout')) {
      return failure('LINK_EXPIRED', 'This link has expired.');
    }
    if (retcode === -100 || message.includes('authkey')) {
      return failure('INVALID_LINK', 'HoYoverse did not accept this link.');
    }
    if (retcode === -110 || message.includes('too frequently')) {
      return failure('RATE_LIMITED', 'HoYoverse asked us to slow down.');
    }
    return failure('UPSTREAM_ERROR', `HoYoverse refused the request${retcode === null ? '' : ` (code ${retcode})`}.`);
  }

  const list = reply.data?.list;
  if (!Array.isArray(list)) return failure('UPSTREAM_ERROR', 'HoYoverse sent an answer without a wish list.');

  const zone = Number(reply.data?.region_time_zone);
  return {
    ok: true,
    records: list.map(toRecord).filter((record): record is RelayRecord => record !== null),
    regionTimeZone: Number.isFinite(zone) && reply.data?.region_time_zone !== undefined ? zone : null,
    region: typeof reply.data?.region === 'string' && reply.data.region ? reply.data.region : regionFromLink,
  };
}

/** Fetches one page (up to 20 records) of one banner's history. */
export async function fetchWishPage(
  input: { link: string; gachaType: string; endId?: string },
  fetchImpl: FetchLike = fetch,
): Promise<RelayResponse> {
  if (!isGachaType(input.gachaType)) return failure('BAD_REQUEST', 'Unknown banner type.');
  const endId = input.endId ?? '0';
  if (!/^\d{1,20}$/.test(endId)) return failure('BAD_REQUEST', 'Invalid page marker.');

  const link = parseWishLink(input.link);
  if (!link.ok) return failure('INVALID_LINK', link.message);

  const url = new URL(link.endpoint);
  for (const [name, value] of Object.entries(link.params)) url.searchParams.set(name, value);
  url.searchParams.set('authkey', link.authkey);
  url.searchParams.set('gacha_type', input.gachaType);
  url.searchParams.set('page', '1');
  url.searchParams.set('size', String(PAGE_SIZE));
  url.searchParams.set('end_id', endId);

  let response: Response;
  try {
    response = await fetchImpl(url.toString(), {
      headers: { Accept: 'application/json' },
      // Cloudflare Workers reject redirect: 'error', so redirects are never followed here
      // ("manual") and any 3xx answer is treated as a failure below.
      redirect: 'manual',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return failure('UNREACHABLE', 'Could not reach HoYoverse. Try again in a moment.');
  }
  if (response.status >= 300 && response.status < 400) {
    return failure('UPSTREAM_ERROR', 'HoYoverse redirected the request, which is not expected. Try again later.');
  }
  if (!response.ok) return failure('UPSTREAM_ERROR', `HoYoverse answered with HTTP ${response.status}.`);

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return failure('UPSTREAM_ERROR', 'HoYoverse sent an answer that could not be read.');
  }
  return interpret(body, link.params.region ?? null);
}

const STATUS_BY_CODE: Record<RelayFailure['code'], number> = {
  BAD_REQUEST: 400,
  INVALID_LINK: 400,
  LINK_EXPIRED: 400,
  RATE_LIMITED: 429,
  UPSTREAM_ERROR: 502,
  UNREACHABLE: 502,
};

function json(body: RelayResponse, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      // The body can hold a user's wish history, and the request held their link.
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });
}

/**
 * HTTP handler for POST /api/relay.
 * The link arrives in the request body, is never logged, and is only used to call
 * the fixed HoYoverse endpoint. No CORS headers are sent, so only this site can read answers.
 */
export async function handleRelayRequest(request: Request, fetchImpl: FetchLike = fetch): Promise<Response> {
  if (request.method !== 'POST') {
    return json(failure('BAD_REQUEST', 'Use POST.'), 405, { Allow: 'POST' });
  }

  // Browsers label cross-site requests; refuse them so other sites cannot borrow this relay.
  const site = request.headers.get('Sec-Fetch-Site');
  if (site && site !== 'same-origin' && site !== 'none') {
    return json(failure('BAD_REQUEST', 'Cross-site requests are not allowed.'), 403);
  }

  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return json(failure('BAD_REQUEST', 'Request is too large.'), 413);

  let payload: { link?: unknown; gachaType?: unknown; endId?: unknown };
  try {
    payload = JSON.parse(text);
  } catch {
    return json(failure('BAD_REQUEST', 'Request body must be JSON.'), 400);
  }
  if (typeof payload !== 'object' || payload === null) {
    return json(failure('BAD_REQUEST', 'Request body must be a JSON object.'), 400);
  }
  if (typeof payload.link !== 'string' || typeof payload.gachaType !== 'string') {
    return json(failure('BAD_REQUEST', 'Both "link" and "gachaType" are required.'), 400);
  }
  if (payload.endId !== undefined && typeof payload.endId !== 'string') {
    return json(failure('BAD_REQUEST', '"endId" must be a string.'), 400);
  }

  const result = await fetchWishPage(
    { link: payload.link, gachaType: payload.gachaType, endId: payload.endId },
    fetchImpl,
  );
  return json(result, result.ok ? 200 : STATUS_BY_CODE[result.code]);
}
