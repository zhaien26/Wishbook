export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

const KEY = 'wishbook:theme';
const THEME_COLOR: Record<ResolvedTheme, string> = { dark: '#090b13', light: '#f3f5fb' };
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

let preference: ThemePreference = readPreference();

export function resolveTheme(value: ThemePreference = preference): ResolvedTheme {
  if (value !== 'system') return value;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function apply(): void {
  const theme = resolveTheme();
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}

const notify = () => listeners.forEach((listener) => listener());

export function setThemePreference(next: ThemePreference): void {
  preference = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Not saved, but the choice still applies until the page closes.
  }
  apply();
  notify();
}

/** Applies the saved theme and follows the device setting while "system" is chosen. */
export function initTheme(): void {
  apply();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (preference !== 'system') return;
    apply();
    notify();
  });
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** One string so React notices a change in either the choice or what "system" resolves to. */
export const getThemeSnapshot = () => `${preference}:${resolveTheme()}`;
