import { describe, expect, it, vi } from 'vitest';
import { fetchWishPage, handleRelayRequest } from '../worker/relay';

const LINK =
  'https://gs.hoyoverse.com/genshin/event/e20190909gacha-v3/index.html?authkey_ver=1&sign_type=2&lang=id' +
  '&region=os_asia&authkey=ab%2Bcd%2Fef%3D%3D&game_biz=hk4e_global#/log';

const row = (id: string, rank = '3') => ({
  uid: '800000001',
  gacha_type: '301',
  item_id: '',
  count: '1',
  time: '2026-10-12 21:30:11',
  name: 'Slingshot',
  lang: 'en-us',
  item_type: 'Weapon',
  rank_type: rank,
  id,
});

const upstream = (body: unknown, status = 200) =>
  vi.fn(async (_url: string, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );

const ok = (list: unknown[], extra: Record<string, unknown> = {}) => ({
  retcode: 0,
  message: 'OK',
  data: { page: '1', size: '20', list, region: 'os_asia', region_time_zone: 8, ...extra },
});

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://wishbook.test/api/relay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('fetchWishPage', () => {
  it('calls the fixed HoYoverse endpoint with the right parameters', async () => {
    const fetchMock = upstream(ok([row('1700000000000000001')]));
    const result = await fetchWishPage({ link: LINK, gachaType: '301', endId: '1700000000000000050' }, fetchMock);

    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.origin).toBe('https://public-operation-hk4e-sg.hoyoverse.com');
    expect(url.pathname).toBe('/gacha_info/api/getGachaLog');
    expect(url.searchParams.get('authkey')).toBe('ab+cd/ef==');
    expect(url.searchParams.get('gacha_type')).toBe('301');
    expect(url.searchParams.get('size')).toBe('20');
    expect(url.searchParams.get('page')).toBe('1');
    expect(url.searchParams.get('end_id')).toBe('1700000000000000050');
    expect(url.searchParams.get('lang')).toBe('en');
    expect(url.searchParams.get('region')).toBe('os_asia');
    // The key must be percent-encoded on the wire, not sent with a bare "+".
    expect(url.search).toContain('authkey=ab%2Bcd%2Fef%3D%3D');
  });

  it('starts from the first page when no end id is given', async () => {
    const fetchMock = upstream(ok([]));
    await fetchWishPage({ link: LINK, gachaType: '302' }, fetchMock);
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('end_id')).toBe('0');
  });

  it('normalises records and drops malformed ones', async () => {
    const fetchMock = upstream(ok([row('11', '5'), { id: 'abc', rank_type: '3' }, null, row('12', '9'), row('13', '4')]));
    const result = await fetchWishPage({ link: LINK, gachaType: '301' }, fetchMock);
    if (!result.ok) throw new Error(result.message);
    expect(result.records.map((r) => r.id)).toEqual(['11', '13']);
    expect(result.records[0]).toEqual({
      id: '11',
      uid: '800000001',
      gachaType: '301',
      itemId: '',
      name: 'Slingshot',
      itemType: 'Weapon',
      rankType: '5',
      time: '2026-10-12 21:30:11',
    });
    expect(result.regionTimeZone).toBe(8);
    expect(result.region).toBe('os_asia');
  });

  it('falls back to the region in the link when the API omits it', async () => {
    const fetchMock = upstream({ retcode: 0, message: 'OK', data: { list: [] } });
    const result = await fetchWishPage({ link: LINK, gachaType: '301' }, fetchMock);
    if (!result.ok) throw new Error(result.message);
    expect(result.region).toBe('os_asia');
    expect(result.regionTimeZone).toBeNull();
  });

  it.each([
    ['expired key', { retcode: -101, message: 'authkey timeout' }, 'LINK_EXPIRED'],
    ['expired key by message only', { retcode: -1, message: 'authkey timeout' }, 'LINK_EXPIRED'],
    ['wrong key', { retcode: -100, message: 'authkey error' }, 'INVALID_LINK'],
    ['rate limit', { retcode: -110, message: 'visit too frequently' }, 'RATE_LIMITED'],
    ['anything else', { retcode: -999, message: 'boom' }, 'UPSTREAM_ERROR'],
    ['missing list', { retcode: 0, message: 'OK', data: null }, 'UPSTREAM_ERROR'],
  ])('maps a HoYoverse answer: %s', async (_label, body, code) => {
    const result = await fetchWishPage({ link: LINK, gachaType: '301' }, upstream(body));
    expect(result).toMatchObject({ ok: false, code });
  });

  it('reports upstream HTTP errors, unreadable bodies and network failures', async () => {
    expect(await fetchWishPage({ link: LINK, gachaType: '301' }, upstream({}, 503))).toMatchObject({
      ok: false,
      code: 'UPSTREAM_ERROR',
    });

    const garbage = vi.fn(async () => new Response('<html>', { status: 200 }));
    expect(await fetchWishPage({ link: LINK, gachaType: '301' }, garbage)).toMatchObject({
      ok: false,
      code: 'UPSTREAM_ERROR',
    });

    const down = vi.fn(async () => {
      throw new TypeError('network down');
    });
    expect(await fetchWishPage({ link: LINK, gachaType: '301' }, down)).toMatchObject({
      ok: false,
      code: 'UNREACHABLE',
    });
  });

  it('never calls out for bad input', async () => {
    const fetchMock = upstream(ok([]));
    const bad = [
      { link: LINK, gachaType: '999' },
      { link: LINK, gachaType: '301', endId: '1; DROP TABLE' },
      { link: 'https://evil.example/gacha_info/api/getGachaLog?authkey=x', gachaType: '301' },
      { link: 'nonsense', gachaType: '301' },
    ];
    for (const input of bad) expect(await fetchWishPage(input, fetchMock)).toMatchObject({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never follows redirects, using the one mode Cloudflare Workers accept', async () => {
    const fetchMock = upstream(ok([]));
    await fetchWishPage({ link: LINK, gachaType: '301' }, fetchMock);
    // Workers throw on redirect: 'error', which would break every import in production.
    expect(fetchMock.mock.calls[0][1]?.redirect).toBe('manual');
  });

  it('treats a redirect answer as a failure and does not chase it', async () => {
    const redirecting = vi.fn(
      async () => new Response(null, { status: 302, headers: { Location: 'https://evil.example/steal' } }),
    );
    const result = await fetchWishPage({ link: LINK, gachaType: '301' }, redirecting);
    expect(result).toMatchObject({ ok: false, code: 'UPSTREAM_ERROR' });
    expect(redirecting).toHaveBeenCalledTimes(1);
  });
});

