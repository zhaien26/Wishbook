import { createStore, del, delMany, get, set, type UseStore } from 'idb-keyval';
import type { AccountMeta, Pull } from './types';

/**
 * Everything is saved in the browser's IndexedDB, which has room for tens of thousands of
 * wishes. Nothing here ever leaves the device.
 */

export interface StoredMeta {
  accounts: AccountMeta[];
  activeUid: string | null;
}

export interface Snapshot extends StoredMeta {
  pulls: Record<string, Pull[]>;
}

const META_KEY = 'meta';
const pullsKey = (uid: string) => `pulls:${uid}`;

let database: UseStore | undefined;
const db = () => (database ??= createStore('wishbook', 'data'));

export async function loadSnapshot(): Promise<Snapshot> {
  const meta = (await get<StoredMeta>(META_KEY, db())) ?? { accounts: [], activeUid: null };
  const pulls: Record<string, Pull[]> = {};
  for (const account of meta.accounts) {
    pulls[account.uid] = (await get<Pull[]>(pullsKey(account.uid), db())) ?? [];
  }
  return { ...meta, pulls };
}

export const saveMeta = (meta: StoredMeta) => set(META_KEY, meta, db());

export const savePulls = (uid: string, pulls: Pull[]) => set(pullsKey(uid), pulls, db());

export const deletePulls = (uid: string) => del(pullsKey(uid), db());

export async function deleteEverything(accountIds: readonly string[]): Promise<void> {
  await delMany([META_KEY, ...accountIds.map(pullsKey)], db());
}

/** Asks the browser not to clear saved data when space runs low. Best effort. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
