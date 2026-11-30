import snapshot from '../data/catalog.json';
import { normalizeName } from './names';
import type { ItemKind } from './types';

export interface CatalogItem {
  id: number;
  rank: number;
  name: string;
  icon: string;
  kind: 'character' | 'weapon';
}

/** [id, rank, name, icon] */
type Row = [number, number, string, string];
interface CatalogData {
  characters: Row[];
  weapons: Row[];
}

const SOURCE = 'https://gi.yatta.moe/api/v2/en';
const ICON_BASE = 'https://gi.yatta.moe/assets/UI';
const CACHE_KEY = 'wishbook:catalog:v1';
const ATTEMPT_KEY = 'wishbook:catalog:attempt';
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const RETRY_AFTER_MS = 60 * 60 * 1000;

const byName = new Map<string, CatalogItem>();
const byId = new Map<number, CatalogItem>();
const listeners = new Set<() => void>();
let version = 0;

function absorb(data: CatalogData): void {
  for (const [kind, rows] of [
    ['character', data.characters],
    ['weapon', data.weapons],
  ] as const) {
    for (const [id, rank, name, icon] of rows) {
      const item: CatalogItem = { id, rank, name, icon, kind };
      byName.set(`${kind}:${normalizeName(name)}`, item);
      byId.set(id, item);
    }
  }
}

function readStorage<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the catalog still works for this session.
  }
}

interface CachedCatalog {
  savedAt: number;
  data: CatalogData;
}

function readCache(): CachedCatalog | null {
  const cached = readStorage<CachedCatalog>(CACHE_KEY);
  const valid =
    typeof cached?.savedAt === 'number' && Array.isArray(cached.data?.characters) && Array.isArray(cached.data?.weapons);
  return valid ? cached : null;
}

// The bundled snapshot works offline; a fresher copy saved by refreshCatalog() layers on top of it.
absorb(snapshot as unknown as CatalogData);
const cached = readCache();
if (cached) absorb(cached.data);

export const iconUrl = (icon: string) => `${ICON_BASE}/${icon}.png`;

/** Looks an item up by its English name. Without a kind, characters are tried before weapons. */
export function findItem(name: string, kind: ItemKind = 'unknown'): CatalogItem | undefined {
  const key = normalizeName(name);
  if (kind !== 'unknown') return byName.get(`${kind}:${key}`);
  return byName.get(`character:${key}`) ?? byName.get(`weapon:${key}`);
}

export function findItemById(id: string | number): CatalogItem | undefined {
  return byId.get(Number(id));
}

/** Works out whether an item is a character or weapon from whatever the source provided. */
export function inferKind(itemType: string, itemId: string, name: string): ItemKind {
  const type = itemType.trim().toLowerCase();
  if (type === 'character' || type === 'characters') return 'character';
  if (type === 'weapon' || type === 'weapons') return 'weapon';
  if (/^\d{8}$/.test(itemId)) return 'character';
  if (/^\d{5}$/.test(itemId)) return 'weapon';
  return findItem(name)?.kind ?? 'unknown';
}

/** Bumps whenever new items arrive, so views can re-render with fresh icons. */
export const getCatalogVersion = () => version;

export function subscribeCatalog(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function loadRows(fetchImpl: typeof fetch, kind: 'avatar' | 'weapon', minRank: number): Promise<Row[]> {
  const response = await fetchImpl(`${SOURCE}/${kind}`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const json = (await response.json()) as { data?: { items?: Record<string, Record<string, unknown>> } };
  const items = Object.values(json.data?.items ?? {});
  return items
    .filter((item) => Number(item.rank) >= minRank && typeof item.name === 'string' && typeof item.icon === 'string')
    .map((item) => [Number(item.id), Number(item.rank), item.name as string, item.icon as string] as Row);
}

/**
 * Pulls the latest character and weapon list so new releases get icons without a redeploy.
 * Runs at most every few days, fails silently, and never blocks the app.
 */
export async function refreshCatalog(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const fresh = readCache();
  if (fresh && Date.now() - fresh.savedAt < MAX_AGE_MS) return false;
  const attempt = readStorage<number>(ATTEMPT_KEY);
  if (attempt && Date.now() - attempt < RETRY_AFTER_MS) return false;
  writeStorage(ATTEMPT_KEY, Date.now());

  try {
    const [characters, weapons] = await Promise.all([
      loadRows(fetchImpl, 'avatar', 4),
      loadRows(fetchImpl, 'weapon', 3),
    ]);
    if (characters.length < 50 || weapons.length < 100) return false;
    const data = { characters, weapons };
    absorb(data);
    writeStorage(CACHE_KEY, { savedAt: Date.now(), data } satisfies CachedCatalog);
    version += 1;
    listeners.forEach((listener) => listener());
    return true;
  } catch {
    return false;
  }
}
