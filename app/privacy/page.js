import Link from 'next/link';

export const metadata = {
  title: 'Privacy Policy | REXILLAR HQ',
  description: 'Privacy Policy for REXILLAR HQ.',
};

const sectionStyle = { marginTop: 28 };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-[820px] px-6 py-14 text-zinc-200 leading-relaxed">
      <Link href="/login" className="text-sm text-[#C8F65D] hover:underline">← Back to REXILLAR HQ</Link>
      <h1 className="mt-6 mb-2 text-3xl font-semibold text-zinc-100">Privacy Policy</h1>
      <p className="text-sm text-zinc-400">Effective date: December 10, 2026 · Applies to REXILLAR HQ (rexillar-app.vercel.app)</p>
      <p className="mt-4 text-sm text-zinc-300">
        REXILLAR HQ is a GitHub-connected engineering organization workstation. This policy explains how REXILLAR HQ collects,
        uses, stores, and protects information when you authenticate with GitHub and collaborate in an authorized workspace.
      </p>

      <section style={sectionStyle}>
        <h2 className="text-lg font-semibold text-zinc-100">Information REXILLAR HQ processes</h2>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-zinc-300">
          <li><strong>GitHub account identity:</strong> your GitHub user ID, login handle, display name, and verified email address used for authentication and workspace admission.</li>
          <li><strong>Authorized repository metadata:</strong> repository names, commit history, branch references, pull requests, issues, check runs, and architecture manifests within the organization and repositories you authorize.</li>
          <li><strong>Workspace execution records:</strong> organization projects, internal tasks, engineering decisions, documentation drafts, and audit logs.</li>
          <li><strong>Session tokens:</strong> signed HTTP-only application session cookies used to authenticate requests.</li>
        </ul>
      </section>

      <section style={sectionStyle}>
        <h2 className="text-lg font-semibold text-zinc-100">How REXILLAR HQ uses your data</h2>
        <p className="mt-2 text-sm text-zinc-300">
          REXILLAR HQ uses GitHub and workspace data solely to operate engineering workstations—including Git history inspection,
          architecture mapping, change impact analysis, project execution, and Git-native documentation workflows. REXILLAR HQ does
          not sell user data, serve advertising, or train third-party models on private repository content.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 className="text-lg font-semibold text-zinc-100">Security, access control, and retention</h2>
        <p className="mt-2 text-sm text-zinc-300">
          All workspace access is gated by explicit administrator admission and role-based permissions (`ADMIN`, `MAINTAINER`,
          `CONTRIBUTOR`, `READ`). Traffic is encrypted in transit via HTTPS, GitHub webhooks are HMAC-verified, and short-lived
          GitHub App installation tokens are never exposed to the browser. Workspace records are retained while your organization
          remains active or until an administrator requests deletion.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 className="text-lg font-semibold text-zinc-100">Your choices and contact</h2>
        <p className="mt-2 text-sm text-zinc-300">
          You may revoke GitHub OAuth or GitHub App access at any time in your GitHub settings. For privacy or data-removal
          requests, contact the Rexillar maintainers via{' '}
          <a href="https://github.com/Rexillar/rexillar_app" target="_blank" rel="noreferrer" className="text-[#C8F65D] hover:underline">
            github.com/Rexillar/rexillar_app
          </a>.
        </p>
      </section>
    </main>
  );
}
