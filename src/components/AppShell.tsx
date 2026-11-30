import {
  ChartColumn,
  Download,
  Info,
  LayoutDashboard,
  Moon,
  ScrollText,
  Settings,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { SITE_NAME } from '../config';
import { cn } from '../lib/format';
import { useActiveAccount, useTheme } from '../lib/hooks';
import { useWishStore } from '../lib/store';
import { AccountSwitcher } from './AccountSwitcher';
import { Logo } from './Logo';
import { Spinner } from './ui';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/history', label: 'History', icon: ScrollText },
  { to: '/statistics', label: 'Statistics', icon: ChartColumn },
  { to: '/import', label: 'Import', icon: Download },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function ThemeToggle() {
  const { resolved, setPreference } = useTheme();
  const next = resolved === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      onClick={() => setPreference(next)}
      className="btn btn-ghost size-10 p-0"
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
    >
      {resolved === 'dark' ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}
    </button>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/75 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6 md:h-16">
        <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label={`${SITE_NAME} home`}>
          <Logo size={30} />
          <span className="hidden font-display text-lg font-semibold min-[400px]:inline">{SITE_NAME}</span>
        </Link>

        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition',
                  isActive ? 'bg-surface-2 text-fg ring-1 ring-line-strong' : 'text-muted hover:bg-surface-2/60 hover:text-fg',
                )
              }
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <AccountSwitcher />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

/** Thumb-friendly navigation for phones, where most people will use this site. */
function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'relative flex flex-col items-center gap-1 px-1 pb-2 pt-2.5 text-[11px] font-medium transition',
                  isActive ? 'text-accent' : 'text-faint hover:text-muted',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-accent" />}
                  <Icon className="size-[22px]" aria-hidden="true" />
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A slim reminder, shown on every page, while the fake sample account is open. */
function SampleNotice() {
  const account = useActiveAccount();
  const removeAccount = useWishStore((state) => state.removeAccount);
  if (!account?.demo) return null;
  return (
    <div className="rise mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm">
      <Info className="size-4 shrink-0 text-accent" aria-hidden="true" />
      <p className="min-w-0 flex-1">
        <strong className="font-semibold">You are viewing sample data.</strong>{' '}
        <span className="hidden text-muted sm:inline">It is made up and is not a real account.</span>
      </p>
      <div className="flex gap-2">
        <Link to="/import" className="btn btn-primary btn-sm">
          Import your wishes
        </Link>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void removeAccount(account.uid)}>
          Remove sample
        </button>
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer className="mx-auto max-w-6xl px-4 pb-28 pt-2 text-xs leading-relaxed text-faint sm:px-6 md:pb-10">
      <div className="border-t border-line pt-6">
        <p>
          {SITE_NAME} is an unofficial fan project and is not affiliated with HoYoverse. Genshin Impact, its characters and
          artwork are trademarks and property of HoYoverse.
        </p>
        <p className="mt-1.5">
          Your wish history is saved only in this browser.{' '}
          <Link to="/settings#privacy" className="underline underline-offset-2 hover:text-muted">
            How your data is handled
          </Link>
        </p>
      </div>
    </footer>
  );
}

export function AppShell() {
  const ready = useWishStore((state) => state.ready);
  return (
    <div className="min-h-dvh">
      <ScrollToTop />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-accent focus:px-4 focus:py-2 focus:text-on-accent"
      >
        Skip to content
      </a>
      <Header />
      <main id="main" className="mx-auto w-full max-w-6xl px-4 pb-10 pt-6 sm:px-6 md:pt-10">
        {ready ? (
          <>
            <SampleNotice />
            <Outlet />
          </>
        ) : (
          <div className="grid place-items-center py-40 text-muted">
            <Spinner className="size-6" />
          </div>
        )}
      </main>
      <Footer />
      <BottomNav />
    </div>
  );
}
