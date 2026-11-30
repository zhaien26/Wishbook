import {
  PAGE_SIZE,
  type RelayErrorCode,
  type RelayRecord,
  type RelayRequest,
  type RelayResponse,
} from '../../shared/relay-types.ts';
import { regionTimezone } from '../../shared/wish-link.ts';
import { BANNER_ORDER, BANNERS, bannerOfGachaType, type BannerKey } from './banners';
import { inferKind } from './catalog';
import type { Pull } from './types';

export type ImportErrorCode = RelayErrorCode | 'RELAY_MISSING' | 'ABORTED' | 'MIXED_ACCOUNTS';

export class ImportError extends Error {
  /** What was saved before the problem, so the screen can say so. */
  summary?: ImportSummary;

  constructor(
    readonly code: ImportErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export type BannerState = 'waiting' | 'loading' | 'done';

export interface ImportProgress {
  current: BannerKey | null;
  banners: Record<BannerKey, { state: BannerState; fetched: number }>;
}

export interface BannerBatch {
  uid: string;
  banner: BannerKey;
  pulls: Pull[];
  timezone: number | null;
  region: string | null;
}

export interface ImportSummary {
  /** Null when HoYoverse returned no wishes at all. */
  uid: string | null;
  banners: Record<BannerKey, { fetched: number; added: number }>;
  totalAdded: number;
}

export interface ImportOptions {
  /** Ids already saved for an account. Lets a quick update stop at what is already known. */
  getKnownIds?: (uid: string) => ReadonlySet<string>;
  /** Fetch every page even when the newest ones are already saved. */
  full?: boolean;
  signal?: AbortSignal;
  onProgress?: (progress: ImportProgress) => void;
  /** Called once per banner after all its pages arrived, so a later failure keeps earlier banners. */
  onBatch?: (batch: BannerBatch) => void | Promise<void>;
  callRelay?: (request: RelayRequest, signal?: AbortSignal) => Promise<RelayResponse>;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

/** HoYoverse answers "visit too frequently" when requests come too fast. */
export const REQUEST_DELAY_MS = 500;
export const RATE_LIMIT_BACKOFF_MS = 2_000;
const MAX_RETRIES = 4;
/** Safety stop: 250 pages is 5,000 records on a single banner. */
const MAX_PAGES = 250;

export function recordToPull(record: RelayRecord): Pull | null {
  const rank = Number(record.rankType);
  if (rank !== 3 && rank !== 4 && rank !== 5) return null;
  if (!bannerOfGachaType(record.gachaType)) return null;
  return {
    id: record.id,
    gachaType: record.gachaType,
    itemId: record.itemId,
    name: record.name,
    kind: inferKind(record.itemType, record.itemId, record.name),
    rank,
    time: record.time,
  };
}

const abortError = () => new ImportError('ABORTED', 'Import cancelled.');

function sleepFor(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

const isRelayResponse = (value: unknown): value is RelayResponse =>
  typeof value === 'object' && value !== null && typeof (value as { ok?: unknown }).ok === 'boolean';

/** Calls this site's own relay. The link travels in the request body, never in the URL. */
async function callRelayOverHttp(request: RelayRequest, signal?: AbortSignal): Promise<RelayResponse> {
  let response: Response;
  try {
    response = await fetch('/api/relay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal,
    });
  } catch {
    if (signal?.aborted) throw abortError();
    throw new ImportError('RELAY_MISSING', 'Could not reach the import service. Check your connection and try again.');
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!isRelayResponse(body)) {
    throw new ImportError(
      'RELAY_MISSING',
      'The import service is not running on this site. Importing from a link needs the relay that comes with Wishbook; you can still import a UIGF file.',
    );
  }
  return body;
}

const emptyProgress = (): ImportProgress => ({
  current: null,
  banners: Object.fromEntries(BANNER_ORDER.map((key) => [key, { state: 'waiting', fetched: 0 }])) as ImportProgress['banners'],
});

const emptySummary = (): ImportSummary => ({
  uid: null,
  banners: Object.fromEntries(BANNER_ORDER.map((key) => [key, { fetched: 0, added: 0 }])) as ImportSummary['banners'],
  totalAdded: 0,
});

/**
 * Downloads wish history for every banner through the relay.
 * Each banner is handed to onBatch only once it is complete, so an interrupted import never
 * leaves a banner with a hole in its history.
 */
export async function importWishes(link: string, options: ImportOptions = {}): Promise<ImportSummary> {
  const {
    getKnownIds,
    full = false,
    signal,
    onProgress,
    onBatch,
    callRelay = callRelayOverHttp,
    sleep = sleepFor,
  } = options;

  const progress = emptyProgress();
  const summary = emptySummary();
  const emit = () =>
    onProgress?.({ current: progress.current, banners: structuredClone(progress.banners) });
  let requests = 0;

  const requestPage = async (request: RelayRequest) => {
    for (let attempt = 0; ; attempt += 1) {
      if (signal?.aborted) throw abortError();
      if (requests > 0) await sleep(REQUEST_DELAY_MS, signal);
      requests += 1;

      const response = await callRelay(request, signal);
      if (response.ok) return response;
      if (response.code === 'RATE_LIMITED' && attempt < MAX_RETRIES) {
        await sleep(RATE_LIMIT_BACKOFF_MS * 2 ** attempt, signal);
        continue;
      }
      throw new ImportError(response.code, response.message);
    }
  };

  try {
    let uid: string | null = null;

    for (const banner of BANNER_ORDER) {
      progress.current = banner;
      progress.banners[banner].state = 'loading';
      emit();

      const collected: Pull[] = [];
      let timezone: number | null = null;
      let region: string | null = null;
      let endId = '0';

      for (let page = 0; page < MAX_PAGES; page += 1) {
        const response = await requestPage({ link, gachaType: BANNERS[banner].gachaType, endId });
        const { records } = response;
        if (records.length === 0) break;

        const owner = records[0].uid;
        if (!owner) throw new ImportError('UPSTREAM_ERROR', 'HoYoverse sent wishes without an account id.');
        if (uid !== null && owner !== uid) {
          throw new ImportError('MIXED_ACCOUNTS', 'This link returned wishes from two different accounts.');
        }
        uid = owner;
        if (page === 0) {
          timezone = response.regionTimeZone ?? regionTimezone(response.region);
          region = response.region;
        }

        for (const record of records) {
          const pull = recordToPull(record);
          if (pull) collected.push(pull);
        }
        progress.banners[banner].fetched = collected.length;
        emit();

        // Newest first: once a whole page is already saved, everything older is too.
        const known = !full && uid ? getKnownIds?.(uid) : undefined;
        if (known && records.every((record) => known.has(record.id))) break;
        if (records.length < PAGE_SIZE) break;
        endId = records[records.length - 1].id;
      }

      if (uid !== null && collected.length > 0) {
        const known = getKnownIds?.(uid);
        const added = known ? collected.filter((pull) => !known.has(pull.id)).length : collected.length;
        summary.uid = uid;
        summary.banners[banner] = { fetched: collected.length, added };
        summary.totalAdded += added;
        await onBatch?.({ uid, banner, pulls: collected, timezone, region });
      }
      progress.banners[banner].state = 'done';
      emit();
    }

    progress.current = null;
    emit();
    return summary;
  } catch (error) {
    if (error instanceof ImportError) {
      error.summary = summary;
      throw error;
    }
    throw error;
  }
}
