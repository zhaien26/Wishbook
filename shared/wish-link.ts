export type LinkRegion = 'global' | 'cn';

export interface ParsedWishLink {
  ok: true;
  region: LinkRegion;
  /** Fixed, trusted history endpoint for the region. Never taken from the pasted text. */
  endpoint: string;
  authkey: string;
  /** Query parameters to forward to the history API (authkey excluded). */
  params: Record<string, string>;
}

export interface WishLinkError {
  ok: false;
  message: string;
}

const ENDPOINTS: Record<LinkRegion, string> = {
  global: 'https://public-operation-hk4e-sg.hoyoverse.com/gacha_info/api/getGachaLog',
  cn: 'https://public-operation-hk4e.mihoyo.com/gacha_info/api/getGachaLog',
};

/** Hosts that serve the history API itself, for links pasted in API form. */
const API_HOSTS: Record<string, LinkRegion> = {
  'public-operation-hk4e-sg.hoyoverse.com': 'global',
  'hk4e-api-os.hoyoverse.com': 'global',
  'public-operation-hk4e.mihoyo.com': 'cn',
  'hk4e-api.mihoyo.com': 'cn',
};

/** Parameters worth copying from the in-game link to the API request. */
const FORWARDED_PARAMS = [
  'authkey_ver',
  'sign_type',
  'init_type',
  'gacha_id',
  'timestamp',
  'lang',
  'device_type',
  'game_version',
  'plat_type',
  'region',
  'game_biz',
] as const;

const REGION_OFFSETS: Record<string, number> = {
  os_usa: -5,
  os_euro: 1,
  os_asia: 8,
  os_cht: 8,
  cn_gf01: 8,
  cn_qd01: 8,
};

/** Server time zone (hours from UTC) for a HoYoverse region id, if known. */
export function regionTimezone(region: string | null | undefined): number | null {
  return region && region in REGION_OFFSETS ? REGION_OFFSETS[region] : null;
}

/** Finds the wish link inside pasted text, which may include other words or log noise. */
export function extractLink(raw: string): string | null {
  const urls = raw.match(/https?:\/\/[^\s"'<>`]+/gi);
  if (!urls) return null;
  const chosen = urls.find((url) => /[?&]authkey=/i.test(url)) ?? urls[0];
  return chosen.replace(/[),.;]+$/, '');
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Reads the query string without treating "+" as a space. Auth keys are base64 and can
 * contain a literal "+", which URLSearchParams would corrupt.
 */
function readQuery(url: URL): Map<string, string> {
  const query = new Map<string, string>();
  for (const part of url.search.replace(/^\?/, '').split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const key = safeDecode(eq === -1 ? part : part.slice(0, eq));
    const value = eq === -1 ? '' : safeDecode(part.slice(eq + 1));
    if (!query.has(key)) query.set(key, value);
  }
  return query;
}

function regionFromQuery(query: Map<string, string>): LinkRegion | null {
  const biz = query.get('game_biz');
  if (biz === 'hk4e_global') return 'global';
  if (biz === 'hk4e_cn') return 'cn';
  const region = query.get('region') ?? '';
  if (region.startsWith('os_')) return 'global';
  if (region.startsWith('cn_')) return 'cn';
  return null;
}

const fail = (message: string): WishLinkError => ({ ok: false, message });

/** Validates a pasted wish link and turns it into the pieces needed to call the history API. */
export function parseWishLink(raw: string): ParsedWishLink | WishLinkError {
  if (!raw.trim()) return fail('Paste your wish link first.');

  const candidate = extractLink(raw);
  if (!candidate) return fail('That does not look like a link. It should start with https://');

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return fail('That link is not valid. Copy it again from Ascent.');
  }
  if (url.protocol !== 'https:') return fail('Only secure links (https://) are supported.');
  if (url.username || url.password) return fail('That link is not a HoYoverse wish link.');

  const query = readQuery(url);
  const authkey = query.get('authkey');
  if (!authkey) {
    return fail('This link has no authkey. Open Wish History in the game again and copy a fresh link.');
  }

  const host = url.hostname.toLowerCase();
  let region: LinkRegion | null = API_HOSTS[host] ?? null;

  if (region) {
    if (!/\/gacha_info\/api\/getGachaLog\/?$/i.test(url.pathname)) {
      return fail('That is not a wish history link. Copy the link from Wish History.');
    }
  } else {
    const isHoyoHost = host.endsWith('.hoyoverse.com') || host.endsWith('.mihoyo.com');
    const isEventPage = /\/event\/[^/]+\/index\.html$/i.test(url.pathname);
    if (!isHoyoHost || !isEventPage) return fail('That is not a HoYoverse wish link.');
    region = regionFromQuery(query);
    if (!region) return fail('This link is missing its server region. Copy a fresh link from Wish History.');
  }

  const params: Record<string, string> = {
    authkey_ver: '1',
    sign_type: '2',
    game_biz: region === 'global' ? 'hk4e_global' : 'hk4e_cn',
  };
  for (const name of FORWARDED_PARAMS) {
    const value = query.get(name);
    if (value) params[name] = value;
  }
  params.auth_appid = 'webview_gacha';
  // English names keep records consistent and let icons be matched by name.
  if (region === 'global') params.lang = 'en';

  return { ok: true, region, endpoint: ENDPOINTS[region], authkey, params };
}
