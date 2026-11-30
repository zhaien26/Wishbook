import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { BANNERS } from '../lib/banners';
import { cn, formatNumber, formatPercent, formatPullDate } from '../lib/format';
import type { BannerSummary } from '../lib/stats';
import { ItemAvatar } from './ItemAvatar';
import { PityGauge } from './PityGauge';
import { OutcomeBadge } from './PullRow';
import { Badge } from './ui';

/** Ten small segments showing how close the next guaranteed 4★ is. */
function FourStarMeter({ pity }: { pity: number }) {
  const filled = Math.min(pity, 10);
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-medium text-muted">4★ guarantee</span>
        <span className="font-semibold tabular-nums text-r4">{filled} / 10</span>
      </div>
      <div className="mt-1.5 grid grid-cols-10 gap-1" aria-hidden="true">
        {Array.from({ length: 10 }, (_, index) => (
          <span key={index} className={cn('h-1.5 rounded-full transition-colors', index < filled ? 'bg-r4' : 'bg-surface-3')} />
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="whitespace-nowrap text-[10px] font-medium uppercase tracking-wide text-faint sm:text-[11px] sm:tracking-wider">
        {label}
      </dt>
      <dd className="mt-0.5 truncate font-display text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** One banner at a glance: pity dial, guarantee status, key numbers and the latest 5★. */
export function BannerCard({ summary, index = 0 }: { summary: BannerSummary; index?: number }) {
  const info = BANNERS[summary.banner];
  const last = summary.lastFiveStar;
  const odds = summary.banner === 'weapon' ? '75/25' : '50/50';

  return (
    <article className="card rise relative overflow-hidden p-5 sm:p-6" style={{ animationDelay: `${index * 70}ms` }}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-28 size-72 rounded-full opacity-[0.14] blur-3xl"
        style={{ background: info.accent }}
      />

      <header className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: info.accent, boxShadow: `0 0 12px ${info.accent}` }} />
            <h2 className="truncate font-display text-lg font-semibold">{info.label}</h2>
          </div>
          <p className="mt-1 text-sm text-muted">{info.blurb}</p>
        </div>
        <Link to={`/history/${info.key}`} className="btn btn-ghost btn-sm -mr-2 -mt-1.5 shrink-0">
          History
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </header>

      <div className="relative mt-5 flex items-center gap-5 sm:gap-6">
        <PityGauge value={summary.currentPity} hard={info.hardPity} soft={info.softPity} color={info.accent} />
        <div className="min-w-0 flex-1 space-y-4">
          {info.fiftyFifty &&
            (summary.guaranteed ? (
              <Badge tone="accent">Next 5★ is guaranteed</Badge>
            ) : (
              <Badge>{odds} on your next 5★</Badge>
            ))}
          <FourStarMeter pity={summary.currentFourPity} />
        </div>
      </div>

      <dl className="relative mt-5 grid grid-cols-4 gap-2 rounded-2xl bg-surface-2/70 px-4 py-3">
        <Stat label="Wishes" value={formatNumber(summary.total)} />
        <Stat label="5★" value={formatNumber(summary.fiveStars.length)} />
        <Stat label="Avg pity" value={summary.avgPity === null ? '–' : summary.avgPity.toFixed(1)} />
        {summary.fiftyFifty ? (
          <Stat
            label="Win rate"
            value={summary.fiftyFifty.winRate === null ? '–' : formatPercent(summary.fiftyFifty.winRate)}
          />
        ) : (
          <Stat label="Best pity" value={summary.bestPity === null ? '–' : String(summary.bestPity)} />
        )}
      </dl>

      <footer className="relative mt-5 border-t border-line pt-4">
        {last ? (
          <div className="flex items-center gap-3">
            <ItemAvatar name={last.name} kind={last.kind} rank={5} size={40} />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-faint">Latest 5★</p>
              <p className="truncate font-semibold text-r5">{last.name}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              {last.outcome ? (
                <OutcomeBadge outcome={last.outcome} weapon={summary.banner === 'weapon'} />
              ) : (
                <span className="text-xs font-semibold tabular-nums text-muted">pity {last.pity}</span>
              )}
              <span className="text-xs text-faint">{formatPullDate(last.time)}</span>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">No 5★ on this banner yet.</p>
        )}
      </footer>
    </article>
  );
}
