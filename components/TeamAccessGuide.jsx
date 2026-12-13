'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import AppShell from './AppShell';

const guides = {
  projects: ['Projects','Project boards, owners and assignments are available to approved team members. You can still choose a public issue to work on.', 'Find open issues','/explore/issues'],
  impact: ['Change impact','HQ needs team access to analyze a change. Browse the public commit history to inspect a change yourself.', 'Inspect Git history','/explore/git'],
  planner: ['Planning','Planning needs team access. You can browse public code now.', 'Browse code','/rexillar'],
  assignments: ['My Work','Team assignments need approval. Your private tasks and notes are available now.', 'Open personal work','/personal'],
  overview: ['Team overview','This overview is for approved members. Home shows your current review discussions.', 'Go to Home','/hq/home'],
  team: ['Team today','Only approved members can see internal assignments.', 'Open personal work','/personal'],
  decisions: ['Decisions','Internal decisions need team access. Repository documentation is available now.', 'Read documentation','/explore/docs'],
  room: ['Team discussion','This room needs team access. Only share public work in the review room.', 'Read public reviews','/hq/room/reviews'],
  restricted: ['Team access','This page requires team approval. Check which GitHub account is connected.', 'Check access','/account'],
};

export default function TeamAccessGuide({ section }) {
  const [name, details, action, route] = guides[section] || guides.restricted;
  const repo = useSearchParams().get('repo');
  const suffix = repo && route.startsWith('/explore/') ? '?repo=' + encodeURIComponent(repo) : '';
  return <AppShell publicView><main className="rx-page mx-auto max-w-2xl space-y-5 py-6">
    <h1 className="text-2xl font-semibold text-white">{name}</h1>
    <p className="max-w-prose leading-7 text-zinc-300">{details}</p>
    <div className="flex flex-wrap items-center gap-5">
      <Link className="rx-primary" href={route + suffix}>{action}</Link>
      {route !== '/account' && <Link className="rx-link" href="/account">Check team access</Link>}
    </div>
  </main></AppShell>;
}
