import { BANNER_ORDER, BANNERS, bannerOfGachaType, isStandardFiveStar, type BannerKey } from './banners';
import type { Pull } from './types';

export const PRIMOGEMS_PER_PULL = 160;

/** How a 5★ on an event banner turned out. "guaranteed" means the previous 5★ was a loss. */
export type Outcome = 'won' | 'lost' | 'guaranteed';

export interface AnnotatedPull extends Pull {
  banner: BannerKey;
  /** Position within its banner, 1 = oldest. */
  number: number;
  /** Pulls since the previous 5★ (for 5★) or 4★ (for 4★), counting this pull. 0 for 3★. */
  pity: number;
  outcome?: Outcome;
}

export interface BannerSummary {
  banner: BannerKey;
  total: number;
  fiveStars: AnnotatedPull[];
  fourStarCount: number;
  threeStarCount: number;
  /** Pulls made since the last 5★ (or in total when there is none yet). */
  currentPity: number;
  /** Pulls made since the last 4★. */
  currentFourPity: number;
  /** True when the next 5★ on this banner is guaranteed to be the featured one. */
  guaranteed: boolean;
  lastFiveStar: AnnotatedPull | null;
  avgPity: number | null;
  bestPity: number | null;
  worstPity: number | null;
  /** Present on banners that have a 50/50. Guaranteed 5★ are not counted in the win rate. */
  fiftyFifty: { won: number; lost: number; guaranteed: number; winRate: number | null } | null;
  primogems: number;
}

export interface Analysis {
  banners: Record<BannerKey, AnnotatedPull[]>;
  summaries: Record<BannerKey, BannerSummary>;
  total: number;
  fiveStars: number;
  fourStars: number;
  threeStars: number;
  primogems: number;
  /** Newest first, across all banners. */
  recentFiveStars: AnnotatedPull[];
}

