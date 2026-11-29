import SiteFooter from './SiteFooter';
import SiteHeader from './SiteHeader';

// Header and footer for content pages (pricing, use cases, guides, integrations, developers).
export default function SiteShell({ children, wide = true }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="site-page">
      <div className="bg-layer" aria-hidden="true">
        <div className="gp-grid" data-parallax="slow" />
        <div className="gp-glow gp-glow-a" data-parallax="soft" />
        <div className="gp-glow gp-glow-b" data-parallax="soft" />
      </div>

      <SiteHeader />

      <main className={`container site-main${wide ? '' : ' narrow'}`}>{children}</main>

      <SiteFooter />
    </div>
  );
}
