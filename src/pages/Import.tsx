import {
  ArrowRight,
  Circle,
  CircleCheck,
  ClipboardPaste,
  ExternalLink,
  FileJson,
  ShieldCheck,
  TriangleAlert,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { parseWishLink } from '../../shared/wish-link.ts';
import { PageHeader, Spinner } from '../components/ui';
import { ASCENT_RELEASES_URL, ASCENT_REPO_URL } from '../config';
import { BANNER_ORDER, BANNERS } from '../lib/banners';
import { cn, formatNumber } from '../lib/format';
import { accountLabel } from '../lib/hooks';
import { ImportError, importWishes, type ImportProgress, type ImportSummary } from '../lib/importer';
import { useWishStore } from '../lib/store';
import { parseUigf, UigfError, type ParsedUigf } from '../lib/uigf';

const MAX_FILE_BYTES = 30 * 1024 * 1024;

function Notice({
  tone,
  icon: Icon,
  title,
  children,
}: {
  tone: 'good' | 'bad' | 'warn';
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  const style = {
    good: 'border-good/30 bg-good/10 text-good',
    bad: 'border-bad/30 bg-bad/10 text-bad',
    warn: 'border-warn/30 bg-warn/10 text-warn',
  }[tone];
  return (
    <div role={tone === 'good' ? 'status' : 'alert'} className={cn('rise mt-5 flex gap-3 rounded-2xl border p-4', style)}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1.5 text-sm text-fg/80">{children}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 1: how to get the link                                         */
/* ------------------------------------------------------------------ */

const GUIDE_STEPS: { title: string; body: ReactNode }[] = [
  {
    title: 'Install Ascent',
    body: (
      <>
        <p>
          Ascent is a free, open-source Android app that finds your wish link. Download the latest <b>.apk</b> from its GitHub
          releases page and install it. You need Android 11 or newer.
        </p>
        <a href={ASCENT_RELEASES_URL} target="_blank" rel="noreferrer noopener" className="btn btn-soft btn-sm mt-3">
          Open Ascent releases
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </>
    ),
  },
  {
    title: 'Turn on Wireless debugging',
    body: (
      <p>
        Connect to Wi-Fi, then open <b>Settings → Developer options → Wireless debugging</b> and switch it on. No Developer
        options? Tap <b>Build number</b> seven times in <b>About phone</b> first.
      </p>
    ),
  },
  {
    title: 'Pair Ascent with your phone',
    body: (
      <p>
        In Ascent, open the <b>Pair</b> tab and tap <b>Start Pairing</b>. Then follow the notification: in Wireless debugging
        choose <b>Pair device with pairing code</b>, and type the pairing port and the 6-digit code into the notification.
      </p>
    ),
  },
  {
    title: 'Connect, then open the game',
    body: (
      <p>
        In the <b>Connect</b> tab tap <b>Connect!</b>. If it asks, enter the connection port shown on the main Wireless
        debugging screen. Then open Genshin Impact and go to <b>Wish → History</b>. Ascent notifies you once it has the link.
      </p>
    ),
  },
  {
    title: 'Copy the link and paste it here',
    body: (
      <p>
        Return to Ascent, tap <b>Copy</b> on the <b>Wish history link</b>, then paste it into the box on this page. Links stop
        working after a while, so import soon.
      </p>
    ),
  },
];

const TROUBLESHOOTING: { problem: string; fix: string }[] = [
  {
    problem: 'Ascent disconnects when the game opens',
    fix: 'Allow Ascent to run in the background in your battery settings. Your phone’s game booster may also close it. You can reconnect Ascent in split-screen or a floating window while the game is open.',
  },
  {
    problem: 'Pairing fails',
    fix: 'Keep Wireless debugging on and stay on Wi-Fi. Turn Wireless debugging off and on, then try again. If it still fails, use Reset Pair Cert in Ascent and pair again with a fresh code.',
  },
  {
    problem: 'The link is cut short or never appears',
    fix: 'Reconnect Ascent and open Wish History in the game again. In Developer options, set Logger buffer sizes to 256 KB, or 1 MB if the link is still incomplete.',
  },
  {
    problem: 'Wishbook says the link has expired',
    fix: 'Links only work for a short time. Open Wish History in the game again and copy a fresh link from Ascent.',
  },
];

function GuideCard({ defaultOpen, className }: { defaultOpen: boolean; className?: string }) {
  return (
    <details open={defaultOpen} className={cn('card group p-5 sm:p-6', className)}>
      <summary className="flex list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Step 1</p>
          <h2 className="mt-1 font-display text-xl font-semibold">Get your wish link</h2>
          <p className="mt-1 text-sm text-muted">On Android, with the Ascent app.</p>
        </div>
        <ArrowRight className="size-5 shrink-0 text-faint transition group-open:rotate-90" aria-hidden="true" />
      </summary>

      <ol className="mt-6 space-y-6">
        {GUIDE_STEPS.map((step, index) => (
          <li key={step.title} className="relative flex gap-4">
            {index < GUIDE_STEPS.length - 1 && (
              <span aria-hidden="true" className="absolute left-[15px] top-9 h-[calc(100%-1rem)] w-px bg-line-strong" />
            )}
            <span className="relative grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft font-display text-sm font-semibold text-accent">
              {index + 1}
            </span>
            <div className="min-w-0 pt-0.5 text-sm leading-relaxed text-muted [&_b]:font-semibold [&_b]:text-fg">
              <h3 className="font-sans text-base font-semibold tracking-normal text-fg">{step.title}</h3>
              <div className="mt-1">{step.body}</div>
            </div>
          </li>
        ))}
      </ol>

      <details className="mt-7 rounded-2xl border border-line bg-surface-2 p-4">
        <summary className="cursor-pointer text-sm font-semibold">Something went wrong?</summary>
        <dl className="mt-4 space-y-4 text-sm">
          {TROUBLESHOOTING.map((item) => (
            <div key={item.problem}>
              <dt className="font-semibold">{item.problem}</dt>
              <dd className="mt-1 leading-relaxed text-muted">{item.fix}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm text-muted">
          More help is on{' '}
          <a href={ASCENT_REPO_URL} target="_blank" rel="noreferrer noopener" className="font-medium text-accent underline underline-offset-2">
            Ascent’s GitHub page
          </a>
          .
        </p>
      </details>

      <p className="mt-5 text-sm text-muted">
        Not on Android? Any tool that gives you a HoYoverse wish link works here too, or you can import a UIGF file from
        another tracker.
      </p>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Step 2: paste the link                                              */
/* ------------------------------------------------------------------ */

function ProgressPanel({ progress, onCancel }: { progress: ImportProgress; onCancel: () => void }) {
  const found = BANNER_ORDER.reduce((sum, key) => sum + progress.banners[key].fetched, 0);
  return (
    <div role="status" aria-live="polite" className="rise mt-5 rounded-2xl border border-line bg-surface-2 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">Importing your wishes…</p>
          <p className="mt-1 text-sm text-muted">
            {formatNumber(found)} found so far. HoYoverse asks us to go slowly, so this can take a minute.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm -mr-2 -mt-1" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <ul className="mt-4 space-y-2.5">
        {BANNER_ORDER.map((key) => {
          const { state, fetched } = progress.banners[key];
          return (
            <li key={key} className="flex items-center gap-3 text-sm">
              {state === 'done' ? (
                <CircleCheck className="size-5 text-good" aria-hidden="true" />
              ) : state === 'loading' ? (
                <Spinner className="size-5 text-accent" />
              ) : (
                <Circle className="size-5 text-faint" aria-hidden="true" />
              )}
              <span className={cn('flex-1', state === 'waiting' ? 'text-faint' : 'font-medium')}>{BANNERS[key].label}</span>
              <span className="tabular-nums text-muted">{state === 'waiting' ? '' : formatNumber(fetched)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const ERROR_HELP: Partial<Record<string, string>> = {
  LINK_EXPIRED: 'Open Wish History in the game again, then copy a fresh link from Ascent.',
  INVALID_LINK: 'Check that you copied the whole link, or copy a fresh one from Ascent.',
  RATE_LIMITED: 'Wait about a minute, then try again.',
  RELAY_MISSING: 'You can still import a UIGF file below.',
  UPSTREAM_ERROR: 'This is usually temporary. Try again in a little while, or import a UIGF file.',
  UNREACHABLE: 'This is usually temporary. Try again in a little while, or import a UIGF file.',
  MIXED_ACCOUNTS: 'Copy the link again from the account you want to import.',
};

function ResultPanel({ summary }: { summary: ImportSummary }) {
  const account = useWishStore((state) => state.accounts.find((a) => a.uid === summary.uid));

  if (summary.uid === null) {
    return (
      <Notice tone="warn" icon={TriangleAlert} title="HoYoverse returned no wishes">
        Make sure you copied the link from the account you wish on. HoYoverse only keeps the last 6 months of history.
      </Notice>
    );
  }

  return (
    <Notice
      tone="good"
      icon={CircleCheck}
      title={
        summary.totalAdded > 0
          ? `Added ${formatNumber(summary.totalAdded)} new ${summary.totalAdded === 1 ? 'wish' : 'wishes'}`
          : 'You are already up to date'
      }
    >
      <p>{account ? accountLabel(account) : `UID ${summary.uid}`} is saved in this browser.</p>
      {summary.totalAdded > 0 && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {BANNER_ORDER.filter((key) => summary.banners[key].added > 0).map((key) => (
            <li key={key} className="tabular-nums">
              {BANNERS[key].short}: <b>+{summary.banners[key].added}</b>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to="/" className="btn btn-primary btn-sm">
          See your overview
        </Link>
        <Link to="/history" className="btn btn-soft btn-sm">
          Browse history
        </Link>
      </div>
    </Notice>
  );
}

type Phase =
  | { kind: 'idle' }
  | { kind: 'running'; progress: ImportProgress }
  | { kind: 'done'; summary: ImportSummary }
  | { kind: 'error'; error: Error };

const idleProgress = (): ImportProgress => ({
  current: null,
  banners: Object.fromEntries(BANNER_ORDER.map((key) => [key, { state: 'waiting', fetched: 0 }])) as ImportProgress['banners'],
});

function LinkImportCard({ className }: { className?: string }) {
  const addPulls = useWishStore((state) => state.addPulls);
  const [link, setLink] = useState('');
  const [full, setFull] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [clipboardNote, setClipboardNote] = useState('');
  const controller = useRef<AbortController | null>(null);

  const parsed = useMemo(() => (link.trim() ? parseWishLink(link) : null), [link]);
  const running = phase.kind === 'running';
  const canImport = parsed?.ok === true && !running;

  async function pasteFromClipboard() {
    try {
      setLink(await navigator.clipboard.readText());
      setClipboardNote('');
    } catch {
      setClipboardNote('Your browser did not allow that. Paste into the box with a long-press or Ctrl+V instead.');
    }
  }

  async function start() {
    if (!canImport) return;
    const abort = new AbortController();
    controller.current = abort;
    setPhase({ kind: 'running', progress: idleProgress() });

    // Judge "already saved" against what was saved before this import began.
    const snapshots = new Map<string, Set<string>>();
    const savedIds = (uid: string) => {
      if (!snapshots.has(uid)) {
        snapshots.set(uid, new Set(useWishStore.getState().pulls[uid]?.map((pull) => pull.id)));
      }
      return snapshots.get(uid)!;
    };

    try {
      const summary = await importWishes(link, {
        full,
        signal: abort.signal,
        getKnownIds: savedIds,
        onProgress: (progress) => setPhase({ kind: 'running', progress }),
        onBatch: async (batch) => {
          await addPulls(batch.uid, batch.pulls, { timezone: batch.timezone, region: batch.region });
        },
      });
      setLink('');
      setPhase({ kind: 'done', summary });
    } catch (error) {
      setPhase({ kind: 'error', error: error instanceof Error ? error : new Error('Something went wrong.') });
    } finally {
      controller.current = null;
    }
  }

  const failure = phase.kind === 'error' ? phase.error : null;
  const saved = failure instanceof ImportError ? failure.summary : undefined;

  return (
    <section id="paste" aria-labelledby="paste-title" className={cn('card p-5 sm:p-6', className)}>
      <p className="text-xs font-semibold uppercase tracking-wider text-accent">Step 2</p>
      <h2 id="paste-title" className="mt-1 font-display text-xl font-semibold">
        Paste your wish link
      </h2>
      <p className="mt-1 flex items-start gap-2 text-sm text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-good" aria-hidden="true" />
        The link is used once to download your history. It is never saved or logged.
      </p>

      <div className="mt-5">
        <label htmlFor="wish-link" className="sr-only">
          Wish history link
        </label>
        <textarea
          id="wish-link"
          rows={4}
          value={link}
          disabled={running}
          onChange={(event) => setLink(event.target.value)}
          placeholder="https://gs.hoyoverse.com/genshin/event/…&authkey=…"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          className="input resize-none font-mono text-xs leading-relaxed"
        />
        <div aria-live="polite" className="mt-2 min-h-5 text-sm">
          {parsed?.ok && (
            <p className="flex items-center gap-1.5 text-good">
              <CircleCheck className="size-4" aria-hidden="true" />
              Looks good{parsed.region === 'cn' ? ' (mainland China server)' : ''}.
            </p>
          )}
          {parsed && !parsed.ok && (
            <p className="flex items-start gap-1.5 text-bad">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {parsed.message}
            </p>
          )}
          {clipboardNote && !parsed && <p className="text-muted">{clipboardNote}</p>}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" disabled={!canImport} onClick={() => void start()}>
          {running ? <Spinner /> : null}
          {running ? 'Importing…' : 'Import wishes'}
        </button>
        <button type="button" className="btn btn-soft" disabled={running} onClick={() => void pasteFromClipboard()}>
          <ClipboardPaste className="size-4" aria-hidden="true" />
          Paste
        </button>
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={full}
            disabled={running}
            onChange={(event) => setFull(event.target.checked)}
            className="size-4 accent-[var(--accent)]"
          />
          Fetch everything again
        </label>
      </div>

      {phase.kind === 'running' && (
        <ProgressPanel progress={phase.progress} onCancel={() => controller.current?.abort()} />
      )}
      {phase.kind === 'done' && <ResultPanel summary={phase.summary} />}
      {failure &&
        (failure instanceof ImportError && failure.code === 'ABORTED' ? (
          <Notice tone="warn" icon={TriangleAlert} title="Import cancelled">
            {saved && saved.totalAdded > 0
              ? `${formatNumber(saved.totalAdded)} wishes were already saved. Import again any time to finish.`
              : 'Nothing was changed.'}
          </Notice>
        ) : (
          <Notice tone="bad" icon={TriangleAlert} title={failure.message}>
            {failure instanceof ImportError && ERROR_HELP[failure.code] && <p>{ERROR_HELP[failure.code]}</p>}
            {saved && saved.totalAdded > 0 && (
              <p className="mt-1.5">
                {formatNumber(saved.totalAdded)} wishes from banners that finished are saved. Import again to get the rest.
              </p>
            )}
          </Notice>
        ))}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Or: import a UIGF file                                              */
/* ------------------------------------------------------------------ */

type FileState =
  | { kind: 'idle' }
  | { kind: 'preview'; fileName: string; parsed: ParsedUigf; fresh: Record<string, number> }
  | { kind: 'done'; added: number }
  | { kind: 'error'; message: string };

function FileImportCard({ className }: { className?: string }) {
  const addPulls = useWishStore((state) => state.addPulls);
  const [state, setState] = useState<FileState>({ kind: 'idle' });
  const [dragging, setDragging] = useState(false);

  async function read(file: File) {
    if (file.size > MAX_FILE_BYTES) {
      setState({ kind: 'error', message: 'That file is too large to be a wish export.' });
      return;
    }
    try {
      const parsed = parseUigf(await file.text());
      const saved = useWishStore.getState().pulls;
      const fresh = Object.fromEntries(
        parsed.accounts.map((account) => {
          const known = new Set(saved[account.uid]?.map((pull) => pull.id));
          return [account.uid, account.pulls.filter((pull) => !known.has(pull.id)).length];
        }),
      );
      setState({ kind: 'preview', fileName: file.name, parsed, fresh });
    } catch (error) {
      setState({
        kind: 'error',
        message: error instanceof UigfError ? error.message : 'That file could not be read.',
      });
    }
  }

  async function confirm() {
    if (state.kind !== 'preview') return;
    let added = 0;
    for (const account of state.parsed.accounts) {
      added += await addPulls(account.uid, account.pulls, { timezone: account.timezone });
    }
    setState({ kind: 'done', added });
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void read(file);
  }

  return (
    <section aria-labelledby="file-title" className={cn('card p-5 sm:p-6', className)}>
      <h2 id="file-title" className="font-display text-xl font-semibold">
        Or import a file
      </h2>
      <p className="mt-1 text-sm text-muted">
        Moving from another tracker? Export your history as <b className="font-semibold text-fg">UIGF (JSON)</b> there, then
        choose the file here. Wishes you already have are never duplicated.
      </p>

      <label
        htmlFor="uigf-file"
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'mt-5 flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition focus-within:border-accent',
          dragging ? 'border-accent bg-accent-soft' : 'border-line-strong hover:border-accent/60 hover:bg-surface-2',
        )}
      >
        <Upload className="size-6 text-accent" aria-hidden="true" />
        <span className="text-sm font-semibold">Choose a UIGF file</span>
        <span className="text-xs text-muted">or drop it here</span>
        <input
          id="uigf-file"
          type="file"
          accept=".json,application/json"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void read(file);
            event.target.value = '';
          }}
        />
      </label>

      {state.kind === 'preview' && (
        <div className="rise mt-5 rounded-2xl border border-line bg-surface-2 p-4">
          <p className="flex items-center gap-2 font-semibold">
            <FileJson className="size-5 text-accent" aria-hidden="true" />
            <span className="truncate">{state.fileName}</span>
          </p>
          <ul className="mt-3 space-y-1.5 text-sm">
            {state.parsed.accounts.map((account) => (
              <li key={account.uid} className="flex justify-between gap-4">
                <span className="tabular-nums text-muted">UID {account.uid}</span>
                <span className="tabular-nums">
                  {formatNumber(account.pulls.length)} wishes · <b className="text-good">{formatNumber(state.fresh[account.uid])} new</b>
                </span>
              </li>
            ))}
          </ul>
          {state.parsed.skipped > 0 && (
            <p className="mt-3 text-xs text-warn">
              {formatNumber(state.parsed.skipped)} records could not be understood and will be skipped.
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void confirm()}>
              Import
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setState({ kind: 'idle' })}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {state.kind === 'done' && (
        <Notice tone="good" icon={CircleCheck} title={state.added > 0 ? `Added ${formatNumber(state.added)} new wishes` : 'You are already up to date'}>
          <Link to="/" className="font-medium text-accent underline underline-offset-2">
            See your overview
          </Link>
        </Notice>
      )}
      {state.kind === 'error' && (
        <Notice tone="bad" icon={TriangleAlert} title="Could not import that file">
          {state.message}
        </Notice>
      )}
    </section>
  );
}

export function ImportPage() {
  // Decided once when the page opens. Saving the first wishes must not rearrange the page,
  // or the progress and result panels would be thrown away mid-import.
  const [firstRun] = useState(() => !useWishStore.getState().accounts.some((account) => !account.demo));

  const description = firstRun
    ? 'Get your wish link from the game with Ascent, paste it here, and Wishbook does the rest.'
    : 'Paste a fresh wish link to add your latest wishes. Anything already saved is skipped.';

  return (
    <>
      <PageHeader title="Import your wishes" description={description} className={firstRun ? undefined : 'mx-auto max-w-3xl'} />
      {firstRun && (
        <p className="-mt-3 mb-6 text-sm text-muted lg:hidden">
          Already have your link?{' '}
          <a href="#paste" className="font-semibold text-accent underline underline-offset-2">
            Skip to the paste box
          </a>
        </p>
      )}
      <div
        className={cn(
          'grid gap-6',
          firstRun ? 'lg:grid-cols-[1fr_1.1fr] lg:grid-rows-[auto_1fr] lg:items-start' : 'mx-auto max-w-3xl',
        )}
      >
        <GuideCard
          defaultOpen={firstRun}
          className={firstRun ? 'order-1 lg:col-start-1 lg:row-span-2 lg:row-start-1' : 'order-2'}
        />
        <LinkImportCard className={firstRun ? 'order-2 lg:col-start-2 lg:row-start-1' : 'order-1'} />
        <FileImportCard className={firstRun ? 'order-3 lg:col-start-2 lg:row-start-2' : 'order-3'} />
      </div>
    </>
  );
}
