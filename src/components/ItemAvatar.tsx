import { useState } from 'react';
import { findItem, iconUrl } from '../lib/catalog';
import { cn, initials } from '../lib/format';
import { useCatalogVersion } from '../lib/hooks';
import type { ItemKind, Rank } from '../lib/types';

const FRAME: Record<Rank, string> = {
  5: 'from-r5/45 to-r5/10 ring-r5/60',
  4: 'from-r4/40 to-r4/10 ring-r4/50',
  3: 'from-r3/25 to-r3/5 ring-line-strong',
};

/** An item's icon in a rarity-coloured frame, with initials when no icon is available. */
export function ItemAvatar({
  name,
  kind,
  rank,
  size = 44,
}: {
  name: string;
  kind: ItemKind;
  rank: Rank;
  size?: number;
}) {
  useCatalogVersion();
  const item = findItem(name, kind);
  const [brokenIcon, setBrokenIcon] = useState<string | null>(null);
  const showIcon = item !== undefined && brokenIcon !== item.icon;

  return (
    <span
      className={cn(
        'relative grid shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br ring-1',
        FRAME[rank],
      )}
      style={{ width: size, height: size }}
    >
      {showIcon ? (
        <img
          src={iconUrl(item.icon)}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBrokenIcon(item.icon)}
          className={cn('size-full', item.kind === 'weapon' ? 'object-contain p-1' : 'object-cover object-top')}
        />
      ) : (
        <span className="font-display text-sm font-semibold text-fg/80">{initials(name)}</span>
      )}
    </span>
  );
}
