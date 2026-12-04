import SiteFooter from './SiteFooter';
import SiteHeader from './SiteHeader';

export default function LegalPage({ title, updated, children, eyebrow = 'LEGAL' }: { title: string; updated: string; children: React.ReactNode; eyebrow?: string }) {
  return (
    <div style={{ position: 'relative', minHeight: '100vh', background: '#FFFFFF' }}>
      <div className="bg-layer" aria-hidden="true">
        <div className="gp-grid" data-parallax="slow" />
        <div className="gp-glow gp-glow-a" data-parallax="soft" />
      </div>

      <SiteHeader />

      <main className="container legal" style={{ position: 'relative', zIndex: 1 }}>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p className="legal-updated">Last updated {updated}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
