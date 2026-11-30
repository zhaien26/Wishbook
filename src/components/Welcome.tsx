import { ArrowRight, ClipboardPaste, Download, LineChart, ScrollText, Smartphone, Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { useWishStore } from '../lib/store';
import { PityGauge } from './PityGauge';
import { Badge, EmptyState } from './ui';

/** The first thing a new visitor sees: what this is, and the two ways to begin. */
export function Welcome() {
  const loadSample = useWishStore((state) => state.loadSample);

  const steps = [
    {
      icon: Smartphone,
      title: 'Get your wish link',
      text: 'On Android, the free Ascent app finds it for you. It takes a couple of minutes the first time.',
    },
    {
      icon: ClipboardPaste,
      title: 'Paste it here',
      text: 'Wishbook downloads your history from HoYoverse and saves it in this browser.',
    },
    {
      icon: LineChart,
      title: 'See where you stand',
      text: 'Pity, guarantees, 50/50 results and every pull, banner by banner.',
    },
  ];

  return (
    <>
      <section className="card rise relative overflow-hidden px-6 py-10 sm:px-10 sm:py-14 lg:px-14">
        <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-32 size-[28rem] rounded-full bg-accent/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 right-24 size-80 rounded-full bg-r5/10 blur-3xl" />

        <div className="relative grid items-center gap-10 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <Badge tone="soft">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Free · No sign-up · Stays in your browser
            </Badge>
            <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.08] sm:text-5xl">
              Know exactly where your{' '}
              <span className="bg-gradient-to-r from-accent to-[#43d9ba] bg-clip-text text-transparent">pity</span> stands.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              Import your Genshin Impact wish history once, then see every pull, your pity on each banner and how your 50/50s
              went.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/import" className="btn btn-primary">
                Import your wishes
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <button type="button" className="btn btn-soft" onClick={() => void loadSample()}>
                Explore with sample data
              </button>
            </div>
          </div>

          <div aria-hidden="true" className="hidden justify-self-center lg:block">
            <div className="relative">
              <PityGauge value={64} hard={90} soft={74} color="var(--b-character)" size={230} />
              <span className="absolute -left-10 top-6 rounded-full border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold shadow-lg">
                Soft pity in 10 wishes
              </span>
              <span className="absolute -right-6 bottom-8 rounded-full border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-accent shadow-lg">
                Guaranteed
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-3" aria-label="How it works">
        {steps.map(({ icon: Icon, title, text }, index) => (
          <div key={title} className="card rise p-5 sm:p-6" style={{ animationDelay: `${(index + 1) * 80}ms` }}>
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="font-display text-sm font-semibold text-faint">Step {index + 1}</span>
            </div>
            <h2 className="mt-4 font-display text-lg font-semibold">{title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
          </div>
        ))}
      </section>
    </>
  );
}

/** Shown on pages that need wishes when there are none yet. */
export function NoData({ page }: { page: string }) {
  const loadSample = useWishStore((state) => state.loadSample);
  return (
    <EmptyState
      icon={page === 'history' ? ScrollText : Download}
      title="No wishes yet"
      actions={
        <>
          <Link to="/import" className="btn btn-primary">
            Import your wishes
          </Link>
          <button type="button" className="btn btn-soft" onClick={() => void loadSample()}>
            Try sample data
          </button>
        </>
      }
    >
      Import your wish history to see your {page}. It only takes a minute, and everything stays in your browser.
    </EmptyState>
  );
}
