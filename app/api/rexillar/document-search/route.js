import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { github, memberFor, REXILLAR_ORG } from '@/lib/rexillar';
import { resolveReadTarget } from '@/lib/repository-reads';
import { publicRead } from '@/lib/github-public';
import { markdownPath } from '@/lib/documentation';
import { searchBatch } from '@/lib/document-search';

export const dynamic = 'force-dynamic';
const fail = (status,error) => NextResponse.json({error},{status});
export async function POST(request) {
  const {session,response} = await requireSession(request);
  if (response) return response;
  const input = await request.json().catch(()=>null);
  const query = typeof input?.query==='string' ? input.query.toLowerCase().trim() : '';
  const offset = input?.offset ?? 0;
  if (!query || query.length > 200 || !Number.isSafeInteger(offset) || offset<0 ||
      typeof input.repo !== 'string' || !/^[\w-][\w.-]{0,99}$/.test(input.repo)) return fail(400,'Invalid search.');
  const external = input.public === true;
  try {
    let repo = input.repo;
    if (!external) {
      await dbConnect();
      await memberFor(session);
      repo = (await resolveReadTarget(session, REXILLAR_ORG, repo)).repo;
    }
    const base = '/repos/' + REXILLAR_ORG + '/' + encodeURIComponent(repo);
    const read = async suffix => {
      if (!external) return github(base+suffix, {redirect:'error',cache:'no-store'});
      const result = await publicRead(base+suffix);
      if (result.status !== 200) throw new Error('Public resource unavailable.');
      return result.data;
    };
    const meta = await read('');
    if (!meta.id || meta.owner?.login?.toLowerCase() !== 'rexillar' || meta.name !== repo ||
        (external && meta.private !== false)) return fail(403,'Repository unavailable.');
    const tree = await read('/git/trees/HEAD?recursive=1');
    if (!tree.sha || !Array.isArray(tree.tree)) return fail(503,'File list unavailable.');
    if (offset && input.revision !== tree.sha) return fail(409,'Files changed. Refresh the list and search again.');
    const entries = tree.tree.filter(f=>f.type==='blob' && f.mode!=='120000' && markdownPath(f.path));
    const results = await searchBatch(entries, (external?'public:':'hq:')+meta.id, query, offset,
      sha=>read('/git/blobs/'+encodeURIComponent(sha)));
    return NextResponse.json({...results,revision:tree.sha,truncated:!!tree.truncated},{headers:{'Cache-Control':'private, no-store'}});
  } catch (error) {
    return fail(error.status===403 ? 403 : 503,'Search unavailable. Check repository access and retry.');
  }
}
