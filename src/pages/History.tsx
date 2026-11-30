import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { PullRow } from '../components/PullRow';
import { EmptyState, PageHeader, Segmented } from '../components/ui';
import { NoData } from '../components/Welcome';
import { BANNER_ORDER, BANNERS, isBannerKey, type BannerKey } from '../lib/banners';
import { cn, formatNumber } from '../lib/format';
import { useAnalysis } from '../lib/hooks';
import type { AnnotatedPull } from '../lib/stats';

const PAGE_SIZE = 40;

type RankFilter = 'all' | '5' | '4' | '3';

const RANK_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: '5', label: '5★' },
  { value: '4', label: '4★' },
  { value: '3', label: '3★' },
] as const;

const isRankFilter = (value: string | null): value is Exclude<RankFilter, 'all'> =>
  value === '5' || value === '4' || value === '3';

function PullList({ rows }: { rows: AnnotatedPull[] }) {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const remaining = rows.length - visible;
  return (
    <>
      <ol className="mt-5 space-y-2">
        {rows.slice(0, visible).map((pull) => (
          <PullRow key={pull.id} pull={pull} />
        ))}
      </ol>
      {remaining > 0 && (
        <div className="mt-6 flex justify-center">
          <button type="button" className="btn btn-soft" onClick={() => setVisible((count) => count + PAGE_SIZE)}>
            Show {Math.min(PAGE_SIZE, remaining)} more
            <span className="font-normal text-faint">
              ({formatNumber(visible)} of {formatNumber(rows.length)})
            </span>
          </button>
        </div>
      )}
    </>
  );
}

export function HistoryPage() {
  const { banner: bannerParam } = useParams();
  const [params, setParams] = useSearchParams();
  const analysis = useAnalysis();

  const banner: BannerKey = isBannerKey(bannerParam) ? bannerParam : 'character';
  const rankParam = params.get('r');
  const rank: RankFilter = isRankFilter(rankParam) ? rankParam : 'all';
  const query = params.get('q') ?? '';

  const rows = useMemo(() => {
    if (!analysis) return [];
    const needle = query.trim().toLowerCase();
    return analysis.banners[banner]
      .filter((pull) => (rank === 'all' || pull.rank === Number(rank)) && (!needle || pull.name.toLowerCase().includes(needle)))
      .reverse();
  }, [analysis, banner, rank, query]);

  if (bannerParam !== undefined && !isBannerKey(bannerParam)) return <Navigate to="/history" replace />;

  if (!analysis) {
    return (
      <>
        <PageHeader title="History" description="Every wish you have imported, newest first." />
        <NoData page="history" />
      </>
    );
  }

  const total = analysis.banners[banner].length;
  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader title="History" description="Every wish you have imported, newest first." />

      <div className="sticky top-14 z-30 -mx-4 border-b border-line bg-bg/80 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6 md:top-16">
        <nav aria-label="Banners" className="no-scrollbar mx-auto flex max-w-6xl gap-2 overflow-x-auto">
          {BANNER_ORDER.map((key) => {
            const info = BANNERS[key];
            const active = key === banner;
            return (
              <Link
                key={key}
                to={`/history/${key}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition',
                  active
                    ? 'border-line-strong bg-surface text-fg shadow-sm'
                    : 'border-transparent text-muted hover:bg-surface-2 hover:text-fg',
                )}
              >
                <span className="size-2 rounded-full" style={{ background: info.accent }} />
                {info.short}
                <span className="rounded-md bg-surface-3 px-1.5 py-0.5 text-[11px] tabular-nums text-muted">
                  {formatNumber(analysis.summaries[key].total)}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Segmented
          label="Filter by rarity"
          options={RANK_OPTIONS}
          value={rank}
          onChange={(value) => update({ r: value === 'all' ? null : value })}
        />
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search by name"
            placeholder="Search by name"
            value={query}
            onChange={(event) => update({ q: event.target.value || null })}
            className="input py-2.5 pl-10"
          />
        </div>
        <p className="ml-auto text-sm tabular-nums text-muted">
          {formatNumber(rows.length)} {rows.length === total ? 'wishes' : `of ${formatNumber(total)}`}
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="mt-5">
          <EmptyState icon={Search} title={total === 0 ? 'No wishes on this banner yet' : 'Nothing matches'}>
            {total === 0
              ? 'Wishes you make on this banner will appear here after your next import.'
              : 'Try a different rarity or search term.'}
          </EmptyState>
        </div>
      ) : (
        <PullList key={`${banner}|${rank}|${query}`} rows={rows} />
      )}
    </>
  );
}
