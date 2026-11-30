import { describe, expect, it, vi } from 'vitest';
import { BANNERS, bannerOfGachaType, isBannerKey, isStandardFiveStar } from '../src/lib/banners';
import { findItem, findItemById, inferKind, refreshCatalog } from '../src/lib/catalog';
import { mergePulls } from '../src/lib/merge';
import { generateSample, SAMPLE_ITEM_NAMES } from '../src/lib/sample';
import { annotate, analyze } from '../src/lib/stats';
import type { Pull } from '../src/lib/types';

describe('banners', () => {
  it('maps every API banner id, including the second character banner', () => {
    expect(bannerOfGachaType('301')).toBe('character');
    expect(bannerOfGachaType('400')).toBe('character');
    expect(bannerOfGachaType('302')).toBe('weapon');
    expect(bannerOfGachaType('200')).toBe('standard');
    expect(bannerOfGachaType('500')).toBe('chronicled');
    expect(bannerOfGachaType('100')).toBe('beginner');
    expect(bannerOfGachaType('999')).toBeNull();
    expect(bannerOfGachaType('constructor')).toBeNull();
  });

  it('validates banner keys', () => {
    expect(isBannerKey('weapon')).toBe(true);
    expect(isBannerKey('nope')).toBe(false);
    expect(isBannerKey(undefined)).toBe(false);
  });

  it('knows the standard pool, including the newest additions', () => {
    for (const name of ['Diluc', 'Jean', 'Keqing', 'Mona', 'Qiqi', 'Tighnari', 'Dehya', 'Yumemizuki Mizuki']) {
      expect(isStandardFiveStar(name)).toBe(true);
    }
    expect(isStandardFiveStar("Amos’ Bow")).toBe(true);
    expect(isStandardFiveStar('Furina')).toBe(false);
    expect(isStandardFiveStar('Summit Shaper')).toBe(false);
  });

  it('uses 90 as hard pity for characters and 80 for weapons', () => {
    expect(BANNERS.character.hardPity).toBe(90);
    expect(BANNERS.weapon.hardPity).toBe(80);
  });
});

describe('catalog', () => {
  it('finds items regardless of case, curly apostrophes and spacing', () => {
    expect(findItem('FURINA')?.id).toBe(10000089);
    expect(findItem("  amos’  bow ")?.kind).toBe('weapon');
    expect(findItem('Nobody Here')).toBeUndefined();
  });

  it('respects the requested kind', () => {
    expect(findItem('Furina', 'character')).toBeDefined();
    expect(findItem('Furina', 'weapon')).toBeUndefined();
  });

  it('finds items by id', () => {
    expect(findItemById('10000089')?.name).toBe('Furina');
    expect(findItemById(10000089)?.icon).toBe('UI_AvatarIcon_Furina');
    expect(findItemById('1')).toBeUndefined();
  });

  it('works out whether something is a character or a weapon', () => {
    expect(inferKind('Character', '', 'x')).toBe('character');
    expect(inferKind('weapons', '', 'x')).toBe('weapon');
    expect(inferKind('???', '10000089', 'x')).toBe('character');
    expect(inferKind('???', '11301', 'x')).toBe('weapon');
    expect(inferKind('', '', 'Furina')).toBe('character');
    expect(inferKind('', '', 'Nobody Here')).toBe('unknown');
  });

  it('adds newly released items from the live list and ignores a broken answer', async () => {
    const make = (count: number, prefix: string, base: number) =>
      Object.fromEntries(
        Array.from({ length: count }, (_, index) => [
          String(base + index),
          { id: base + index, rank: 5, name: `${prefix} ${index}`, icon: `UI_${prefix}_${index}` },
        ]),
      );
    const answer = (kind: string) =>
      new Response(JSON.stringify({ data: { items: kind.endsWith('avatar') ? make(60, 'Hero', 20000000) : make(110, 'Blade', 30000) } }));
    const fetchMock = vi.fn(async (url: string | URL | Request) => answer(String(url)));

    expect(await refreshCatalog(fetchMock as unknown as typeof fetch)).toBe(true);
    expect(findItem('Hero 7', 'character')?.icon).toBe('UI_Hero_7');
    expect(findItem('Blade 9', 'weapon')?.id).toBe(30009);

    const tooSmall = vi.fn(async () => new Response(JSON.stringify({ data: { items: {} } })));
    expect(await refreshCatalog(tooSmall as unknown as typeof fetch)).toBe(false);
    const failing = vi.fn(async () => {
      throw new Error('offline');
    });
    expect(await refreshCatalog(failing as unknown as typeof fetch)).toBe(false);
  });
});

