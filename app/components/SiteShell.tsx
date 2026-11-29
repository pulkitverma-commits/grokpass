import { ThemeToggle } from '@/app/components/ThemePreference';
import Link from 'next/link';
import SiteFooter from './SiteFooter';

// Header and footer for content pages (pricing, use cases, guides, integrations, developers).
export default function SiteShell({ children, wide = true }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="site-page">
      <div className="bg-layer" aria-hidden="true">
        <div className="gp-grid" data-parallax="slow" />
        <div className="gp-glow gp-glow-a" data-parallax="soft" />
        <div className="gp-glow gp-glow-b" data-parallax="soft" />
      </div>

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
          <Link href="/login" className="nav-icon" aria-label="Log in" title="Log in">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </Link>
          <Link href="/#send" className="gp-btn">Send a secret →</Link>
          <ThemeToggle />
        </nav>
      </header>

      <main className={`container site-main${wide ? '' : ' narrow'}`}>{children}</main>

      <SiteFooter />
    </div>
  );
}
