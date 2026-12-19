'use client';

import { ThemeToggle } from '@/app/components/ThemePreference';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon';
import SiteFooter from '../components/SiteFooter';
import { isLocked, lock, unlock } from '@/lib/chat/client';
import { accountUser, supabase } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';
import { TopShelfChatContext, TopShelfSignIn } from './TopShelfChat';
import { TOPSHELF_COMMUNITY_SETTINGS_PATH } from '@/lib/topshelf-chat';

const NAV = [
  { href: '/chat', label: 'Chats' },
  { href: '/chat/new', label: 'New Chat' },
  { href: '/chat/settings', label: 'Settings' },
];

/** Fired on window when a screenshot shortcut is pressed; the open conversation tells the room. */
export const SHOT_EVENT = 'onepeek:screenshot';

/** True for the usual screenshot shortcuts: Print Screen, macOS Cmd+Shift(+3/4/5), Windows Win+Shift+S, Ctrl+Shift+S. */
function isScreenshotKey(e: KeyboardEvent) {
  const k = e.key;
  return k === 'PrintScreen' || k === 'Snapshot'
    || ((e.metaKey || k === 'Meta' || k === 'OS') && e.shiftKey)
    || (e.ctrlKey && e.shiftKey && /^[sS]$/.test(k));
}

/** Panic Exit: lock this browser's chats and leave for a neutral page, replacing history. */
export function panicExit() {
  lock();
  document.body.innerHTML = '';
  window.location.replace('/');
}

export default function ChatShell({ children, embedded = false }: { children: React.ReactNode; embedded?: boolean }) {
  const path = usePathname() || '/chat';
  const [locked, setLocked] = useState(false);
  const [veiled, setVeiled] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [err, setErr] = useState('');
  const [account, setAccount] = useState<User | null | undefined>();
  const inConvo = path.startsWith('/chat/r/');
  const inCommunity = path === '/chat/community' || path === TOPSHELF_COMMUNITY_SETTINGS_PATH;

  useEffect(() => {
    if (!embedded) return;
    if (!supabase) { setAccount(null); return; }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setAccount(accountUser(session)));
    return () => subscription.unsubscribe();
  }, [embedded]);

  useEffect(() => {
    setLocked(isLocked());
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('onepeek-chat');
      bc.onmessage = (e) => { if (e.data?.t === 'lock') setLocked(true); };
    } catch { /* ignore */ }
    // Hide content when the app is backgrounded (app switcher previews, glances).
    const vis = () => setVeiled(document.visibilityState !== 'visible');
    const blur = () => setVeiled(true);
    const focus = () => setVeiled(false);
    // Coming back via the back/forward cache must not show old content.
    const show = (e: PageTransitionEvent) => { if (e.persisted) window.location.reload(); };
    // Screenshot shortcuts: blur everything at once (the keys reach the page before the capture
    // when they're held down), clear a Print Screen copy, and let the conversation tell the room.
    let unveil: ReturnType<typeof setTimeout> | undefined;
    let lastShot = 0;
    const shot = (e: KeyboardEvent) => {
      if (!isScreenshotKey(e)) return;
      setVeiled(true);
      if (unveil) clearTimeout(unveil);
      unveil = setTimeout(() => setVeiled(document.visibilityState !== 'visible' || !document.hasFocus()), 3000);
      if (e.key === 'PrintScreen' || e.key === 'Snapshot') navigator.clipboard?.writeText('').catch(() => {});
      const now = Date.now();
      if (e.type === 'keydown' && now - lastShot > 2000) { lastShot = now; window.dispatchEvent(new Event(SHOT_EVENT)); }
    };
    // Shift + Escape twice quickly = Panic Exit.
    let lastEsc = 0;
    const key = (e: KeyboardEvent) => {
      shot(e);
      if (e.key !== 'Escape' || !e.shiftKey) return;
      const now = Date.now();
      if (now - lastEsc < 600) panicExit();
      lastEsc = now;
    };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('blur', blur);
    window.addEventListener('focus', focus);
    window.addEventListener('pageshow', show);
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', shot, true);
    return () => {
      if (unveil) clearTimeout(unveil);
      window.removeEventListener('keyup', shot, true);
      bc?.close();
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('blur', blur);
      window.removeEventListener('focus', focus);
      window.removeEventListener('pageshow', show);
      window.removeEventListener('keydown', key, true);
    };
  }, []);

  const doUnlock = useCallback(async () => {
    setErr('');
    setUnlocking(true);
    try { await unlock(); setLocked(false); }
    catch { setErr('Couldn’t verify it’s you. Try again.'); }
    finally { setUnlocking(false); }
  }, []);

  return (
    <TopShelfChatContext.Provider value={{ embedded, account }}>
    <div className={`chat${veiled ? ' c-veiled' : ''}${embedded || inCommunity ? ' c-topshelf' : ''}`}>
      {locked ? (
        <div className="c-lock" role="dialog" aria-label="Chats locked">
          <div>
            <Icon name="lock" size={34} />
            <h1 className="c-h1">Chats locked</h1>
            <p>Unlock to see your conversations on this device.</p>
            <button className="c-btn" onClick={doUnlock} disabled={unlocking}>{unlocking ? 'Checking…' : 'Unlock'}</button>
            {err && <p className="c-error">{err}</p>}
          </div>
        </div>
      ) : (
        <>
        <div className="bg-layer" aria-hidden="true">
          <div className="gp-grid" />
          <div className="gp-glow gp-glow-a" />
          <div className="gp-glow gp-glow-b" />
        </div>
        <div className={`c-shell${inConvo ? ' is-convo' : ''}`}>
          {!inCommunity && <header className="c-top">
            <Link href={embedded ? '/chat' : '/'} className="c-brand" aria-label={embedded ? 'Chat Securely home' : 'OnePeek home'}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/onepeek-logo.svg" alt="OnePeek" width={91} height={24} />
              <span className="c-brand-tag">{embedded ? 'Chat Securely' : 'Chat'}</span>
            </Link>
            {(!embedded || account) && <nav className="c-nav" aria-label="Chat">
              {NAV.map(n => (
                <Link key={n.href} href={n.href} prefetch={embedded ? false : undefined}
                  aria-current={(n.href === '/chat' ? path === '/chat' || path === '/chat/topshelf' : path.startsWith(n.href)) ? 'page' : undefined}>
                  {embedded && n.href === '/chat/settings' ? 'Profile' : n.label}
                </Link>
              ))}
            </nav>}
            {!embedded && <ThemeToggle />}
            <button className="c-panic" onClick={panicExit} title="Panic Exit (Shift+Esc twice)">Exit</button>
          </header>}
          <main className={inConvo && (!embedded || account) ? 'c-main c-window' : 'c-main'}>
            {embedded && !inCommunity && path !== '/chat/join' && !account
              ? account === undefined ? <p className="c-empty">Checking your OnePeek account…</p> : <TopShelfSignIn />
              : children}
          </main>
        </div>
        {!inConvo && !embedded && !inCommunity && <SiteFooter />}
        </>
      )}
    </div>
    </TopShelfChatContext.Provider>
  );
}
