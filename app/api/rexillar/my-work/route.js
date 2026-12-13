import { readableRepositories } from '@/lib/repository-reads';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import { requireSession } from '@/lib/require-session';
import { memberFor, REXILLAR_ORG } from '@/lib/rexillar';
import GitHubRecord from '@/models/GitHubRecord';
import RepositorySync from '@/models/RepositorySync';

export async function GET(request) {
  const {session,response}=await requireSession(request);
  if(response) return response;
  try {
    await dbConnect();
    const member=await memberFor(session);
    const empty=status=>NextResponse.json({success:true,data:{issues:[],reviews:[],status}});
    if(!member.githubLogin) return empty('Connect your GitHub login in Settings to see My Work.');
    const repos=await readableRepositories(session,REXILLAR_ORG);
    if(!repos.length) return empty('No readable repositories are selected.');
    const filter={org:REXILLAR_ORG,repository:{$in:repos},state:'open'};
    const [issues,reviews, sync]=await Promise.all([
      GitHubRecord.find({...filter,kind:'issue',assignees:member.githubLogin}).select('-payload').lean(),
      GitHubRecord.find({...filter,kind:'pull',requestedReviewers:member.githubLogin}).select('-payload').lean(),
      RepositorySync.find({_id:{$in:repos.map(repo=>REXILLAR_ORG+'/'+repo.toLowerCase())}}).lean(),
    ]);
    const partial = sync.length < repos.length || sync.some(row=>row.failed || !row.succeededAt);
    return NextResponse.json({success:true,data:{issues,reviews,status:partial ? 'Some repositories still need a successful sync.' : 'cached'}});
  } catch(error) {
    return NextResponse.json({success:false,error:error.message},{status:error.status || 500});
  }
}
