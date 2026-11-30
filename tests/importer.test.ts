import { describe, expect, it, vi } from 'vitest';
import type { RelayRecord, RelayRequest, RelayResponse } from '../shared/relay-types';
import {
  ImportError,
  REQUEST_DELAY_MS,
  RATE_LIMIT_BACKOFF_MS,
  importWishes,
  recordToPull,
  type BannerBatch,
} from '../src/lib/importer';

const UID = '800000001';

/** Newest-first ids, like the real API. */
function history(gachaType: string, count: number, uid = UID): RelayRecord[] {
  return Array.from({ length: count }, (_, index) => ({
    id: String(1700000000000000000n + BigInt(1000 - index + (gachaType === '302' ? 5000 : 0))),
    uid,
    gachaType,
    itemId: '',
    name: index % 7 === 0 ? 'Bennett' : 'Slingshot',
    itemType: index % 7 === 0 ? 'Character' : 'Weapon',
    rankType: index % 7 === 0 ? '4' : '3',
    time: '2026-10-12 21:30:11',
  }));
}

/** A fake relay that serves a fixed history per banner and pages it by end id. */
function fakeRelay(data: Record<string, RelayRecord[]>) {
  const calls: RelayRequest[] = [];
  const callRelay = vi.fn(async (request: RelayRequest): Promise<RelayResponse> => {
    calls.push(request);
    const all = data[request.gachaType] ?? [];
    const older = request.endId && request.endId !== '0' ? all.filter((r) => BigInt(r.id) < BigInt(request.endId!)) : all;
    return { ok: true, records: older.slice(0, 20), regionTimeZone: 8, region: 'os_asia' };
  });
  return { callRelay, calls };
}

const noSleep = vi.fn(async () => {});

describe('recordToPull', () => {
  it('keeps what matters and works out whether it is a character or weapon', () => {
    const pull = recordToPull({ ...history('301', 1)[0], itemType: 'Character', rankType: '5', name: 'Furina' });
    expect(pull).toMatchObject({ gachaType: '301', name: 'Furina', rank: 5, kind: 'character' });
  });

  it('ignores records it cannot place', () => {
    expect(recordToPull({ ...history('301', 1)[0], rankType: '1' })).toBeNull();
    expect(recordToPull({ ...history('301', 1)[0], gachaType: '999' })).toBeNull();
  });
});

