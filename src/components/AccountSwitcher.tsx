import { Check, ChevronDown, Plus, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { cn, formatNumber } from '../lib/format';
import { accountLabel } from '../lib/hooks';
import { useWishStore } from '../lib/store';

/** Shows which account is on screen and lets people switch or add another. */
export function AccountSwitcher() {
  const accounts = useWishStore((state) => state.accounts);
  const activeUid = useWishStore((state) => state.activeUid);
  const pulls = useWishStore((state) => state.pulls);
  const setActive = useWishStore((state) => state.setActive);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const active = accounts.find((account) => account.uid === activeUid);
  if (!active) return null;

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="btn btn-soft btn-sm gap-2"
      >
        <User className="size-4 text-accent" aria-hidden="true" />
        <span className="max-w-[8.5rem] truncate tabular-nums">{accountLabel(active)}</span>
        <ChevronDown className={cn('size-4 text-faint transition', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="rise absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-line-strong bg-surface p-1.5 shadow-2xl"
        >
          <p className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wider text-faint">Accounts</p>
          {accounts.map((account) => {
            const selected = account.uid === activeUid;
            return (
              <button
                key={account.uid}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  setActive(account.uid);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-surface-2',
                  selected && 'bg-surface-2',
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium tabular-nums">{accountLabel(account)}</span>
                  <span className="block text-xs text-faint">{formatNumber(pulls[account.uid]?.length ?? 0)} wishes</span>
                </span>
                {selected && <Check className="size-4 shrink-0 text-accent" aria-hidden="true" />}
              </button>
            );
          })}
          <div className="my-1.5 border-t border-line" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              navigate('/import');
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-fg"
          >
            <Plus className="size-4" aria-hidden="true" />
            Import another account
          </button>
        </div>
      )}
    </div>
  );
}
