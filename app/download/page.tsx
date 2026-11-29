import type { Metadata } from 'next';
import Link from 'next/link';
import SiteShell from '../components/SiteShell';

export const metadata: Metadata = {
  title: 'Download OnePeek for Android · OnePeek',
  description: 'Install the signed OnePeek Android app for Secret Chat and secure secret sharing.',
  alternates: { canonical: '/download' },
};

// The production APK is published as a stable GitHub Release asset. Keep this URL in one place so
// the website can be updated to the next signed release without changing the surrounding UI.
const ANDROID_BUILD = 'https://github.com/pulkitverma-commits/grokpass/releases/download/android-v1.0.0/onepeek-android.apk';

export default function DownloadPage() {
  return (
    <SiteShell wide={false}>
      <section className="pg-hero">
        <span className="eyebrow">OnePeek for Android</span>
        <h1>Your secrets. <span>On your phone.</span></h1>
        <p>Secret Chat, disappearing messages, encrypted files and one-time secret sharing in the OnePeek Android app.</p>
        <div className="pg-hero-cta">
          <a href={ANDROID_BUILD} className="gp-btn">Download OnePeek for Android</a>
          <Link href="/chat" className="gp-btn gp-ghost">Continue in browser</Link>
        </div>
        <p className="op-download-note">Version 1.0.0 · Production-signed release · Google Play publication pending.</p>
      </section>
      <section className="pg-section">
        <h2 className="pg-h2">Install the Android app</h2>
        <p className="pg-sub">This is the production-signed Android release. Download the APK directly to an Android phone; the matching Google Play bundle is retained with the release for store testing. Physical-device and live notification tests should be completed before wider distribution.</p>
        <ol className="step-list">
          <li><span className="step-num">1</span><span>Download the Android APK from this page.</span></li>
          <li><span className="step-num">2</span><span>Open <code>onepeek-android.apk</code>. If Android prompts, allow installation from the app you opened the file with.</span></li>
          <li><span className="step-num">3</span><span>Open OnePeek. Turn off the install permission afterward if you enabled it.</span></li>
        </ol>
        <p className="pg-sub">Only install the app from this official OnePeek download page. You can continue to use Secret Chat and secret sharing in your browser without installing anything.</p>
        <Link href="/secret-chat" className="gp-btn gp-ghost">Explore Secret Chat</Link>
      </section>
      <section className="pg-section" id="ios">
        <h2 className="pg-h2">OnePeek for iPhone and iPad</h2>
        <p className="pg-sub">The iOS app is not available on the App Store yet. You can use OnePeek and Secret Chat in your browser today.</p>
        <Link href="/chat" className="gp-btn gp-ghost">Continue in browser</Link>
      </section>
    </SiteShell>
  );
}
