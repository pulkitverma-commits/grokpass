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
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/app-store-icon.svg" alt="" width={28} height={28} aria-hidden="true" />
    </Link>
    </div>
  );
}