describe('handleRelayRequest', () => {
  it('answers 200 with records and sends no CORS or cache headers', async () => {
    const res = await handleRelayRequest(post({ link: LINK, gachaType: '301' }), upstream(ok([row('5')])));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(await res.json()).toMatchObject({ ok: true, records: [{ id: '5' }] });
  });

  it('never echoes the link or auth key back', async () => {
    const res = await handleRelayRequest(post({ link: LINK, gachaType: '301' }), upstream({ retcode: -100, message: 'authkey error' }));
    const text = await res.text();
    expect(text).not.toContain('ab%2Bcd');
    expect(text).not.toContain('ab+cd');
    expect(text).not.toContain('authkey=');
  });

  it('only allows POST', async () => {
    const res = await handleRelayRequest(new Request('https://wishbook.test/api/relay'));
    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('POST');
  });

  it('refuses cross-site browser requests but allows same-origin and non-browser callers', async () => {
    const fetchMock = upstream(ok([]));
    const cross = await handleRelayRequest(post({ link: LINK, gachaType: '301' }, { 'Sec-Fetch-Site': 'cross-site' }), fetchMock);
    expect(cross.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();

    const same = await handleRelayRequest(post({ link: LINK, gachaType: '301' }, { 'Sec-Fetch-Site': 'same-origin' }), fetchMock);
    expect(same.status).toBe(200);
  });

  it.each([
    ['not JSON', 'hello', 400],
    ['JSON but not an object', '[1,2]', 400],
    ['missing fields', JSON.stringify({ link: LINK }), 400],
    ['non-string end id', JSON.stringify({ link: LINK, gachaType: '301', endId: 5 }), 400],
    ['oversized body', JSON.stringify({ link: 'x'.repeat(9000), gachaType: '301' }), 413],
  ])('rejects a bad request: %s', async (_label, body, status) => {
    const res = await handleRelayRequest(post(body), upstream(ok([])));
    expect(res.status).toBe(status);
  });

  it('turns failures into sensible status codes', async () => {
    const run = async (body: unknown) =>
      (await handleRelayRequest(post({ link: LINK, gachaType: '301' }), upstream(body))).status;
    expect(await run({ retcode: -101, message: 'authkey timeout' })).toBe(400);
    expect(await run({ retcode: -110, message: 'visit too frequently' })).toBe(429);
    expect(await run({ retcode: -5, message: 'x' })).toBe(502);
  });
});
