import { PublicCommits } from '@/components/CommitGraph';
import { publicRead } from '@/lib/github-public';
import Link from 'next/link';
import AppShell from '@/components/AppShell';

export const dynamic = 'force-dynamic';

export default async function PublicHistory({ params }) {
  const repo = params.repo;
  const nameValid = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(repo);
  let commits;
  if (nameValid) {
    try {
      const response = await publicRead('/repos/Rexillar/' + encodeURIComponent(repo) + '/commits?per_page=40');
      if (response.status === 200) commits = response.data;
      if (response.status === 409) commits = [];
    } catch { /* Offer navigation and a retry through the current URL. */ }
  }
  return <AppShell publicView repository={repo}><main className="space-y-5">
    <Link className="text-sm text-lime-300" href={'/rexillar?repo=' + encodeURIComponent(repo)}>Explore repositories</Link>
    <h1 className="text-2xl font-semibold">{repo} · Git history</h1>
    {!commits ? <p role="alert">Public history is unavailable. Check the repository name or try again later.</p> :
      <PublicCommits commits={commits}/>}
  </main></AppShell>;
}
