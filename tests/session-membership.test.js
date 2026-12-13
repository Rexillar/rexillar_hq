import { beforeEach, expect, it, vi } from 'vitest';
import { requireSession } from '@/lib/require-session';
import { verifySession } from '@/lib/auth';
import { refreshSessionMembership } from '@/lib/membership-revalidation';

vi.mock('@/lib/auth', () => ({ SESSION_COOKIE:'ops_session', verifySession:vi.fn() }));
vi.mock('@/lib/membership-revalidation', () => ({ refreshSessionMembership:vi.fn() }));
const request = path => ({ url:'https://hq.test' + path, cookies:{get:()=>({value:'session'})} });

beforeEach(() => {
  vi.resetAllMocks();
  verifySession.mockImplementation(async () => ({userId:'account'}));
});

it('marks organization API sessions restricted on verification failure and preserves public and personal access', async () => {
  refreshSessionMembership.mockRejectedValue(new Error('provider unavailable'));
  const restricted = await requireSession(request('/api/hq/projects'));
  expect(restricted.session.membershipRestricted).toBe(true);
  for (const path of ['/api/rexillar/public/orgs/Rexillar/repos','/api/personal/notes','/api/tasks']) {
    const { session } = await requireSession(request(path));
    expect(session.membershipRestricted).toBeUndefined();
  }
  expect(refreshSessionMembership).toHaveBeenCalledTimes(1);
});

it('does not check organization membership for invalid session cookies', async () => {
  verifySession.mockResolvedValue(null);
  expect((await requireSession(request('/api/hq/projects'))).response.status).toBe(401);
  expect(refreshSessionMembership).not.toHaveBeenCalled();
});
