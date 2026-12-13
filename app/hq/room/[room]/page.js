import { notFound } from 'next/navigation';
import WorkstreamRoom from '@/components/WorkstreamRoom';

const validRooms = new Set(['reviews', 'triage', 'release', 'maintainers', 'contributors', 'announcements', 'welcome']);

export default function HqRoomPage({ params }) {
  if (!validRooms.has(params.room)) notFound();
  return <WorkstreamRoom room={params.room} />;
}
