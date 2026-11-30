import type { Metadata } from 'next';
import Link from 'next/link';
import SiteShell from '../components/SiteShell';

export const metadata: Metadata = {
  title: 'Download OnePeek for Android · OnePeek',
  description: 'Install the OnePeek Android QA build for Secret Chat and secure secret sharing.',
  alternates: { canonical: '/download' },
};

// This is the verified standalone Android build packaged with the website. It is a direct-install
// QA build, not a Google Play release.
const ANDROID_BUILD = '/downloads/onepeek-android-qa.apk';

export default function DownloadPage() {
  return (
    <SiteShell wide={false}>
      <section className="pg-hero">
        <span className="eyebrow">OnePeek for Android</span>
        <h1>Your secrets. <span>On your phone.</span></h1>
        <p>Secret Chat, disappearing messages, encrypted files and one-time secret sharing in the OnePeek Android app.</p>
        <div className="pg-hero-cta">
          <a href={ANDROID_BUILD} download="onepeek-android-qa.apk" className="gp-btn">Download OnePeek for Android</a>
          <Link href="/chat" className="gp-btn gp-ghost">Continue in browser</Link>
        </div>
        <p className="op-download-note">Version 1.0.0 · Android QA build · Direct install, not on Google Play.</p>
      </section>
      <section className="pg-section">
        <h2 className="pg-h2">Install the Android app</h2>
        <p className="pg-sub">This standalone release-mode QA build can be installed directly on a compatible Android phone. It is intended for device testing while the production signing and Google Play release process is completed.</p>
        <ol className="step-list">
          <li><span className="step-num">1</span><span>Download the Android APK from this page.</span></li>
          <li><span className="step-num">2</span><span>Open <code>onepeek-android-qa.apk</code>. If Android prompts, allow installation from the app you opened the file with.</span></li>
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
