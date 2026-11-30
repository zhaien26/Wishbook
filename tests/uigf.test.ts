import { describe, expect, it } from 'vitest';
import { exportCsv, exportUigf } from '../src/lib/exporters';
import { annotate } from '../src/lib/stats';
import { parseUigf, UigfError } from '../src/lib/uigf';
import type { AccountMeta, Pull } from '../src/lib/types';

const item = (overrides: Record<string, unknown> = {}) => ({
  uigf_gacha_type: '301',
  gacha_type: '301',
  item_id: '10000089',
  count: '1',
  time: '2026-10-12 21:30:11',
  name: 'Furina',
  item_type: 'Character',
  rank_type: '5',
  id: '1700000000000000001',
  ...overrides,
});

const v4 = (list: unknown[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    info: { export_timestamp: 1700000000, export_app: 'x', export_app_version: '1', version: 'v4.0' },
    hk4e: [{ uid: 800000001, timezone: 8, lang: 'en-us', list, ...extra }],
  });

describe('parseUigf', () => {
  it('reads a v4 file', () => {
    const { accounts, skipped } = parseUigf(v4([item(), item({ id: '1700000000000000002', rank_type: '3', name: 'Slingshot', item_id: '11301', item_type: 'Weapon' })]));
    expect(skipped).toBe(0);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ uid: '800000001', timezone: 8 });
    expect(accounts[0].pulls[0]).toEqual({
      id: '1700000000000000001',
      gachaType: '301',
      itemId: '10000089',
      name: 'Furina',
      kind: 'character',
      rank: 5,
      time: '2026-10-12 21:30:11',
    });
    expect(accounts[0].pulls[1]).toMatchObject({ kind: 'weapon', rank: 3 });
  });

  it('reads several accounts from one v4 file', () => {
    const file = JSON.stringify({
      info: { version: 'v4.0' },
      hk4e: [
        { uid: 800000001, timezone: 8, list: [item()] },
        { uid: 700000002, timezone: -5, list: [item({ id: '1700000000000000009' })] },
      ],
    });
    const { accounts } = parseUigf(file);
    expect(accounts.map((a) => [a.uid, a.timezone])).toEqual([
      ['800000001', 8],
      ['700000002', -5],
    ]);
  });

  it('reads a v3 file with the account in info', () => {
    const file = JSON.stringify({
      info: { uid: '800000001', lang: 'en-us', region_time_zone: 1, uigf_version: 'v3.0' },
      list: [item()],
    });
    const { accounts } = parseUigf(file);
    expect(accounts[0]).toMatchObject({ uid: '800000001', timezone: 1 });
    expect(accounts[0].pulls).toHaveLength(1);
  });

  it('fills in a missing name and rank from the item id', () => {
    const { accounts } = parseUigf(v4([{ gacha_type: '301', item_id: '10000089', time: '2026-10-12 21:30:11', id: '1700000000000000001' }]));
    expect(accounts[0].pulls[0]).toMatchObject({ name: 'Furina', rank: 5, kind: 'character' });
  });

  it('falls back to uigf_gacha_type and keeps banner 400 as it was', () => {
    const { accounts } = parseUigf(
      v4([item({ gacha_type: undefined }), item({ id: '1700000000000000002', gacha_type: '400', uigf_gacha_type: '301' })]),
    );
    expect(accounts[0].pulls.map((p) => p.gachaType)).toEqual(['301', '400']);
  });

  it('skips records it cannot understand and says how many', () => {
    const { accounts, skipped } = parseUigf(
      v4([
        item(),
        item({ id: 'not-a-number' }),
        item({ id: '1700000000000000003', gacha_type: '999' }),
        item({ id: '1700000000000000004', name: 'Totally Unknown', item_id: '', rank_type: '' }),
        'garbage',
      ]),
    );
    expect(accounts[0].pulls).toHaveLength(1);
    expect(skipped).toBe(4);
  });

  it('has no time zone when the file does not say', () => {
    const file = JSON.stringify({ info: {}, hk4e: [{ uid: 800000001, list: [item()] }] });
    expect(parseUigf(file).accounts[0].timezone).toBeNull();
  });

  it.each([
    ['broken JSON', '{nope', /not valid JSON/],
    ['a JSON array', '[]', /does not look like/],
    ['an unrelated object', '{"hello":1}', /does not look like a UIGF/],
    ['only other games', JSON.stringify({ info: {}, hkrpg: [{ uid: 1, list: [] }] }), /no Genshin Impact wishes/],
    ['an account without a UID', JSON.stringify({ info: {}, hk4e: [{ list: [] }] }), /valid UID/],
    ['an account without a list', JSON.stringify({ info: {}, hk4e: [{ uid: 800000001 }] }), /no wish list/],
    ['no accounts', JSON.stringify({ info: {}, hk4e: [] }), /any Genshin Impact accounts/],
  ])('rejects %s with a readable message', (_label, file, message) => {
    expect(() => parseUigf(file)).toThrow(UigfError);
    expect(() => parseUigf(file)).toThrow(message);
  });
});

