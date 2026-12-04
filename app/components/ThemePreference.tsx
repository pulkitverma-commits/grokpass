'use client';
import { useEffect } from 'react';
const KEY = 'onepeek-theme-v1';
type Theme = 'light';
function apply(theme: Theme) { document.documentElement.dataset.theme = theme; }
export default function ThemePreference() {
  useEffect(() => {
    apply('light');
    try { localStorage.setItem(KEY, 'light'); } catch {}
  }, []);
  return null;
}
export function ThemeToggle() {
  return null;
}
