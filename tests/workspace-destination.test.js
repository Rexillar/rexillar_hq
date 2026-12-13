import {expect,it,vi} from 'vitest';
import {workspaceDestination,signInPath} from '@/lib/workspace-destination';
it.each(['//other.example','https://example.org','/hq/../login','/api/auth/logout','/hq/%2fother','/login','/hq/../../api/tasks'])('rejects %s',value=>{
  expect(workspaceDestination(value)).toBe('/hq/home');
});
it('preserves repository, thread and query information',()=>{
  const path='/hq/room/reviews?repo=rexillar_hq&thread=123';
  expect(new URL(signInPath(path),'https://example.org').searchParams.get('next')).toBe(path);
});

const db=vi.hoisted(()=>({create:vi.fn(),find:vi.fn()}));
vi.mock('@/lib/mongodb',()=>({default:async()=>{}}));
vi.mock('@/lib/auth',()=>({createSession:async()=> 'session',SESSION_COOKIE:'test',SESSION_MAX_AGE_SECONDS:60}));
vi.mock('@/lib/github-oauth',()=>({
  authorizationUrl:()=> 'https://github.com/login/oauth/authorize', createState:()=> 'state',
  oauthRedirectOrigin:()=> 'https://hq.test', OAUTH_STATE_COOKIE:'state',OAUTH_STATE_MAX_AGE_SECONDS:600,
  exchangeCode:async()=>({id:'1',login:'alex',email:'alex@example.org',name:'Alex'})
}));
vi.mock('@/models/OAuthState',()=>({default:{create:db.create,findOne:db.find,deleteOne:async()=>{}}}));
vi.mock('@/models/User',()=>({default:{findOne:async()=>({primaryGithubId:'1',save:async()=>{}})}}));
import {GET as start} from '@/app/api/auth/github/start/route';
import {GET as callback} from '@/app/api/auth/github/callback/route';
it('round trips the destination through the stored OAuth transaction',async()=>{
  const path='/hq/room/reviews?thread=abc&repo=example';
  await start(new Request('https://hq.test/api/auth/github/start?next='+encodeURIComponent(path)));
  const state=db.create.mock.calls[0][0];
  expect(state.nextPath).toBe(path);
  db.find.mockResolvedValue(state);
  const res=await callback({url:'https://hq.test/api/auth/github/callback?state=state&code=test',cookies:{get:()=>({value:'state'})}});
  expect(res.headers.get('location')).toBe('https://hq.test'+path);
});
