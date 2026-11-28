import Link from 'next/link';

export default function AndroidDownload() {
  return (
    <Link href="/download" className="op-android-badge" aria-label="Get the OnePeek Android app">
      <svg viewBox="0 0 24 26" width="24" height="26" aria-hidden="true" focusable="false">
        <path fill="#34a853" d="M2 1 15 13 2 25Q0 24 0 22V4Q0 2 2 1Z" />
        <path fill="#4285f4" d="M2 1 19 10 15 13Z" />
        <path fill="#fbbc04" d="m19 10 4 2q2 1 0 3l-4 2-4-4Z" />
        <path fill="#ea4335" d="M2 25 15 13l4 4Z" />
      </svg>
      <span><small>ANDROID APP</small><strong>Get OnePeek</strong></span>
    </Link>
  );
}
