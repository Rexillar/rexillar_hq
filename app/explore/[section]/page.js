import { notFound } from 'next/navigation';
import PublicWorkstation, { PublicDocsEntry } from '@/components/PublicWorkstation';
import { sections } from '@/lib/public-reader';

export default function ExplorePage({ params, searchParams }) {
  if (!Object.hasOwn(sections, params.section)) notFound();
  const repo = typeof searchParams.repo === 'string' ? searchParams.repo : '';
  if (params.section === 'docs') return <PublicDocsEntry key={repo} initialRepo={repo} />;
  return <PublicWorkstation key={params.section + ':' + repo} section={params.section} initialRepo={repo} />;
}
