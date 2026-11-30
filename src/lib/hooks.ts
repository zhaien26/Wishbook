import { useMemo, useSyncExternalStore } from 'react';
import { getCatalogVersion, subscribeCatalog } from './catalog';
import { analyze, type Analysis } from './stats';
import { useWishStore } from './store';
import {
  getThemeSnapshot,
  setThemePreference,
  subscribeTheme,
  type ResolvedTheme,
  type ThemePreference,
} from './theme';
import type { AccountMeta } from './types';

export function useActiveAccount(): AccountMeta | null {
  return useWishStore((state) => state.accounts.find((account) => account.uid === state.activeUid) ?? null);
}

/** Pity, 50/50 results and totals for the account on screen, recomputed only when its pulls change. */
export function useAnalysis(): Analysis | null {
  const pulls = useWishStore((state) => (state.activeUid ? state.pulls[state.activeUid] : undefined));
  return useMemo(() => (pulls && pulls.length > 0 ? analyze(pulls) : null), [pulls]);
}

/** Re-renders when the item catalog gains new entries, so late icons appear. */
export function useCatalogVersion(): number {
  return useSyncExternalStore(subscribeCatalog, getCatalogVersion, getCatalogVersion);
}

export function useTheme(): {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (value: ThemePreference) => void;
} {
  const snapshot = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getThemeSnapshot);
  const [preference, resolved] = snapshot.split(':') as [ThemePreference, ResolvedTheme];
  return { preference, resolved, setPreference: setThemePreference };
}

/** Label for an account in menus and headings. */
export const accountLabel = (account: Pick<AccountMeta, 'uid' | 'demo'>) =>
  account.demo ? 'Sample data' : `UID ${account.uid}`;
