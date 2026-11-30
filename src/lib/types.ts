export type Rank = 3 | 4 | 5;
export type ItemKind = 'character' | 'weapon' | 'unknown';

/** One wish result, in the shape we store. */
export interface Pull {
  /** HoYoverse record id: a numeric string that grows over time and is unique per record. */
  id: string;
  /** Raw banner id from the API. 301 and 400 are both character banners. */
  gachaType: string;
  /** Game item id. Empty when the API does not provide it. */
  itemId: string;
  name: string;
  kind: ItemKind;
  rank: Rank;
  /** Game-server local time, "YYYY-MM-DD HH:mm:ss". Shown as-is, never converted. */
  time: string;
}

export interface AccountMeta {
  uid: string;
  /** Server offset from UTC in hours, when known. */
  timezone: number | null;
  region: string | null;
  /** Epoch milliseconds of the last time records were added. */
  updatedAt: number;
  /** True for the built-in sample account. */
  demo?: boolean;
}
