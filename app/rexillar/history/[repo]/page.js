import Link from 'next/link';
import AppShell from '@/components/AppShell';

export const dynamic = 'force-dynamic';

export default async function PublicHistory({ params }) {
  const repo = params.repo;
  const nameValid = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(repo);
  let commits;
  if (nameValid) {
    try {
      const response = await fetch('https://api.github.com/repos/Rexillar/' + encodeURIComponent(repo) + '/commits?per_page=40', {
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000)
      });
      if (response.ok) commits = await response.json();
      if (response.status === 409) commits = [];
    } catch { /* Offer navigation and a retry through the current URL. */ }
  }
  return <AppShell publicView repository={repo}><main className="space-y-5">
    <Link className="text-sm text-lime-300" href={'/rexillar?repo=' + encodeURIComponent(repo)}>Explore repositories</Link>
    <h1 className="text-2xl font-semibold">{repo} · Git history</h1>
    {!commits ? <p role="alert">Public history is unavailable. Check the repository name or try again later.</p> :
      commits.length === 0 ? <p>No commits yet.</p> :
      <ol className="divide-y divide-white/10">{commits.map(commit => <li key={commit.sha} className="py-3">
        <a className="break-words font-medium" href={commit.html_url}>{commit.commit.message.split('\n')[0]}</a>
        <p className="text-sm text-zinc-400">{commit.sha.slice(0, 7)} · {commit.author?.login || commit.commit.author?.name}</p>
      </li>)}</ol>}
  </main></AppShell>;
}