/** Record ids are same-length digit strings that grow over time, so length then text sorts them. */
export function compareIds(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

const emptyBanners = <T>(make: () => T) =>
  Object.fromEntries(BANNER_ORDER.map((key) => [key, make()])) as Record<BannerKey, T>;

/** Splits pulls by banner (oldest first) and works out pity and 50/50 results for each. */
export function annotate(pulls: readonly Pull[]): Record<BannerKey, AnnotatedPull[]> {
  const result = emptyBanners<AnnotatedPull[]>(() => []);
  const state = emptyBanners(() => ({ sinceFive: 0, sinceFour: 0, lastFiveLost: false }));

  for (const pull of [...pulls].sort((a, b) => compareIds(a.id, b.id))) {
    const banner = bannerOfGachaType(pull.gachaType);
    if (!banner) continue;

    const counters = state[banner];
    counters.sinceFive += 1;
    counters.sinceFour += 1;
    const entry: AnnotatedPull = { ...pull, banner, number: result[banner].length + 1, pity: 0 };

    if (pull.rank === 5) {
      entry.pity = counters.sinceFive;
      counters.sinceFive = 0;
      // A 5★ does not reset the 4★ counter: a 4★ guarantee that lands on a 5★ carries over.
      if (BANNERS[banner].fiftyFifty) {
        const lost = isStandardFiveStar(pull.name);
        entry.outcome = lost ? 'lost' : counters.lastFiveLost ? 'guaranteed' : 'won';
        counters.lastFiveLost = lost;
      }
    } else if (pull.rank === 4) {
      entry.pity = counters.sinceFour;
      counters.sinceFour = 0;
    }
    result[banner].push(entry);
  }
  return result;
}

function lastIndexOfRank(pulls: readonly AnnotatedPull[], rank: number): number {
  for (let i = pulls.length - 1; i >= 0; i -= 1) if (pulls[i].rank === rank) return i;
  return -1;
}

export function summarize(banner: BannerKey, pulls: readonly AnnotatedPull[]): BannerSummary {
  const fiveStars = pulls.filter((pull) => pull.rank === 5);
  const lastFiveIndex = lastIndexOfRank(pulls, 5);
  const lastFourIndex = lastIndexOfRank(pulls, 4);
  const lastFiveStar = lastFiveIndex >= 0 ? pulls[lastFiveIndex] : null;
  const pities = fiveStars.map((pull) => pull.pity);

  let fiftyFifty: BannerSummary['fiftyFifty'] = null;
  if (BANNERS[banner].fiftyFifty) {
    const count = (outcome: string) => fiveStars.filter((pull) => pull.outcome === outcome).length;
    const won = count('won');
    const lost = count('lost');
    fiftyFifty = { won, lost, guaranteed: count('guaranteed'), winRate: won + lost > 0 ? won / (won + lost) : null };
  }

  return {
    banner,
    total: pulls.length,
    fiveStars,
    fourStarCount: pulls.filter((pull) => pull.rank === 4).length,
    threeStarCount: pulls.filter((pull) => pull.rank === 3).length,
    currentPity: pulls.length - (lastFiveIndex + 1),
    currentFourPity: pulls.length - (lastFourIndex + 1),
    guaranteed: lastFiveStar?.outcome === 'lost',
    lastFiveStar,
    avgPity: pities.length ? pities.reduce((sum, pity) => sum + pity, 0) / pities.length : null,
    bestPity: pities.length ? Math.min(...pities) : null,
    worstPity: pities.length ? Math.max(...pities) : null,
    fiftyFifty,
    primogems: pulls.length * PRIMOGEMS_PER_PULL,
  };
}

export function analyze(pulls: readonly Pull[]): Analysis {
  const banners = annotate(pulls);
  const summaries = Object.fromEntries(
    BANNER_ORDER.map((key) => [key, summarize(key, banners[key])]),
  ) as Record<BannerKey, BannerSummary>;

  const all = BANNER_ORDER.flatMap((key) => banners[key]);
  const recentFiveStars = all
    .filter((pull) => pull.rank === 5)
    .sort((a, b) => (a.time === b.time ? compareIds(b.id, a.id) : a.time < b.time ? 1 : -1))
    .slice(0, 12);

  return {
    banners,
    summaries,
    total: all.length,
    fiveStars: all.filter((pull) => pull.rank === 5).length,
    fourStars: all.filter((pull) => pull.rank === 4).length,
    threeStars: all.filter((pull) => pull.rank === 3).length,
    primogems: all.length * PRIMOGEMS_PER_PULL,
    recentFiveStars,
  };
}

export type PityTone = 'lucky' | 'average' | 'soft' | 'hard';

/** Colour bucket for a pity number: low pity is lucky, soft/hard pity is the long wait. */
export function pityTone(rank: 4 | 5, pity: number, banner: BannerKey): PityTone {
  if (rank === 4) return pity <= 3 ? 'lucky' : pity <= 8 ? 'average' : pity === 9 ? 'soft' : 'hard';
  const { softPity, hardPity } = BANNERS[banner];
  if (!hardPity) return 'average';
  if (pity <= softPity * 0.6) return 'lucky';
  if (pity < softPity) return 'average';
  return pity < hardPity ? 'soft' : 'hard';
}

export interface MonthBucket {
  /** "YYYY-MM" */
  month: string;
  pulls: number;
  fiveStars: number;
}

/** Pulls per calendar month between the first and last month seen, with empty months included. */
export function pullsPerMonth(pulls: readonly Pick<Pull, 'time' | 'rank'>[]): MonthBucket[] {
  const buckets = new Map<string, MonthBucket>();
  for (const pull of pulls) {
    const month = pull.time.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    const bucket = buckets.get(month) ?? { month, pulls: 0, fiveStars: 0 };
    bucket.pulls += 1;
    if (pull.rank === 5) bucket.fiveStars += 1;
    buckets.set(month, bucket);
  }
  if (buckets.size === 0) return [];

  const months = [...buckets.keys()].sort();
  const [firstYear, firstMonth] = months[0].split('-').map(Number);
  const [lastYear, lastMonth] = months[months.length - 1].split('-').map(Number);
  const result: MonthBucket[] = [];
  for (let year = firstYear, month = firstMonth; year < lastYear || (year === lastYear && month <= lastMonth); ) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    result.push(buckets.get(key) ?? { month: key, pulls: 0, fiveStars: 0 });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return result;
}

export interface PityBucket {
  from: number;
  to: number;
  count: number;
}

/** Groups 5★ pity values into ranges such as 1–10, 11–20, … */
export function pityHistogram(values: readonly number[], maxPity: number, size = 10): PityBucket[] {
  const buckets: PityBucket[] = Array.from({ length: Math.ceil(maxPity / size) }, (_, index) => ({
    from: index * size + 1,
    to: Math.min((index + 1) * size, maxPity),
    count: 0,
  }));
  for (const value of values) {
    const index = Math.min(Math.max(Math.ceil(value / size) - 1, 0), buckets.length - 1);
    buckets[index].count += 1;
  }
  return buckets;
}
