import { memo } from 'react';
import { cn, formatPullTime } from '../lib/format';
import { pityTone, type AnnotatedPull, type Outcome, type PityTone } from '../lib/stats';
import { Badge } from './ui';
import { ItemAvatar } from './ItemAvatar';

const TONE_CLASS: Record<PityTone, string> = {
  lucky: 'bg-good/15 text-good',
  average: 'bg-surface-3 text-muted',
  soft: 'bg-warn/15 text-warn',
  hard: 'bg-bad/15 text-bad',
};

export function PityBadge({ pull }: { pull: AnnotatedPull }) {
  if (pull.rank < 4 || pull.pity === 0) return null;
  const tone = pityTone(pull.rank as 4 | 5, pull.pity, pull.banner);
  return (
    <span
      title={`Pulled after ${pull.pity} ${pull.pity === 1 ? 'wish' : 'wishes'} since the last ${pull.rank}★`}
      className={cn(
        'inline-flex items-baseline gap-1 rounded-full px-2.5 py-1 text-xs font-semibold leading-none tabular-nums',
        TONE_CLASS[tone],
      )}
    >
      <span className="text-[10px] font-medium uppercase tracking-wide">pity</span>
      {pull.pity}
    </span>
  );
}

const OUTCOME: Record<Outcome, { label: string; tone: 'good' | 'bad' | 'soft' }> = {
  won: { label: 'Won 50/50', tone: 'good' },
  lost: { label: 'Lost 50/50', tone: 'bad' },
  guaranteed: { label: 'Guaranteed', tone: 'soft' },
};

export function OutcomeBadge({ outcome, weapon }: { outcome: Outcome; weapon?: boolean }) {
  const { label, tone } = OUTCOME[outcome];
  return <Badge tone={tone}>{weapon ? label.replace('50/50', '75/25') : label}</Badge>;
}

const KIND_LABEL = { character: 'Character', weapon: 'Weapon', unknown: 'Item' } as const;

const ROW_STYLE = {
  5: 'border-r5/35 bg-gradient-to-r from-r5/15 via-r5/[0.06] to-transparent',
  4: 'border-r4/25 bg-gradient-to-r from-r4/10 to-transparent',
  3: 'border-transparent bg-surface/60',
} as const;

const NAME_STYLE = { 5: 'text-r5', 4: 'text-r4', 3: 'text-muted' } as const;

/** One wish in the history list. 5★ and 4★ stand out; 3★ stay quiet. */
export const PullRow = memo(function PullRow({ pull }: { pull: AnnotatedPull }) {
  return (
    <li className={cn('flex items-center gap-3 rounded-2xl border px-3 py-2.5 sm:gap-4 sm:px-4', ROW_STYLE[pull.rank])}>
      <ItemAvatar name={pull.name} kind={pull.kind} rank={pull.rank} size={pull.rank === 5 ? 48 : 40} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate font-semibold', NAME_STYLE[pull.rank])}>{pull.name}</p>
        <p className="mt-0.5 truncate text-xs text-faint">
          {KIND_LABEL[pull.kind]} · {formatPullTime(pull.time)}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
        {pull.outcome && <OutcomeBadge outcome={pull.outcome} weapon={pull.banner === 'weapon'} />}
        <PityBadge pull={pull} />
      </div>
      <span className="hidden w-12 shrink-0 text-right text-xs tabular-nums text-faint sm:block">#{pull.number}</span>
    </li>
  );
});
