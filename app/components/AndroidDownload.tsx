import Link from 'next/link';

export default function AndroidDownload() {
  return (
    <div className="op-store-icons">
    <Link href="/download" className="op-android-badge" aria-label="Download OnePeek for Android" title="Download OnePeek for Android">
      <svg viewBox="0 0 24 26" width="26" height="28" aria-hidden="true" focusable="false">
        <path fill="#4285F4" d="M1.1 1.1C.4 1.7 0 2.6 0 3.6v18.8c0 1 .4 1.9 1.1 2.5L13 13Z" />
        <path fill="#34A853" d="M1.1 1.1C2 .3 3.2.2 4.3.8L18.8 9 13 13Z" />
        <path fill="#FBBC04" d="m18.8 9 3.7 2.1c2 1.1 2 2.7 0 3.8L18.8 17 13 13Z" />
        <path fill="#EA4335" d="M1.1 24.9c.9.8 2.1.9 3.2.3L18.8 17 13 13Z" />
      </svg>
    </Link>
    <Link href="/download#ios" className="op-android-badge op-ios-badge" aria-label="Apple App Store — iOS not yet available" title="iOS not yet available">
      <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
        <rect width="24" height="24" rx="5.5" fill="#087ef5" />
        <g stroke="#fff" strokeWidth="2.05" strokeLinecap="round" fill="none"><path d="m8.4 4.8 7 12.1M15.5 4.8 7.9 18M5 13.7h14M17.1 19l1 1.7" /></g>
      </svg>
    </Link>
    </div>
  );
}
