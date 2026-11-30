import { describe, expect, it } from 'vitest';
import {
  analyze,
  annotate,
  compareIds,
  pityHistogram,
  pityTone,
  pullsPerMonth,
  summarize,
} from '../src/lib/stats';
import type { Pull, Rank } from '../src/lib/types';

let next = 0n;
/** Pulls get ever-growing ids, so creation order is chronological order. */
function pull(rank: Rank, name = 'Slingshot', gachaType = '301', time = '2026-10-01 12:00:00'): Pull {
  next += 1n;
  return { id: String(1700000000000000000n + next), gachaType, itemId: '', name, kind: 'weapon', rank, time };
}

const sequence = (ranks: Rank[], gachaType = '301') => ranks.map((rank) => pull(rank, 'Slingshot', gachaType));

describe('compareIds', () => {
  it('orders ids numerically even though they exceed safe integers', () => {
    expect(['1700000000000000010', '1700000000000000009', '999999999999999999'].sort(compareIds)).toEqual([
      '999999999999999999',
      '1700000000000000009',
      '1700000000000000010',
    ]);
  });
});

describe('annotate: pity', () => {
  it('counts pulls since the previous 5★, including the 5★ itself', () => {
    const { character } = annotate(sequence([3, 3, 3, 5, 3, 5]));
    const fives = character.filter((p) => p.rank === 5);
    expect(fives.map((p) => p.pity)).toEqual([4, 2]);
    expect(character.map((p) => p.number)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('counts 4★ pity separately and does not reset it on a 5★', () => {
    const { character } = annotate(sequence([3, 3, 3, 5, 3, 4]));
    const four = character.find((p) => p.rank === 4)!;
    // Six pulls since the start; the 5★ in between does not restart the 4★ count.
    expect(four.pity).toBe(6);
  });

  it('restarts the 4★ count after a 4★', () => {
    const { character } = annotate(sequence([4, 3, 3, 4]));
    expect(character.filter((p) => p.rank === 4).map((p) => p.pity)).toEqual([1, 3]);
  });

  it('gives 3★ pulls no pity', () => {
    expect(annotate(sequence([3, 3])).character.map((p) => p.pity)).toEqual([0, 0]);
  });

  it('keeps banners separate, and folds banner 400 into the character banner', () => {
    const pulls = [
      pull(3, 'Slingshot', '301'),
      pull(3, 'Slingshot', '302'),
      pull(3, 'Slingshot', '400'),
      pull(5, 'Furina', '301'),
      pull(5, 'Splendor of Tranquil Waters', '302'),
    ];
    const result = annotate(pulls);
    expect(result.character.map((p) => p.number)).toEqual([1, 2, 3]);
    expect(result.character[2].pity).toBe(3);
    expect(result.weapon[1].pity).toBe(2);
  });

  it('puts pulls in order even when given out of order, and skips unknown banners', () => {
    const pulls = [pull(5, 'Furina'), pull(3), pull(3, 'Slingshot', '999')];
    const result = annotate([...pulls].reverse());
    expect(result.character.map((p) => p.rank)).toEqual([5, 3]);
    expect(Object.values(result).flat()).toHaveLength(2);
  });
});

describe('annotate: 50/50', () => {
  const run = (names: string[]) =>
    annotate(names.map((name) => pull(5, name))).character.map((p) => p.outcome);

  it('marks standard-pool 5★ as lost and the next 5★ as guaranteed', () => {
    expect(run(['Furina', 'Diluc', 'Nahida', 'Furina'])).toEqual(['won', 'lost', 'guaranteed', 'won']);
  });

  it('recognises every standard character, whatever the casing', () => {
    const names = ['diluc', 'JEAN', 'Keqing', 'Mona', 'Qiqi', 'Tighnari', 'Dehya', 'Yumemizuki Mizuki'];
    expect(run(names)).toEqual(names.map(() => 'lost'));
  });

  it('treats a standard 5★ after a loss as a second loss, not a win', () => {
    expect(run(['Diluc', 'Mona'])).toEqual(['lost', 'lost']);
  });

  it('applies the same rule on the weapon banner', () => {
    const outcomes = annotate([
      pull(5, "Amos' Bow", '302'),
      pull(5, 'Splendor of Tranquil Waters', '302'),
      pull(5, 'Staff of Homa', '302'),
    ]).weapon.map((p) => p.outcome);
    expect(outcomes).toEqual(['lost', 'guaranteed', 'won']);
  });

  it('does not judge the standard or chronicled banners', () => {
    const result = annotate([pull(5, 'Diluc', '200'), pull(5, 'Furina', '500')]);
    expect(result.standard[0].outcome).toBeUndefined();
    expect(result.chronicled[0].outcome).toBeUndefined();
  });
});

describe('summarize', () => {
  it('reports the current pity and 4★ pity', () => {
    const summary = summarize('character', annotate(sequence([5, 3, 3, 4, 3])).character);
    expect(summary.currentPity).toBe(4);
    expect(summary.currentFourPity).toBe(1);
    expect(summary.total).toBe(5);
    expect(summary.fourStarCount).toBe(1);
    expect(summary.threeStarCount).toBe(3);
  });

  it('counts every pull as pity until the first 5★', () => {
    const summary = summarize('character', annotate(sequence([3, 3, 4])).character);
    expect(summary.currentPity).toBe(3);
    expect(summary.lastFiveStar).toBeNull();
    expect(summary.avgPity).toBeNull();
  });

  it('is empty-safe', () => {
    const summary = summarize('weapon', []);
    expect(summary).toMatchObject({ total: 0, currentPity: 0, currentFourPity: 0, guaranteed: false, primogems: 0 });
    expect(summary.fiftyFifty).toEqual({ won: 0, lost: 0, guaranteed: 0, winRate: null });
  });

  it('works out average, best and worst pity', () => {
    const pulls = [
      ...Array.from({ length: 9 }, () => pull(3)),
      pull(5, 'Furina'), // pity 10
      ...Array.from({ length: 29 }, () => pull(3)),
      pull(5, 'Nahida'), // pity 30
    ];
    const summary = summarize('character', annotate(pulls).character);
    expect(summary).toMatchObject({ avgPity: 20, bestPity: 10, worstPity: 30 });
  });

  it('reports the 50/50 record, leaving guaranteed pulls out of the win rate', () => {
    const names = ['Furina', 'Diluc', 'Nahida', 'Furina', 'Qiqi'];
    const summary = summarize('character', annotate(names.map((name) => pull(5, name))).character);
    expect(summary.fiftyFifty).toEqual({ won: 2, lost: 2, guaranteed: 1, winRate: 0.5 });
    expect(summary.guaranteed).toBe(true);
  });

  it('is not guaranteed after a win, and has no 50/50 on the standard banner', () => {
    const won = summarize('character', annotate([pull(5, 'Furina')]).character);
    expect(won.guaranteed).toBe(false);
    const standard = summarize('standard', annotate([pull(5, 'Diluc', '200')]).standard);
    expect(standard.fiftyFifty).toBeNull();
    expect(standard.guaranteed).toBe(false);
  });

  it('estimates primogems at 160 per pull', () => {
    expect(summarize('character', annotate(sequence([3, 3, 3])).character).primogems).toBe(480);
  });
});

describe('analyze', () => {
  it('totals across banners and lists recent 5★ newest first', () => {
    const pulls = [
      pull(5, 'Furina', '301', '2026-09-01 10:00:00'),
      pull(4, 'Bennett', '301', '2026-09-02 10:00:00'),
      pull(5, 'Splendor of Tranquil Waters', '302', '2026-10-05 10:00:00'),
      pull(3, 'Slingshot', '200', '2026-10-06 10:00:00'),
    ];
    const result = analyze(pulls);
    expect(result).toMatchObject({ total: 4, fiveStars: 2, fourStars: 1, threeStars: 1, primogems: 640 });
    expect(result.recentFiveStars.map((p) => p.name)).toEqual(['Splendor of Tranquil Waters', 'Furina']);
    expect(result.summaries.character.total).toBe(2);
  });
});

describe('pullsPerMonth', () => {
  it('includes empty months between the first and last', () => {
    const buckets = pullsPerMonth([
      { time: '2026-08-15 10:00:00', rank: 5 },
      { time: '2026-08-16 10:00:00', rank: 3 },
      { time: '2026-11-02 10:00:00', rank: 4 },
    ]);
    expect(buckets).toEqual([
      { month: '2026-08', pulls: 2, fiveStars: 1 },
      { month: '2026-09', pulls: 0, fiveStars: 0 },
      { month: '2026-10', pulls: 0, fiveStars: 0 },
      { month: '2026-11', pulls: 1, fiveStars: 0 },
    ]);
  });

  it('rolls over the year and handles no data', () => {
    const buckets = pullsPerMonth([
      { time: '2025-12-31 23:00:00', rank: 3 },
      { time: '2026-01-01 01:00:00', rank: 3 },
    ]);
    expect(buckets.map((b) => b.month)).toEqual(['2025-12', '2026-01']);
    expect(pullsPerMonth([])).toEqual([]);
  });
});

describe('pityHistogram', () => {
  it('groups values into ranges and clamps outliers into the last one', () => {
    const buckets = pityHistogram([1, 10, 11, 74, 90, 95], 90);
    expect(buckets).toHaveLength(9);
    expect(buckets[0]).toEqual({ from: 1, to: 10, count: 2 });
    expect(buckets[1].count).toBe(1);
    expect(buckets[7].count).toBe(1);
    expect(buckets[8]).toEqual({ from: 81, to: 90, count: 2 });
  });

  it('sizes itself to the banner’s hard pity', () => {
    expect(pityHistogram([], 80)).toHaveLength(8);
  });
});

describe('pityTone', () => {
  it('colours 5★ by how long the wait was', () => {
    expect(pityTone(5, 20, 'character')).toBe('lucky');
    expect(pityTone(5, 60, 'character')).toBe('average');
    expect(pityTone(5, 80, 'character')).toBe('soft');
    expect(pityTone(5, 90, 'character')).toBe('hard');
    expect(pityTone(5, 70, 'weapon')).toBe('soft');
  });

  it('colours 4★ against the 10-pull guarantee', () => {
    expect(pityTone(4, 2, 'character')).toBe('lucky');
    expect(pityTone(4, 6, 'character')).toBe('average');
    expect(pityTone(4, 9, 'character')).toBe('soft');
    expect(pityTone(4, 10, 'character')).toBe('hard');
  });
});
