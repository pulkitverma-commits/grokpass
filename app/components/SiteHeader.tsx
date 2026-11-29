import type { User } from '@supabase/supabase-js';
import Link from 'next/link';
import { ThemeToggle } from './ThemePreference';
import UserAvatar from './UserAvatar';

type SiteHeaderProps = {
  user?: User | null;
  actionHref?: string;
  actionLabel?: string;
};

export default function SiteHeader({ user = null, actionHref = '/#send', actionLabel = 'Send a secret →' }: SiteHeaderProps) {
  return (
    <header className="container site-header">
      <Link href="/" className="logo" aria-label="OnePeek home">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/onepeek-logo.svg" alt="OnePeek" className="logo-img" width={129} height={34} />
      </Link>
      <nav className="site-nav" aria-label="Main">
        <Link href="/">Home</Link>
        <Link href="/#how">How it works</Link>
        <Link href="/secret-chat">Secret Chat</Link>
        <Link href="/use-cases">Use cases</Link>
        <Link href="/pricing">Pricing</Link>
        <Link href="/encryption">Encryption</Link>
        <Link href={user ? '/dashboard' : '/login'} className={`nav-icon${user ? ' has-user' : ''}`} aria-label={user ? 'Dashboard' : 'Log in'} title={user ? 'Dashboard' : 'Log in'}>
          {user ? <UserAvatar user={user} size={40} /> : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          )}
        </Link>
        <Link href={actionHref} className="gp-btn">{actionLabel}</Link>
        <ThemeToggle />
      </nav>
    </header>
  );
}
