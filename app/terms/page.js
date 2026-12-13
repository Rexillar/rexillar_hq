import Link from 'next/link';

export const metadata = {
  title: 'Terms of Service | REXILLAR HQ',
  description: 'Terms of Service for REXILLAR HQ.',
};

const sectionStyle = { marginTop: 28 };

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-[820px] px-6 py-14 text-zinc-200 leading-relaxed">
      <Link href="/login" className="text-sm text-[#C8F65D] hover:underline">← Back to REXILLAR HQ</Link>
      <h1 className="mt-6 mb-2 text-3xl font-semibold text-zinc-100">Terms of Service</h1>
      <p className="text-sm text-zinc-400">Effective date: December 10, 2026</p>
      <p className="mt-4 text-sm text-zinc-300">
        These Terms govern your use of REXILLAR HQ. By signing in or accessing a Rexillar workspace, you agree to these Terms
        and the <Link href="/privacy" className="text-[#C8F65D] hover:underline">Privacy Policy</Link>.
      </p>

      <section style={sectionStyle}>
        <h2 className="text-lg font-semibold text-zinc-100">Service scope</h2>
        <p className="mt-2 text-sm text-zinc-300">
          REXILLAR HQ provides an engineering operations workstation connected to GitHub repositories. GitHub remains the
          authoritative source for repository code, issues, pull requests, and published documentation.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 className="text-lg font-semibold text-zinc-100">Workspace admission &amp; GitHub permissions</h2>
        <p className="mt-2 text-sm text-zinc-300">
          Signing in with GitHub authenticates your identity but does not automatically grant workspace access. Access to
          organization workstations requires administrator admission and remains subject to your GitHub organization and
          repository permissions.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 className="text-lg font-semibold text-zinc-100">Acceptable use</h2>
        <p className="mt-2 text-sm text-zinc-300">
          You must not attempt to bypass workspace admission, access unauthorized repositories, tamper with webhook signatures,
          or interfere with the availability of the service.
        </p>
      </section>

      <section style={sectionStyle}>
        <h2 className="text-lg font-semibold text-zinc-100">Disclaimer &amp; contact</h2>
        <p className="mt-2 text-sm text-zinc-300">
          REXILLAR HQ is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis. Questions regarding these Terms
          may be raised at{' '}
          <a href="https://github.com/Rexillar/rexillar_app" target="_blank" rel="noreferrer" className="text-[#C8F65D] hover:underline">
            github.com/Rexillar/rexillar_app
          </a>.
        </p>
      </section>
    </main>
  );
}
