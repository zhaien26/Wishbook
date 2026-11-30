import { ChevronRight, RefreshCw } from 'lucide-react';
import { Link } from 'react-router';
import { BannerCard } from '../components/BannerCard';
import { ItemAvatar } from '../components/ItemAvatar';
import { OutcomeBadge, PityBadge } from '../components/PullRow';
import { PageHeader, StatTile } from '../components/ui';
import { Welcome } from '../components/Welcome';
import { BANNERS, type BannerKey } from '../lib/banners';
import { formatNumber, formatPercent, formatPullDate, formatRelative } from '../lib/format';
import { accountLabel, useActiveAccount, useAnalysis } from '../lib/hooks';

const MAIN_BANNERS: readonly BannerKey[] = ['character', 'weapon', 'standard', 'chronicled'];
const STALE_AFTER_MS = 14 * 24 * 60 * 60 * 1000;

export function OverviewPage() {
  const account = useActiveAccount();
  const analysis = useAnalysis();
  if (!account || !analysis) return <Welcome />;

  const beginner = analysis.summaries.beginner;
  const stale = !account.demo && Date.now() - account.updatedAt > STALE_AFTER_MS;

  return (
    <>
      <PageHeader
        title="Overview"
        description={
          <>
            {accountLabel(account)} · Updated {formatRelative(account.updatedAt)}
            {stale && (
              <span className="text-warn">
                {' '}
                — it has been a while. HoYoverse only keeps the last 6 months of wishes, so update regularly.
              </span>
            )}
          </>
        }
        actions={
          <Link to="/import" className="btn btn-primary">
            <RefreshCw className="size-4" aria-hidden="true" />
            Update wishes
          </Link>
        }
      />

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatTile
          label="Wishes"
          value={formatNumber(analysis.total)}
          hint={`≈ ${formatNumber(analysis.primogems)} primogems`}
        />
        <StatTile
          label="5★ items"
          value={<span className="text-r5">{formatNumber(analysis.fiveStars)}</span>}
          hint={`${formatPercent(analysis.fiveStars / analysis.total, 2)} of wishes`}
        />
        <StatTile
          label="4★ items"
          value={<span className="text-r4">{formatNumber(analysis.fourStars)}</span>}
          hint={`${formatPercent(analysis.fourStars / analysis.total, 1)} of wishes`}
        />
        <StatTile
          label="3★ items"
          value={<span className="text-r3">{formatNumber(analysis.threeStars)}</span>}
          hint={`${formatPercent(analysis.threeStars / analysis.total, 1)} of wishes`}
        />
      </section>

      <section aria-label="Banners" className="mt-6 grid gap-4 sm:gap-5 lg:grid-cols-2">
        {MAIN_BANNERS.map((key, index) => (
          <BannerCard key={key} summary={analysis.summaries[key]} index={index} />
        ))}
      </section>

      {beginner.total > 0 && (
        <Link
          to="/history/beginner"
          className="card mt-4 flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-surface-2 sm:mt-5"
        >
          <div className="flex items-center gap-3">
            <span className="size-2.5 rounded-full" style={{ background: BANNERS.beginner.accent }} />
            <div>
              <p className="font-semibold">{BANNERS.beginner.label}</p>
              <p className="text-sm text-muted">{beginner.total} of 20 wishes used</p>
            </div>
          </div>
          <ChevronRight className="size-5 text-faint" aria-hidden="true" />
        </Link>
      )}

      {analysis.recentFiveStars.length > 0 && (
        <section aria-labelledby="recent-title" className="mt-10">
          <div className="mb-4 flex items-end justify-between gap-4">
            <h2 id="recent-title" className="font-display text-xl font-semibold">
              Recent 5★ items
            </h2>
            <Link to="/history/character?r=5" className="btn btn-ghost btn-sm -mr-2">
              All 5★
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {analysis.recentFiveStars.slice(0, 6).map((pull) => (
              <li key={pull.id} className="card flex items-center gap-4 p-4">
                <ItemAvatar name={pull.name} kind={pull.kind} rank={5} size={56} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-r5">{pull.name}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-faint">
                    <span className="size-1.5 shrink-0 rounded-full" style={{ background: BANNERS[pull.banner].accent }} />
                    <span className="truncate">
                      {BANNERS[pull.banner].short} · {formatPullDate(pull.time)}
                    </span>
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <PityBadge pull={pull} />
                    {pull.outcome && <OutcomeBadge outcome={pull.outcome} weapon={pull.banner === 'weapon'} />}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
