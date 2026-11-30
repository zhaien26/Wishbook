/** Banner ids understood by the history API. 301 also returns the second character banner (400). */
export const GACHA_TYPES = ['301', '302', '200', '500', '100'] as const;
export type GachaType = (typeof GACHA_TYPES)[number];

/** The API never returns more than 20 records per request. */
export const PAGE_SIZE = 20;

export interface RelayRequest {
  link: string;
  gachaType: GachaType;
  /** Id of the oldest record seen so far; "0" (or omitted) for the first page. */
  endId?: string;
}

export interface RelayRecord {
  id: string;
  uid: string;
  gachaType: string;
  itemId: string;
  name: string;
  itemType: string;
  rankType: string;
  time: string;
}

export interface RelaySuccess {
  ok: true;
  records: RelayRecord[];
  /** Server time zone as an offset in hours, when HoYoverse reports it. */
  regionTimeZone: number | null;
  /** Server region such as "os_asia", taken from the link when the API omits it. */
  region: string | null;
}

export type RelayErrorCode =
  | 'BAD_REQUEST'
  | 'INVALID_LINK'
  | 'LINK_EXPIRED'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'UNREACHABLE';

export interface RelayFailure {
  ok: false;
  code: RelayErrorCode;
  message: string;
}

export type RelayResponse = RelaySuccess | RelayFailure;
