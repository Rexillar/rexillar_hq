import { afterEach, it, expect, vi } from 'vitest';
import { publicPath, publicRead } from '@/lib/github-public';
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('limits reads to public Rexillar endpoints', () => {
  for (const path of ['repos/other/demo/issues','repos/Rexillar/demo/settings','repos/Rexillar/demo/contents/..','user/repos']) {
    expect(publicPath(path.split('/'), new URLSearchParams())).toBeNull();
  }
  expect(publicPath(['repos','Rexillar','demo','contents','my file'],new URLSearchParams())).toBe('/repos/Rexillar/demo/contents/my%20file');
});
it('uses app credentials only, coalesces reads and filters private results', async () => {
  vi.stubEnv('GITHUB_OAUTH_CLIENT_ID','example');
  vi.stubEnv('GITHUB_OAUTH_CLIENT_SECRET','fixture');
  const fetcher = vi.fn(async () => Response.json([{private:false,owner:{login:'Rexillar'}},{private:true,owner:{login:'Rexillar'}}]));
  vi.stubGlobal('fetch',fetcher);
  const [result] = await Promise.all([publicRead('/orgs/Rexillar/repos'),publicRead('/orgs/Rexillar/repos')]);
  expect(result.data).toHaveLength(1);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][1].headers.Authorization).toMatch(/^Basic /);
});
it('waits for GitHub retry-after before trying again', async () => {
  vi.useFakeTimers();
  const fetcher = vi.fn().mockResolvedValueOnce(new Response('',{status:429,headers:{'Retry-After':'30'}})).mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal('fetch', fetcher);
  const path = '/repos/Rexillar/demo/issues';
  expect((await publicRead(path)).status).toBe(429);
  expect((await publicRead(path)).status).toBe(429);
  expect(fetcher).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(31000);
  expect((await publicRead(path)).status).toBe(200);
});
