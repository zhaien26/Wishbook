import { describe, expect, it } from 'vitest';
import { extractLink, parseWishLink, regionTimezone } from '../shared/wish-link';

const EVENT_LINK =
  'https://gs.hoyoverse.com/genshin/event/e20190909gacha-v3/index.html?win_mode=fullscreen&authkey_ver=1&sign_type=2' +
  '&auth_appid=webview_gacha&init_type=301&gacha_id=abc123&timestamp=1700000000&lang=id&device_type=mobile' +
  '&game_version=OSRELWin5.0.0_R1&plat_type=android&region=os_asia&authkey=ab%2Bcd%2Fef%3D%3D&game_biz=hk4e_global#/log';

const API_LINK =
  'https://public-operation-hk4e-sg.hoyoverse.com/gacha_info/api/getGachaLog?authkey_ver=1&sign_type=2' +
  '&auth_appid=webview_gacha&lang=en&region=os_usa&gacha_type=301&authkey=KEY%2B1%3D&game_biz=hk4e_global&size=20';

describe('parseWishLink', () => {
  it('reads the in-game event link and targets the global API', () => {
    const parsed = parseWishLink(EVENT_LINK);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.region).toBe('global');
    expect(parsed.endpoint).toBe('https://public-operation-hk4e-sg.hoyoverse.com/gacha_info/api/getGachaLog');
    expect(parsed.authkey).toBe('ab+cd/ef==');
    expect(parsed.params).toMatchObject({
      region: 'os_asia',
      game_biz: 'hk4e_global',
      auth_appid: 'webview_gacha',
      gacha_id: 'abc123',
    });
  });

  it('forces English names on global links but ignores unrelated parameters', () => {
    const parsed = parseWishLink(EVENT_LINK);
    if (!parsed.ok) throw new Error(parsed.message);
    expect(parsed.params.lang).toBe('en');
    expect(parsed.params).not.toHaveProperty('win_mode');
    expect(parsed.params).not.toHaveProperty('authkey');
  });

  it('keeps a literal plus sign in the auth key instead of turning it into a space', () => {
    const parsed = parseWishLink('https://gs.hoyoverse.com/genshin/event/x/index.html?authkey=a+b&game_biz=hk4e_global');
    if (!parsed.ok) throw new Error(parsed.message);
    expect(parsed.authkey).toBe('a+b');
  });

  it('accepts links pasted in API form', () => {
    const parsed = parseWishLink(API_LINK);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.params.region).toBe('os_usa');
  });

  it('routes mainland links to the mainland endpoint without touching lang', () => {
    const parsed = parseWishLink(
      'https://webstatic.mihoyo.com/hk4e/event/e20190909gacha-v3/index.html?authkey=k&game_biz=hk4e_cn&lang=zh-cn',
    );
    if (!parsed.ok) throw new Error(parsed.message);
    expect(parsed.region).toBe('cn');
    expect(parsed.endpoint).toContain('public-operation-hk4e.mihoyo.com');
    expect(parsed.params.lang).toBe('zh-cn');
  });

  it('finds the link inside surrounding text', () => {
    const parsed = parseWishLink(`Here you go:\n"${EVENT_LINK}"\nthanks!`);
    expect(parsed.ok).toBe(true);
  });

  it.each([
    ['empty input', '   '],
    ['no link at all', 'hello there'],
    ['plain http', EVENT_LINK.replace('https://', 'http://')],
    ['no auth key', 'https://gs.hoyoverse.com/genshin/event/x/index.html?game_biz=hk4e_global'],
    ['unrelated site', 'https://example.com/gacha_info/api/getGachaLog?authkey=abc'],
    ['look-alike host', 'https://public-operation-hk4e-sg.hoyoverse.com.evil.example/gacha_info/api/getGachaLog?authkey=abc'],
    ['credentials in the host part', 'https://public-operation-hk4e-sg.hoyoverse.com@evil.example/gacha_info/api/getGachaLog?authkey=abc'],
    ['event page on a stranger domain', 'https://evilhoyoverse.com/genshin/event/x/index.html?authkey=abc&game_biz=hk4e_global'],
    ['api host with the wrong path', 'https://public-operation-hk4e-sg.hoyoverse.com/admin/secrets?authkey=abc'],
    ['event page without a region', 'https://gs.hoyoverse.com/genshin/event/x/index.html?authkey=abc'],
  ])('rejects %s', (_label, input) => {
    const parsed = parseWishLink(input);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message.length).toBeGreaterThan(5);
  });
});

describe('extractLink', () => {
  it('prefers the url that carries an auth key', () => {
    expect(extractLink('see https://github.com/x and https://a.b/c?authkey=1')).toBe('https://a.b/c?authkey=1');
  });

  it('drops trailing punctuation', () => {
    expect(extractLink('(https://a.b/c?authkey=1).')).toBe('https://a.b/c?authkey=1');
  });
});

describe('regionTimezone', () => {
  it('maps known regions and returns null otherwise', () => {
    expect(regionTimezone('os_usa')).toBe(-5);
    expect(regionTimezone('os_euro')).toBe(1);
    expect(regionTimezone('os_asia')).toBe(8);
    expect(regionTimezone('mars')).toBeNull();
    expect(regionTimezone(undefined)).toBeNull();
  });
});
