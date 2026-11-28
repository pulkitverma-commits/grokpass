'use client';
import { useEffect } from 'react';
const KEY = 'onepeek-theme-v1';
type Theme = 'light' | 'dark';
function apply(theme: Theme) { document.documentElement.dataset.theme = theme; }
export default function ThemePreference() {
  useEffect(() => {
    const restore = () => { try { apply(localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'); } catch {} };
    restore();
    const sync = (e: StorageEvent) => { if (e.key === KEY || e.key === null) restore(); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  return null;
}
export function ThemeToggle() {
  function toggle() {
    const next: Theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    apply(next);
    try { localStorage.setItem(KEY, next); } catch {}
  }
  return (
    <button type="button" className="op-theme-toggle" aria-label="Switch light or dark theme" title="Switch light or dark theme" onClick={toggle}>
      <svg className="op-theme-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4" /></svg>
      <svg className="op-theme-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.8 14.4A9 9 0 0 1 9.6 3.2 9 9 0 1 0 20.8 14.4Z" /></svg>
    </button>
  );
}
