import { afterEach, expect, it, vi } from 'vitest';
import { inspectGitHubMembership } from '@/lib/github-membership';
import { getGitHubAuthToken, hasGitHubAppCredentials } from '@/lib/rexillar';

vi.mock('@/lib/rexillar', () => ({REXILLAR_ORG:'Rexillar',getGitHubAuthToken:vi.fn(),hasGitHubAppCredentials:vi.fn()}));
const profile = { id:'42', login:'teammate' };
const payload = id => ({user:{id},organization:{login:'rexillar'}});
afterEach(() => vi.unstubAllGlobals());

it('classifies membership only when the response matches the signed-in GitHub identity', async () => {
  hasGitHubAppCredentials.mockReturnValue(true);
  getGitHubAuthToken.mockResolvedValue('test-token');
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({...payload(42),state:'active'}))
    .mockResolvedValueOnce(Response.json({...payload(42),state:'pending'}))
    .mockResolvedValueOnce(Response.json({...payload(43),state:'active'}))
    .mockResolvedValueOnce(new Response(null,{status:503})));
  for (const result of ['ACTIVE','INVITED','UNKNOWN','UNKNOWN']) {
    expect(await inspectGitHubMembership(profile)).toBe(result);
  }
});

it('distinguishes an absent membership from failures that make GitHub status ambiguous', async () => {
  hasGitHubAppCredentials.mockReturnValue(true);
  getGitHubAuthToken.mockResolvedValue('test-token');
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(new Response(null,{status:404}))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(new Response(null,{status:404}))
    .mockResolvedValueOnce(new Response(null,{status:403})));
  expect(await inspectGitHubMembership(profile)).toBe('OUTSIDE');
  expect(await inspectGitHubMembership(profile)).toBe('UNKNOWN');
});
