import Link from 'next/link';
import Logo from '@/components/Logo';
import ProductPreview from '@/components/ProductPreview';

import { ArrowUpRight, ArrowRight, GitPullRequest } from 'lucide-react';
import styles from './landing.module.css';

const workflow = ['GitHub activity', 'Triage', 'Assignment', 'Discussion', 'Review', 'Release'];
const stories = [
  ['Follow a branch through time.', 'Inspect real commit DAG lanes, branch protection, and repository file trees directly from GitHub without leaving the workstation.', 'Git Station', 'git'],
  ['Map your repository.', 'Scan package.json, Python, Go, Rust, Docker, Terraform, and GitHub Actions into an interactive ELK.js graph with file-level evidence.', 'Architecture', 'architecture'],
  ['Know what a commit or PR impacts before merging.', 'Trace changed files to affected architecture layers, security-sensitive boundaries, documentation drift candidates, and CI check runs.', 'Change Impact', 'impact'],
  ['Git-native documentation governance.', 'Draft in rich-text or Markdown, preview diffs, and publish approved documentation updates into /docs via pull requests.', 'Git Docs', 'docs'],
];

export default function LandingPage() {
  return <main className="site">
    <header className={styles.header}>
      <nav aria-label="Primary navigation">
        <Link href="/" aria-label="REXILLAR HQ home"><Logo /></Link>
        <div className={styles.links}>
          <Link href="/sentinel">Sentinel</Link>
          <Link href="/recallgate">RecallGate</Link>
          <a href="#product">Product</a>
          <a href="#workflow">Workflow</a>
          <a href="https://github.com/Rexillar">GitHub <ArrowUpRight size={14}/></a>
        </div>
        <Link href="/hq/home" className={styles.open}>Open HQ <ArrowUpRight size={17}/></Link>
      </nav>
    </header>
    <section className={styles.hero}>
      <div className={styles.copy}>
        <p><GitPullRequest size={16}/> GitHub code reviews</p>
        <h1>Sentinel by Rexillar.<br/><em>Policy impact verified.</em></h1>
        <div>Review the customer impact of a policy change before merging it — powered by RecallGate evidence checks on REXILLAR HQ.</div>
        <Link href="/sentinel">Open Sentinel <ArrowRight size={17}/></Link>
        <Link href="/recallgate">Open RecallGate</Link>
        <Link href="/demo">Explore demo</Link>
        <Link href="/explore/architecture">Browse public repositories</Link>
      </div>
      <div className={styles.preview}><ProductPreview /></div>
    </section>
    <section className="site-intro" id="product"><div><p className="site-eyebrow">PRODUCT</p><h2>See what changed and why.</h2></div><p>Trace a branch, check which services a change touches and update the docs. Your team can follow the decision back to the original GitHub commit.</p></section>
    <section className="site-stories" aria-label="Product capabilities">{stories.map(([title, copy, label, station], index) => <article className="site-story" key={title}><div className="site-story-copy"><p className="site-eyebrow">0{index + 1} · {label}</p><h2>{title}</h2><p>{copy}</p></div><div className="site-story-visual"><ProductPreview compact station={station} /></div></article>)}</section>
    <section className="site-workflow" id="workflow"><div><p className="site-eyebrow">WORKFLOW</p><h2>From issue to release.</h2></div><ol>{workflow.map((step, index) => <li key={step}><span>{String(index + 1).padStart(2, '0')}</span><strong>{step}</strong></li>)}</ol></section>
    <section className="site-trust"><div><p className="site-eyebrow">ENGINEERING DISCIPLINE</p><h2>Built for accountable operations.</h2></div><ul><li><strong>GitHub-first synchronization</strong><span>Repository activity is synchronized into operational queues.</span></li><li><strong>Explicit external changes</strong><span>Actions that change GitHub require confirmation in the workspace.</span></li><li><strong>Authorized workspace access</strong><span>Repository activity is scoped to the connected organization and selected repositories.</span></li><li><strong>Private execution space</strong><span>Personal follow-through stays separate from shared operational rooms.</span></li></ul></section>
    <section className="site-final"><p className="site-eyebrow">REXILLAR HQ</p><h2>Ready to review?</h2><Link className="site-button site-button-primary" href="/hq/home">Open HQ</Link></section>
    <footer className="site-footer"><Logo size="md" subtitle={null} /><span>Code review and collaboration.</span><div><a href="https://github.com/Rexillar" target="_blank" rel="noreferrer">GitHub</a><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></div><small>© {new Date().getFullYear()} REXILLAR HQ</small></footer>
  </main>;
}