const make = (id: string, name = 'Slingshot'): Pull => ({
  id,
  gachaType: '301',
  itemId: '',
  name,
  kind: 'weapon',
  rank: 3,
  time: '2026-10-01 12:00:00',
});

describe('mergePulls', () => {
  it('adds only new records and keeps everything in id order', () => {
    const existing = [make('1700000000000000002'), make('1700000000000000004')];
    const incoming = [make('1700000000000000003'), make('1700000000000000004', 'Different'), make('1700000000000000001')];
    const { merged, added } = mergePulls(existing, incoming);
    expect(added).toBe(2);
    expect(merged.map((p) => p.id)).toEqual([
      '1700000000000000001',
      '1700000000000000002',
      '1700000000000000003',
      '1700000000000000004',
    ]);
    // A record that is already saved is never overwritten.
    expect(merged.find((p) => p.id === '1700000000000000004')!.name).toBe('Slingshot');
  });

  it('reports nothing added when everything is known, and ignores duplicates inside the batch', () => {
    const existing = [make('1700000000000000001')];
    expect(mergePulls(existing, existing).added).toBe(0);
    expect(mergePulls([], [make('1700000000000000009'), make('1700000000000000009')]).added).toBe(1);
  });
});

describe('sample data', () => {
  const now = Date.UTC(2026, 10, 30, 12);
  const sample = generateSample(now);

  it('is the same every time for a given moment', () => {
    expect(generateSample(now)).toEqual(sample);
  });

  it('has realistic size, unique ids and valid fields', () => {
    expect(sample.length).toBeGreaterThan(500);
    expect(new Set(sample.map((p) => p.id)).size).toBe(sample.length);
    for (const entry of sample) {
      expect(entry.id).toMatch(/^\d{19}$/);
      expect([3, 4, 5]).toContain(entry.rank);
      expect(entry.time).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
      expect(bannerOfGachaType(entry.gachaType)).not.toBeNull();
    }
  });

  it('covers every banner and never breaks the pity rules', () => {
    const banners = annotate(sample);
    const { summaries } = analyze(sample);
    for (const key of ['character', 'weapon', 'standard', 'chronicled', 'beginner'] as const) {
      expect(banners[key].length).toBeGreaterThan(0);
      const { hardPity } = BANNERS[key];
      for (const entry of banners[key].filter((p) => p.rank === 5)) expect(entry.pity).toBeLessThanOrEqual(hardPity);
      for (const entry of banners[key].filter((p) => p.rank === 4)) expect(entry.pity).toBeLessThanOrEqual(10);
    }
    expect(summaries.beginner.fiveStars).toHaveLength(0);
    expect(summaries.character.fiveStars.length).toBeGreaterThan(0);
  });

  it('only uses items that have icons', () => {
    const missing = SAMPLE_ITEM_NAMES.filter((name) => !findItem(name));
    expect(missing).toEqual([]);
  });

  it('keeps the newest pull recent', () => {
    const newest = sample.map((p) => p.time).sort().at(-1)!;
    const hoursAgo = (now - Date.parse(newest.replace(' ', 'T') + '+08:00')) / 3_600_000;
    expect(hoursAgo).toBeGreaterThanOrEqual(0);
    expect(hoursAgo).toBeLessThan(72);
  });
});
