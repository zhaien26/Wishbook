import { compareIds } from './stats';
import type { Pull } from './types';

/** Adds new pulls to saved ones. Records are matched by id, so re-importing never duplicates. */
export function mergePulls(existing: readonly Pull[], incoming: readonly Pull[]): { merged: Pull[]; added: number } {
  const seen = new Set(existing.map((pull) => pull.id));
  const fresh: Pull[] = [];
  for (const pull of incoming) {
    if (seen.has(pull.id)) continue;
    seen.add(pull.id);
    fresh.push(pull);
  }
  if (fresh.length === 0) return { merged: [...existing], added: 0 };
  return { merged: [...existing, ...fresh].sort((a, b) => compareIds(a.id, b.id)), added: fresh.length };
}
