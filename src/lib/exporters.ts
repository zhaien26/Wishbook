import { regionTimezone } from '../../shared/wish-link.ts';
import { BANNERS } from './banners';
import { findItem } from './catalog';
import type { AnnotatedPull } from './stats';
import type { AccountMeta, Pull } from './types';

const OUTCOME_LABEL = { won: 'Won 50/50', lost: 'Lost 50/50', guaranteed: 'Guaranteed' } as const;

/** 400 is the second character banner; UIGF folds it into 301. */
const uigfGachaType = (gachaType: string) => (gachaType === '400' ? '301' : gachaType);

const KIND_LABEL = { character: 'Character', weapon: 'Weapon', unknown: '' } as const;

/**
 * Builds a UIGF v4.0 file that other trackers can import.
 * The sample account is left out because its history is not real.
 */
export function exportUigf(
  accounts: readonly { meta: AccountMeta; pulls: readonly Pull[] }[],
  appVersion: string,
  now = Date.now(),
): string {
  const real = accounts.filter(({ meta }) => !meta.demo && /^\d+$/.test(meta.uid));
  return JSON.stringify(
    {
      info: {
        export_timestamp: Math.floor(now / 1000),
        export_app: 'Wishbook',
        export_app_version: appVersion,
        version: 'v4.0',
      },
      hk4e: real.map(({ meta, pulls }) => ({
        uid: Number(meta.uid),
        timezone: meta.timezone ?? regionTimezone(meta.region) ?? 8,
        lang: 'en-us',
        list: pulls.map((pull) => ({
          uigf_gacha_type: uigfGachaType(pull.gachaType),
          gacha_type: pull.gachaType,
          item_id: pull.itemId || String(findItem(pull.name, pull.kind)?.id ?? ''),
          count: '1',
          time: pull.time,
          name: pull.name,
          item_type: KIND_LABEL[pull.kind],
          rank_type: String(pull.rank),
          id: pull.id,
        })),
      })),
    },
    null,
    2,
  );
}

const csvCell = (value: string | number) => {
  const textValue = String(value);
  return /[",\n]/.test(textValue) ? `"${textValue.replace(/"/g, '""')}"` : textValue;
};

/** One row per pull, oldest first within each banner, ready for a spreadsheet. */
export function exportCsv(pulls: readonly AnnotatedPull[]): string {
  const rows = [['Banner', 'Number', 'Time', 'Name', 'Type', 'Rarity', 'Pity', 'Result', 'Id']];
  for (const pull of pulls) {
    rows.push([
      BANNERS[pull.banner].label,
      String(pull.number),
      pull.time,
      pull.name,
      KIND_LABEL[pull.kind],
      String(pull.rank),
      pull.pity ? String(pull.pity) : '',
      pull.outcome ? OUTCOME_LABEL[pull.outcome] : '',
      pull.id,
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
}
