import { FileSpreadsheet, HardDrive, Monitor, Moon, Sun, Trash2, TriangleAlert, Upload } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ConfirmDialog, PageHeader, Segmented } from '../components/ui';
import { APP_VERSION, ASCENT_REPO_URL, SITE_NAME } from '../config';
import { BANNER_ORDER } from '../lib/banners';
import { exportCsv, exportUigf } from '../lib/exporters';
import { downloadText, formatNumber, formatRelative } from '../lib/format';
import { accountLabel, useTheme } from '../lib/hooks';
import { annotate } from '../lib/stats';
import { useWishStore } from '../lib/store';
import type { ThemePreference } from '../lib/theme';

const THEME_OPTIONS = [
  { value: 'system', label: <span className="flex items-center gap-2"><Monitor className="size-4" aria-hidden="true" />System</span> },
  { value: 'light', label: <span className="flex items-center gap-2"><Sun className="size-4" aria-hidden="true" />Light</span> },
  { value: 'dark', label: <span className="flex items-center gap-2"><Moon className="size-4" aria-hidden="true" />Dark</span> },
] as const;

function Section({ id, title, description, children }: { id?: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section id={id} className="card p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

const today = () => new Date().toISOString().slice(0, 10);

export function SettingsPage() {
  const { preference, setPreference } = useTheme();
  const accounts = useWishStore((state) => state.accounts);
  const pulls = useWishStore((state) => state.pulls);
  const persistent = useWishStore((state) => state.persistent);
  const removeAccount = useWishStore((state) => state.removeAccount);
  const clearAll = useWishStore((state) => state.clearAll);
  const [confirming, setConfirming] = useState<{ kind: 'account'; uid: string } | { kind: 'all' } | null>(null);

  const realAccounts = accounts.filter((account) => !account.demo);

  function backup() {
    const file = exportUigf(
      realAccounts.map((meta) => ({ meta, pulls: pulls[meta.uid] ?? [] })),
      APP_VERSION,
    );
    downloadText(`wishbook-backup-${today()}.json`, file, 'application/json');
  }

  function exportAccountCsv(uid: string) {
    const annotated = annotate(pulls[uid] ?? []);
    downloadText(`wishbook-${uid}-${today()}.csv`, exportCsv(BANNER_ORDER.flatMap((key) => annotated[key])), 'text/csv;charset=utf-8');
  }

  const target = confirming?.kind === 'account' ? accounts.find((account) => account.uid === confirming.uid) : null;

  return (
    <>
      <PageHeader
        title="Settings"
        description="Appearance, your saved data, and how your privacy is handled."
        className="mx-auto max-w-3xl"
      />

      <div className="mx-auto max-w-3xl space-y-5 sm:space-y-6">
        <Section title="Appearance">
          <Segmented
            label="Theme"
            options={THEME_OPTIONS}
            value={preference}
            onChange={(value) => setPreference(value as ThemePreference)}
          />
        </Section>

        <Section
          title="Your data"
          description="Saved in this browser only. Browsers can clear site data, so keep a backup file of anything you care about."
        >
          {!persistent && (
            <div role="alert" className="mb-5 flex gap-3 rounded-2xl border border-warn/30 bg-warn/10 p-4 text-sm">
              <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden="true" />
              <p>
                <b className="font-semibold">Your browser is not saving data.</b> This often happens in private windows. What you
                import now will be lost when you close the page, so export a backup before leaving.
              </p>
            </div>
          )}

          {accounts.length === 0 ? (
            <p className="text-sm text-muted">
              Nothing saved yet.{' '}
              <Link to="/import" className="font-medium text-accent underline underline-offset-2">
                Import your wishes
              </Link>
            </p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {accounts.map((account) => (
                <li key={account.uid} className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-surface-2/40 px-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold tabular-nums">{accountLabel(account)}</p>
                    <p className="text-sm text-muted">
                      {formatNumber(pulls[account.uid]?.length ?? 0)} wishes · updated {formatRelative(account.updatedAt)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {!account.demo && (
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => exportAccountCsv(account.uid)}>
                        <FileSpreadsheet className="size-4" aria-hidden="true" />
                        CSV
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setConfirming({ kind: 'account', uid: account.uid })}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" disabled={realAccounts.length === 0} onClick={backup}>
              <HardDrive className="size-4" aria-hidden="true" />
              Download backup (UIGF)
            </button>
            <Link to="/import" className="btn btn-soft">
              <Upload className="size-4" aria-hidden="true" />
              Restore or import a file
            </Link>
            <button
              type="button"
              className="btn btn-danger ml-auto"
              disabled={accounts.length === 0}
              onClick={() => setConfirming({ kind: 'all' })}
            >
              Delete everything
            </button>
          </div>
          <p className="mt-3 text-xs text-faint">
            The backup uses UIGF, the standard format, so other wish trackers can read it too.
          </p>
        </Section>

        <Section id="privacy" title="Privacy">
          <ul className="space-y-3 text-sm leading-relaxed text-muted [&_b]:font-semibold [&_b]:text-fg">
            <li>
              <b>Your history stays on your device.</b> {SITE_NAME} has no accounts and no database. Everything you import is
              saved in this browser.
            </li>
            <li>
              <b>Your wish link is used once.</b> HoYoverse does not let websites read your history directly, so the link is
              sent to this site’s small relay, which passes it on to HoYoverse and returns your wishes. The relay does not
              store or log it, and this page never keeps it after the import.
            </li>
            <li>
              <b>Treat the link like a password.</b> It carries a temporary key meant only for reading your wish history, and it
              expires. Even so, do not share it.
            </li>
            <li>
              <b>Item pictures come from a community site.</b> Icons load from <span className="font-mono text-xs">gi.yatta.moe</span>,
              which can see your IP address, like any site you visit.
            </li>
          </ul>
        </Section>

        <Section title="About">
          <p className="text-sm leading-relaxed text-muted">
            {SITE_NAME} {APP_VERSION}. An unofficial fan project, not affiliated with HoYoverse. Genshin Impact, its characters
            and artwork are trademarks and property of HoYoverse. Wish links are found with{' '}
            <a href={ASCENT_REPO_URL} target="_blank" rel="noreferrer noopener" className="font-medium text-accent underline underline-offset-2">
              Ascent
            </a>
            , a separate open-source app.
          </p>
        </Section>
      </div>

      <ConfirmDialog
        open={confirming !== null}
        title={confirming?.kind === 'all' ? 'Delete everything?' : `Delete ${target ? accountLabel(target) : 'this account'}?`}
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          if (confirming?.kind === 'all') void clearAll();
          else if (confirming?.kind === 'account') void removeAccount(confirming.uid);
          setConfirming(null);
        }}
      >
        {confirming?.kind === 'all'
          ? 'All saved wishes and accounts are removed from this browser. This cannot be undone, so download a backup first if you want to keep a copy.'
          : 'Its saved wishes are removed from this browser. This cannot be undone, so download a backup first if you want to keep a copy.'}
      </ConfirmDialog>
    </>
  );
}
