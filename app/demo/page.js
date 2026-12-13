import Link from 'next/link';
import DemoWorkspace from '@/components/DemoWorkspace';
import Logo from '@/components/Logo';

export const metadata = {
  title: 'REXILLAR HQ — Interactive Demo',
  description: 'Read-only deterministic simulation of REXILLAR HQ project execution.',
};

export default function DemoPage() {
  return (
    <div className="demo-page">
      <header className="demo-header">
        <Link href="/" aria-label="REXILLAR HQ home">
          <Logo size="md" subtitle="Demo workspace" />
        </Link>
        <div>
          <span>Sample data</span>
          <Link href="/hq/home" className="site-button site-button-primary">
            Open HQ
          </Link>
        </div>
      </header>

      <section className="demo-hero">
        <p className="site-eyebrow">REXILLAR HQ · ISOLATED PRODUCT DEMO</p>
        <h1>Explore a sample project.</h1>
        <p>
          Switch projects, filter tasks and inspect repository links. Nothing here changes your work.
        </p>
      </section>

      <div style={{ paddingTop: 32 }}>
        <DemoWorkspace />
      </div>
    </div>
  );
}
