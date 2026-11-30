import {
  BANNERS,
  STANDARD_FIVE_STAR_CHARACTERS,
  STANDARD_FIVE_STAR_WEAPONS,
  type BannerKey,
} from './banners';
import type { ItemKind, Pull, Rank } from './types';

/** Account id of the built-in sample data. It is not a real UID. */
export const SAMPLE_UID = 'demo';

const LIMITED_CHARACTERS = [
  'Furina',
  'Neuvillette',
  'Nahida',
  'Raiden Shogun',
  'Hu Tao',
  'Zhongli',
  'Kamisato Ayaka',
  'Wanderer',
];
const FEATURED_WEAPONS = [
  'Splendor of Tranquil Waters',
  'Engulfing Lightning',
  'Staff of Homa',
  'Mistsplitter Reforged',
  'Vortex Vanquisher',
  'Elegy for the End',
  'Light of Foliar Incision',
  'Haran Geppaku Futsu',
];
const FOUR_STAR_CHARACTERS = [
  'Bennett',
  'Xingqiu',
  'Xiangling',
  'Fischl',
  'Barbara',
  'Sucrose',
  'Diona',
  'Kuki Shinobu',
  'Chongyun',
  'Yanfei',
  'Rosaria',
  'Gorou',
  'Layla',
  'Kaveh',
  'Dori',
  'Faruzan',
];
const FOUR_STAR_WEAPONS = [
  'The Flute',
  'Sacrificial Sword',
  'Favonius Sword',
  'Favonius Greatsword',
  'Favonius Lance',
  'Favonius Warbow',
  'Favonius Codex',
  'Rainslasher',
  "Dragon's Bane",
  "Lion's Roar",
  'The Stringless',
  'Sacrificial Bow',
  'Sacrificial Fragments',
  'Eye of Perception',
  'The Widsith',
];
const THREE_STAR_WEAPONS = [
  'Slingshot',
  "Sharpshooter's Oath",
  'Raven Bow',
  'Cool Steel',
  'Harbinger of Dawn',
  'Skyrider Sword',
  'Debate Club',
  'Ferrous Shadow',
  'Bloodtainted Greatsword',
  'Black Tassel',
  'White Tassel',
  'Emerald Orb',
  'Magic Guide',
  'Thrilling Tales of Dragon Slayers',
];

/** Every item name the sample can produce, so tests can check each has an icon. */
export const SAMPLE_ITEM_NAMES: readonly string[] = [
  ...LIMITED_CHARACTERS,
  ...FEATURED_WEAPONS,
  ...STANDARD_FIVE_STAR_CHARACTERS,
  ...STANDARD_FIVE_STAR_WEAPONS,
  ...FOUR_STAR_CHARACTERS,
  ...FOUR_STAR_WEAPONS,
  ...THREE_STAR_WEAPONS,
];

const CHARACTER_NAMES = new Set<string>([
  ...LIMITED_CHARACTERS,
  ...STANDARD_FIVE_STAR_CHARACTERS,
  ...FOUR_STAR_CHARACTERS,
]);
const kindOf = (name: string): ItemKind => (CHARACTER_NAMES.has(name) ? 'character' : 'weapon');

/** Small seeded generator so the sample looks the same every time. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY_MS = 86_400_000;
const SERVER_OFFSET_MS = 8 * 3_600_000;

const serverTime = (timestamp: number) =>
  new Date(timestamp + SERVER_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ');

interface Plan {
  banner: BannerKey;
  count: number;
}

const PLANS: Plan[] = [
  { banner: 'character', count: 238 },
  { banner: 'weapon', count: 116 },
  { banner: 'standard', count: 168 },
  { banner: 'chronicled', count: 71 },
  { banner: 'beginner', count: 20 },
];

/** Chance of a 5★ on this pull, using the published soft-pity curve. */
function fiveStarChance(banner: BannerKey, pity: number): number {
  const { hardPity, softPity } = BANNERS[banner];
  if (!hardPity) return 0;
  const base = banner === 'weapon' ? 0.007 : 0.006;
  const step = banner === 'weapon' ? 0.07 : 0.06;
  if (pity >= hardPity) return 1;
  return pity < softPity ? base : Math.min(1, base + step * (pity - softPity + 1));
}

/**
 * Generates a believable wish history: about 600 pulls over the last five months.
 * It is demo data only and is labelled as such everywhere it appears.
 */
export function generateSample(now = Date.now(), seed = 7): Pull[] {
  const random = seeded(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  const start = now - 150 * DAY_MS;
  const pulls: Pull[] = [];

  PLANS.forEach(({ banner, count }, bannerIndex) => {
    const info = BANNERS[banner];
    const sessionCount = Math.max(1, Math.round(count / 8));
    const span = banner === 'beginner' ? 3 * DAY_MS : now - start - 2 * DAY_MS;
    const times = Array.from({ length: sessionCount }, (_, index) =>
      index === sessionCount - 1 && banner !== 'beginner'
        ? now - random() * 2 * DAY_MS
        : start + random() * span,
    ).sort((a, b) => a - b);

    let sinceFive = 0;
    let sinceFour = 0;
    let lastFiveLost: boolean = false;

    for (let index = 0; index < count; index += 1) {
      const time = times[Math.min(sessionCount - 1, Math.floor((index / count) * sessionCount))];
      sinceFive += 1;
      sinceFour += 1;

      let rank: Rank = 3;
      let name: string;
      if (random() < fiveStarChance(banner, sinceFive)) {
        rank = 5;
        sinceFive = 0;
        const windowIndex = Math.floor((time - start) / (21 * DAY_MS));
        if (banner === 'character') {
          const featured: boolean = random() < 0.5 || lastFiveLost;
          name = featured ? LIMITED_CHARACTERS[windowIndex % LIMITED_CHARACTERS.length] : pick(STANDARD_FIVE_STAR_CHARACTERS);
          lastFiveLost = !featured;
        } else if (banner === 'weapon') {
          const featured: boolean = random() < 0.75 || lastFiveLost;
          name = featured
            ? FEATURED_WEAPONS[(windowIndex * 2 + Math.floor(random() * 2)) % FEATURED_WEAPONS.length]
            : pick(STANDARD_FIVE_STAR_WEAPONS);
          lastFiveLost = !featured;
        } else if (banner === 'chronicled') {
          name = random() < 0.5 ? pick(LIMITED_CHARACTERS) : pick(FEATURED_WEAPONS);
        } else {
          name = random() < 0.5 ? pick(STANDARD_FIVE_STAR_CHARACTERS) : pick(STANDARD_FIVE_STAR_WEAPONS);
        }
      } else {
        const fourChance = sinceFour >= 10 ? 1 : sinceFour === 9 ? 0.56 : 0.051;
        if (random() < fourChance) {
          rank = 4;
          sinceFour = 0;
          name = random() < 0.55 ? pick(FOUR_STAR_CHARACTERS) : pick(FOUR_STAR_WEAPONS);
        } else {
          name = pick(THREE_STAR_WEAPONS);
        }
      }

      // Same shape as real record ids: seconds since 1970, then a counter. Unique across banners.
      const sequence = String(bannerIndex * 1_000_000 + index + 1).padStart(9, '0');
      pulls.push({
        id: `${Math.floor(time / 1000)}${sequence}`,
        gachaType: info.gachaType,
        itemId: '',
        name,
        kind: kindOf(name),
        rank,
        time: serverTime(time),
      });
    }
  });

  return pulls;
}
