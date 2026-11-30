import { cn, formatMonth, formatNumber, formatPercent } from '../lib/format';
import type { MonthBucket, PityBucket } from '../lib/stats';

/** The bars area reserves headroom so the count above the tallest bar never clips. */
function Bars({
  items,
  label,
}: {
  items: { key: string; value: number; title: string; bottom: string; accent?: boolean; extra?: string }[];
  label: string;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div role="img" aria-label={label} className="flex h-full min-h-52 items-stretch gap-1.5 sm:gap-2.5">
      {items.map((item) => (
        <div key={item.key} className="flex min-w-0 flex-1 flex-col" title={item.title}>
          <div className="relative mt-6 flex-1">
            <div
              className={cn(
                'absolute inset-x-0 bottom-0 rounded-t-lg transition-[height] duration-700',
                item.accent
                  ? 'bg-gradient-to-t from-r5/40 to-r5'
                  : 'bg-gradient-to-t from-accent/35 to-accent',
                item.value === 0 && 'opacity-30',
              )}
              style={{ height: item.value === 0 ? '3px' : `${Math.max(4, (item.value / max) * 100)}%` }}
            >
              {item.value > 0 && (
                <span className="absolute inset-x-0 -top-5 text-center text-xs font-semibold tabular-nums text-muted">
                  {formatNumber(item.value)}
                </span>
              )}
            </div>
          </div>
          <span className="mt-2 truncate text-center text-[10px] tabular-nums text-faint sm:text-xs">{item.bottom}</span>
          {item.extra !== undefined && (
            <span className="h-4 text-center text-[10px] font-semibold tabular-nums text-r5">{item.extra}</span>
          )}
        </div>
      ))}
    </div>
  );
}

/** How many 5★ landed in each pity range. Ranges inside soft pity are gold. */
export function PityHistogram({ buckets, softPity }: { buckets: PityBucket[]; softPity: number }) {
  return (
    <Bars
      label="Number of 5-star items by pity range"
      items={buckets.map((bucket) => ({
        key: String(bucket.from),
        value: bucket.count,
        title: `${bucket.from}–${bucket.to} pulls: ${bucket.count} five-star ${bucket.count === 1 ? 'item' : 'items'}`,
        bottom: String(bucket.from),
        accent: bucket.to >= softPity,
      }))}
    />
  );
}

/** Wishes made each month, with the 5★ count under the month name. */
export function MonthlyChart({ months }: { months: MonthBucket[] }) {
  return (
    <Bars
      label="Wishes made per month"
      items={months.map((month) => ({
        key: month.month,
        value: month.pulls,
        title: `${formatMonth(month.month)}: ${month.pulls} wishes, ${month.fiveStars} five-star`,
        bottom: formatMonth(month.month, true),
        extra: month.fiveStars > 0 ? `★${month.fiveStars}` : '',
      }))}
    />
  );
}

/** Share of 3★, 4★ and 5★ as one stacked bar with a legend. */
export function RarityBar({ five, four, three }: { five: number; four: number; three: number }) {
  const total = five + four + three;
  const parts = [
    { label: '5★', count: five, color: 'var(--r5)' },
    { label: '4★', count: four, color: 'var(--r4)' },
    { label: '3★', count: three, color: 'var(--r3)' },
  ];
  return (
    <div>
      <div className="flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-surface-3" role="img" aria-label="Share of wishes by rarity">
        {parts.map(
          (part) =>
            part.count > 0 && (
              <div key={part.label} style={{ width: `${(part.count / total) * 100}%`, background: part.color }} />
            ),
        )}
      </div>
      <ul className="mt-5 grid grid-cols-3 gap-3">
        {parts.map((part) => (
          <li key={part.label}>
            <div className="flex items-center gap-2 text-sm font-semibold">
              <span className="size-2.5 rounded-full" style={{ background: part.color }} />
              {part.label}
            </div>
            <p className="mt-1 font-display text-xl font-semibold tabular-nums">{formatNumber(part.count)}</p>
            <p className="text-xs text-muted">{total ? formatPercent(part.count / total, 1) : '0%'}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