describe('importWishes', () => {
  it('walks every page of every banner, newest to oldest', async () => {
    const relay = fakeRelay({ '301': history('301', 45), '302': history('302', 3) });
    const batches: BannerBatch[] = [];

    const summary = await importWishes('LINK', {
      callRelay: relay.callRelay,
      sleep: noSleep,
      onBatch: (batch) => void batches.push(batch),
    });

    const character = relay.calls.filter((call) => call.gachaType === '301');
    expect(character.map((call) => call.endId)).toEqual([
      '0',
      history('301', 45)[19].id,
      history('301', 45)[39].id,
    ]);
    // Banners are requested in a fixed order, one request per page, plus one probe for empty banners.
    expect(relay.calls.map((call) => call.gachaType)).toEqual(['301', '301', '301', '302', '200', '500', '100']);

    expect(summary.uid).toBe(UID);
    expect(summary.banners.character).toEqual({ fetched: 45, added: 45 });
    expect(summary.banners.weapon).toEqual({ fetched: 3, added: 3 });
    expect(summary.banners.standard).toEqual({ fetched: 0, added: 0 });
    expect(summary.totalAdded).toBe(48);

    expect(batches.map((batch) => batch.banner)).toEqual(['character', 'weapon']);
    expect(batches[0]).toMatchObject({ uid: UID, timezone: 8, region: 'os_asia' });
    expect(batches[0].pulls).toHaveLength(45);
  });

  it('never sends the link anywhere but the relay request', async () => {
    const relay = fakeRelay({ '301': history('301', 1) });
    await importWishes('SECRET-LINK', { callRelay: relay.callRelay, sleep: noSleep });
    expect(relay.calls.every((call) => call.link === 'SECRET-LINK')).toBe(true);
  });

  it('waits between requests but not before the first', async () => {
    const relay = fakeRelay({ '301': history('301', 30) });
    const sleep = vi.fn(async () => {});
    await importWishes('LINK', { callRelay: relay.callRelay, sleep });
    expect(sleep).toHaveBeenCalledTimes(relay.calls.length - 1);
    expect(sleep).toHaveBeenCalledWith(REQUEST_DELAY_MS, undefined);
  });

  it('stops at the first page that is already saved on a quick update', async () => {
    const data = { '301': history('301', 100) };
    const known = new Set(data['301'].slice(0, 20).map((record) => record.id));
    const relay = fakeRelay(data);

    const summary = await importWishes('LINK', {
      callRelay: relay.callRelay,
      sleep: noSleep,
      getKnownIds: () => known,
    });

    expect(relay.calls.filter((call) => call.gachaType === '301')).toHaveLength(1);
    expect(summary.banners.character).toEqual({ fetched: 20, added: 0 });
  });

  it('keeps going past saved pages when a full import is requested', async () => {
    const data = { '301': history('301', 100) };
    const known = new Set(data['301'].slice(0, 20).map((record) => record.id));
    const relay = fakeRelay(data);

    const summary = await importWishes('LINK', {
      callRelay: relay.callRelay,
      sleep: noSleep,
      getKnownIds: () => known,
      full: true,
    });

    expect(summary.banners.character).toEqual({ fetched: 100, added: 80 });
  });

  it('fetches new pulls on top of saved ones and stops once it meets them', async () => {
    const data = { '301': history('301', 60) };
    // The oldest 30 are saved, the 30 newest are new. Page 2 mixes both, so it takes a third
    // page (all saved) to be sure nothing older is missing.
    const known = new Set(data['301'].slice(30).map((record) => record.id));
    const relay = fakeRelay(data);

    const summary = await importWishes('LINK', {
      callRelay: relay.callRelay,
      sleep: noSleep,
      getKnownIds: () => known,
    });

    expect(relay.calls.filter((call) => call.gachaType === '301')).toHaveLength(3);
    expect(summary.banners.character.added).toBe(30);
  });

  it('retries when HoYoverse asks to slow down, backing off each time', async () => {
    let failures = 2;
    const calls: RelayRequest[] = [];
    const callRelay = vi.fn(async (request: RelayRequest): Promise<RelayResponse> => {
      calls.push(request);
      if (request.gachaType === '301' && failures-- > 0) {
        return { ok: false, code: 'RATE_LIMITED', message: 'slow down' };
      }
      return { ok: true, records: [], regionTimeZone: null, region: null };
    });
    const sleep = vi.fn(async () => {});

    await importWishes('LINK', { callRelay, sleep });

    expect(sleep).toHaveBeenCalledWith(RATE_LIMIT_BACKOFF_MS, undefined);
    expect(sleep).toHaveBeenCalledWith(RATE_LIMIT_BACKOFF_MS * 2, undefined);
    expect(calls.slice(0, 3).every((call) => call.gachaType === '301')).toBe(true);
  });

  it('gives up after repeated rate limiting', async () => {
    const callRelay = vi.fn(async (): Promise<RelayResponse> => ({ ok: false, code: 'RATE_LIMITED', message: 'slow down' }));
    await expect(importWishes('LINK', { callRelay, sleep: noSleep })).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(callRelay).toHaveBeenCalledTimes(5);
  });

  it('keeps finished banners when a later one fails, and says what was saved', async () => {
    const data = { '301': history('301', 5) };
    const callRelay = vi.fn(async (request: RelayRequest): Promise<RelayResponse> => {
      if (request.gachaType === '302') return { ok: false, code: 'LINK_EXPIRED', message: 'expired' };
      return { ok: true, records: (data[request.gachaType as '301'] ?? []).slice(0, 20), regionTimeZone: 8, region: null };
    });
    const batches: BannerBatch[] = [];

    const error = await importWishes('LINK', {
      callRelay,
      sleep: noSleep,
      onBatch: (batch) => void batches.push(batch),
    }).catch((caught) => caught);

    expect(error).toBeInstanceOf(ImportError);
    expect(error.code).toBe('LINK_EXPIRED');
    expect(batches.map((batch) => batch.banner)).toEqual(['character']);
    expect(error.summary.banners.character.added).toBe(5);
    expect(error.summary.totalAdded).toBe(5);
  });

  it('does not hand over a banner that failed halfway', async () => {
    let page = 0;
    const callRelay = vi.fn(async (): Promise<RelayResponse> => {
      page += 1;
      if (page === 1) return { ok: true, records: history('301', 20), regionTimeZone: 8, region: null };
      return { ok: false, code: 'UPSTREAM_ERROR', message: 'boom' };
    });
    const onBatch = vi.fn();

    await expect(importWishes('LINK', { callRelay, sleep: noSleep, onBatch })).rejects.toMatchObject({ code: 'UPSTREAM_ERROR' });
    expect(onBatch).not.toHaveBeenCalled();
  });

  it('refuses a link that returns two different accounts', async () => {
    const callRelay = vi.fn(async (request: RelayRequest): Promise<RelayResponse> => ({
      ok: true,
      records: history(request.gachaType, 1, request.gachaType === '301' ? UID : '800000002'),
      regionTimeZone: 8,
      region: null,
    }));
    await expect(importWishes('LINK', { callRelay, sleep: noSleep })).rejects.toMatchObject({ code: 'MIXED_ACCOUNTS' });
  });

  it('reports progress as banners complete', async () => {
    const relay = fakeRelay({ '301': history('301', 25) });
    const seen: string[] = [];
    await importWishes('LINK', {
      callRelay: relay.callRelay,
      sleep: noSleep,
      onProgress: (progress) => seen.push(`${progress.current}:${progress.banners.character.state}:${progress.banners.character.fetched}`),
    });
    expect(seen[0]).toBe('character:loading:0');
    expect(seen).toContain('character:loading:20');
    expect(seen).toContain('character:loading:25');
    expect(seen.at(-1)).toBe('null:done:25');
  });

  it('can be cancelled', async () => {
    const controller = new AbortController();
    const relay = fakeRelay({ '301': history('301', 100) });
    const callRelay = vi.fn(async (request: RelayRequest) => {
      controller.abort();
      return relay.callRelay(request);
    });
    await expect(
      importWishes('LINK', { callRelay, signal: controller.signal, sleep: noSleep }),
    ).rejects.toMatchObject({ code: 'ABORTED' });
  });

  it('returns no account when HoYoverse has no wishes at all', async () => {
    const relay = fakeRelay({});
    const onBatch = vi.fn();
    const summary = await importWishes('LINK', { callRelay: relay.callRelay, sleep: noSleep, onBatch });
    expect(summary).toMatchObject({ uid: null, totalAdded: 0 });
    expect(onBatch).not.toHaveBeenCalled();
  });
});
