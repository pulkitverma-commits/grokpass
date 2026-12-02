import type { Metadata } from 'next';
import './globals.css';
import ThemePreference from './components/ThemePreference';
import ScrollEffects from './components/ScrollEffects';
import OnePeekAgent from './components/OnePeekAgent';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://onepeek.io'),
  title: 'OnePeek — Send secrets that disappear',
  description: 'Zero-knowledge one-time secret sharing. Encrypted in your browser, deleted after it’s viewed.',
  applicationName: 'OnePeek',
  openGraph: {
    title: 'OnePeek — Send secrets that disappear',
    description: 'Encrypted in your browser. Read once. Gone for good.',
    siteName: 'OnePeek',
    images: [{ url: '/opengraph-image?v=3', width: 1200, height: 630, alt: 'OnePeek — send secrets that disappear' }],
  },
  twitter: { card: 'summary_large_image', images: ['/opengraph-image?v=3'] },
  icons: { icon: [{ url: '/favicon.ico?v=3', sizes: '32x32' }, { url: '/onepeek-favicon.svg?v=3', type: 'image/svg+xml' }], apple: '/apple-touch-icon.png?v=3' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@700&family=Questrial&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet" />
      </head>
      <body>
        {/* Logo gradient for icon strokes: stroke: url(#op-grad) */}
        <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
          <defs>
            <linearGradient id="op-grad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#FFAB00" />
              <stop offset="0.24" stopColor="#FF710D" />
              <stop offset="0.48" stopColor="#F71961" />
              <stop offset="0.74" stopColor="#9C008E" />
              <stop offset="1" stopColor="#4F08BE" />
            </linearGradient>
          </defs>
        </svg>
        <ThemePreference />
        <ScrollEffects />
        <OnePeekAgent />
        {children}
      </body>
    </html>
  );
}