const meta = (overrides: Partial<AccountMeta> = {}): AccountMeta => ({
  uid: '800000001',
  timezone: 8,
  region: 'os_asia',
  updatedAt: 0,
  ...overrides,
});

const pulls: Pull[] = [
  { id: '1700000000000000001', gachaType: '301', itemId: '', name: 'Furina', kind: 'character', rank: 5, time: '2026-10-12 21:30:11' },
  { id: '1700000000000000002', gachaType: '400', itemId: '', name: 'Bennett', kind: 'character', rank: 4, time: '2026-10-12 21:30:12' },
  { id: '1700000000000000003', gachaType: '302', itemId: '11301', name: 'Slingshot', kind: 'weapon', rank: 3, time: '2026-10-12 21:30:13' },
];

describe('exportUigf', () => {
  it('writes a UIGF v4.0 file that reads back unchanged', () => {
    const file = exportUigf([{ meta: meta(), pulls }], '1.0.0', 1_700_000_000_000);
    const json = JSON.parse(file);
    expect(json.info).toMatchObject({ version: 'v4.0', export_app: 'Wishbook', export_app_version: '1.0.0', export_timestamp: 1_700_000_000 });
    expect(json.hk4e[0]).toMatchObject({ uid: 800000001, timezone: 8, lang: 'en-us' });

    const roundTrip = parseUigf(file).accounts[0];
    expect(roundTrip.uid).toBe('800000001');
    expect(roundTrip.pulls.map((p) => [p.id, p.gachaType, p.name, p.rank, p.kind])).toEqual(
      pulls.map((p) => [p.id, p.gachaType, p.name, p.rank, p.kind]),
    );
  });

  it('folds banner 400 into 301 for uigf_gacha_type but keeps the original gacha_type', () => {
    const list = JSON.parse(exportUigf([{ meta: meta(), pulls }], '1')).hk4e[0].list;
    expect(list[1]).toMatchObject({ gacha_type: '400', uigf_gacha_type: '301' });
  });

  it('fills a missing item id from the catalog but keeps one the data already has', () => {
    const list = JSON.parse(exportUigf([{ meta: meta(), pulls }], '1')).hk4e[0].list;
    expect(list[0].item_id).toBe('10000089');
    expect(list[2].item_id).toBe('11301');
  });

  it('leaves the sample account out', () => {
    const file = exportUigf([{ meta: meta({ uid: 'demo', demo: true }), pulls }, { meta: meta(), pulls }], '1');
    expect(JSON.parse(file).hk4e).toHaveLength(1);
  });

  it('works out the time zone from the region when it was not saved', () => {
    const file = exportUigf([{ meta: meta({ timezone: null, region: 'os_usa' }), pulls }], '1');
    expect(JSON.parse(file).hk4e[0].timezone).toBe(-5);
    const unknown = exportUigf([{ meta: meta({ timezone: null, region: null }), pulls }], '1');
    expect(JSON.parse(unknown).hk4e[0].timezone).toBe(8);
  });
});

describe('exportCsv', () => {
  it('writes a header, one row per pull, and the 50/50 result', () => {
    const rows = annotate(pulls);
    const csv = exportCsv([...rows.character, ...rows.weapon]);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('Banner,Number,Time,Name,Type,Rarity,Pity,Result,Id');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe('Character Event,1,2026-10-12 21:30:11,Furina,Character,5,1,Won 50/50,1700000000000000001');
  });

  it('quotes names that contain commas or quotes', () => {
    const tricky: Pull = { ...pulls[2], name: 'The "Odd", Blade', gachaType: '200' };
    const csv = exportCsv(annotate([tricky]).standard);
    expect(csv).toContain('"The ""Odd"", Blade"');
  });
});
