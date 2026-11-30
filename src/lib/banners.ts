import type { GachaType } from '../../shared/relay-types.ts';
import { normalizeName } from './names';

export type BannerKey = 'character' | 'weapon' | 'standard' | 'chronicled' | 'beginner';

export interface BannerInfo {
  key: BannerKey;
  label: string;
  short: string;
  blurb: string;
  /** Banner id used when requesting this banner's history. */
  gachaType: GachaType;
  /** Pull on which a 5★ is guaranteed. 0 means pity is not tracked. */
  hardPity: number;
  /** Pull on which the 5★ chance starts to climb steeply. */
  softPity: number;
  /** True when a 5★ can be a "lost 50/50" standard item. */
  fiftyFifty: boolean;
  /** CSS colour for this banner, defined per theme in index.css. */
  accent: string;
}

export const BANNER_ORDER: readonly BannerKey[] = ['character', 'weapon', 'standard', 'chronicled', 'beginner'];

export const BANNERS: Record<BannerKey, BannerInfo> = {
  character: {
    key: 'character',
    label: 'Character Event',
    short: 'Character',
    blurb: 'Limited-time featured characters',
    gachaType: '301',
    hardPity: 90,
    softPity: 74,
    fiftyFifty: true,
    accent: 'var(--b-character)',
  },
  weapon: {
    key: 'weapon',
    label: 'Weapon Event',
    short: 'Weapon',
    blurb: 'Limited-time featured weapons',
    gachaType: '302',
    hardPity: 80,
    softPity: 63,
    fiftyFifty: true,
    accent: 'var(--b-weapon)',
  },
  standard: {
    key: 'standard',
    label: 'Standard',
    short: 'Standard',
    blurb: 'The permanent banner',
    gachaType: '200',
    hardPity: 90,
    softPity: 74,
    fiftyFifty: false,
    accent: 'var(--b-standard)',
  },
  chronicled: {
    key: 'chronicled',
    label: 'Chronicled',
    short: 'Chronicled',
    blurb: 'Choose your own featured item',
    gachaType: '500',
    hardPity: 90,
    softPity: 74,
    fiftyFifty: false,
    accent: 'var(--b-chronicled)',
  },
  beginner: {
    key: 'beginner',
    label: 'Beginners’ Wish',
    short: 'Beginner',
    blurb: 'Your first 20 wishes',
    gachaType: '100',
    hardPity: 0,
    softPity: 0,
    fiftyFifty: false,
    accent: 'var(--b-beginner)',
  },
};

// 400 is the second character banner; it shares pity with 301.
const BANNER_BY_GACHA_TYPE = new Map<string, BannerKey>([
  ['100', 'beginner'],
  ['200', 'standard'],
  ['301', 'character'],
  ['400', 'character'],
  ['302', 'weapon'],
  ['500', 'chronicled'],
]);

export function bannerOfGachaType(gachaType: string): BannerKey | null {
  return BANNER_BY_GACHA_TYPE.get(gachaType) ?? null;
}

export function isBannerKey(value: string | undefined): value is BannerKey {
  return value !== undefined && (BANNER_ORDER as readonly string[]).includes(value);
}

/**
 * 5★ items that can drop from the standard banner. Getting one of these on an event banner
 * counts as losing the 50/50 (or the 75/25 on the weapon banner).
 * Update when HoYoverse adds a character to the permanent pool.
 */
export const STANDARD_FIVE_STAR_CHARACTERS = [
  'Diluc',
  'Jean',
  'Keqing',
  'Mona',
  'Qiqi',
  'Tighnari',
  'Dehya',
  'Yumemizuki Mizuki',
] as const;

export const STANDARD_FIVE_STAR_WEAPONS = [
  "Amos' Bow",
  'Aquila Favonia',
  'Lost Prayer to the Sacred Winds',
  'Primordial Jade Winged-Spear',
  'Skyward Atlas',
  'Skyward Blade',
  'Skyward Harp',
  'Skyward Pride',
  'Skyward Spine',
  "Wolf's Gravestone",
] as const;

const STANDARD_FIVE_STARS = new Set(
  [...STANDARD_FIVE_STAR_CHARACTERS, ...STANDARD_FIVE_STAR_WEAPONS].map(normalizeName),
);

export function isStandardFiveStar(name: string): boolean {
  return STANDARD_FIVE_STARS.has(normalizeName(name));
}
