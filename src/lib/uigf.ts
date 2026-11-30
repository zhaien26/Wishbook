import { bannerOfGachaType } from './banners';
import { findItem, findItemById, inferKind } from './catalog';
import type { Pull, Rank } from './types';

/**
 * Reading UIGF files, the standard format wish trackers use to move history between apps.
 * Versions 3.x (one account per file) and 4.x (several accounts, several games) are supported.
 */

export interface UigfAccount {
  uid: string;
  timezone: number | null;
  pulls: Pull[];
}

export interface ParsedUigf {
  accounts: UigfAccount[];
  /** Records that were present but could not be understood. */
  skipped: number;
}

export class UigfError extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

function toPull(item: unknown): Pull | null {
  if (!isRecord(item)) return null;

  const id = text(item.id);
  const time = text(item.time);
  const gachaType = text(item.gacha_type) || text(item.uigf_gacha_type);
  if (!/^\d{1,20}$/.test(id) || !time || !bannerOfGachaType(gachaType)) return null;

  const itemId = text(item.item_id);
  let name = text(item.name);
  const known = (name ? findItem(name) : undefined) ?? (itemId ? findItemById(itemId) : undefined);
  if (!name && known) name = known.name;

  // Newer files may leave rank out, so fall back to what we know about the item.
  const written = Number(text(item.rank_type));
  const rank = (written === 3 || written === 4 || written === 5 ? written : known?.rank) as Rank | undefined;
  if (!name || (rank !== 3 && rank !== 4 && rank !== 5)) return null;

  return { id, gachaType, itemId, name, kind: inferKind(text(item.item_type), itemId, name), rank, time };
}

function readAccount(uid: unknown, timezone: unknown, list: unknown): { account: UigfAccount; skipped: number } {
  const uidText = text(uid);
  if (!/^\d{5,12}$/.test(uidText)) throw new UigfError('This file has an account without a valid UID.');
  if (!Array.isArray(list)) throw new UigfError(`Account ${uidText} has no wish list.`);

  const pulls: Pull[] = [];
  let skipped = 0;
  for (const item of list) {
    const pull = toPull(item);
    if (pull) pulls.push(pull);
    else skipped += 1;
  }
  const zone = Number(timezone);
  return {
    account: { uid: uidText, timezone: timezone !== undefined && Number.isFinite(zone) ? zone : null, pulls },
    skipped,
  };
}

export function parseUigf(source: string): ParsedUigf {
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    throw new UigfError('This file is not valid JSON, so it cannot be a UIGF export.');
  }
  if (!isRecord(data)) throw new UigfError('This file does not look like a UIGF export.');

  const accounts: UigfAccount[] = [];
  let skipped = 0;
  const collect = (uid: unknown, timezone: unknown, list: unknown) => {
    const result = readAccount(uid, timezone, list);
    accounts.push(result.account);
    skipped += result.skipped;
  };

  const info = isRecord(data.info) ? data.info : {};
  if (Array.isArray(data.hk4e)) {
    // UIGF v4: { info, hk4e: [{ uid, timezone, list }] }
    for (const entry of data.hk4e) {
      if (!isRecord(entry)) throw new UigfError('This file has a malformed account entry.');
      collect(entry.uid, entry.timezone, entry.list);
    }
  } else if (Array.isArray(data.list) && info.uid !== undefined) {
    // UIGF v2/v3: { info: { uid, region_time_zone }, list }
    collect(info.uid, info.region_time_zone, data.list);
  } else if ('hkrpg' in data || 'nap' in data) {
    throw new UigfError('This file has no Genshin Impact wishes in it. Wishbook only reads Genshin Impact data.');
  } else {
    throw new UigfError('This does not look like a UIGF export. Export your history as UIGF (JSON) from the other app.');
  }

  if (accounts.length === 0) throw new UigfError('This file does not contain any Genshin Impact accounts.');
  return { accounts, skipped };
}
