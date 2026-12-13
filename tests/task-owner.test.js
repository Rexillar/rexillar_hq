import { beforeEach, expect, it, vi } from 'vitest';
import { PATCH } from '../app/api/hq/tasks/[id]/route';
import { memberFor, WorkspaceAccessError } from '@/lib/rexillar';
import WorkspaceMember from '@/models/WorkspaceMember';
import Task from '@/models/OrganizationTask';

vi.mock('@/models/OrganizationProject', () => ({ default: { distinct: async () => [] } }));
vi.mock('@/lib/repository-reads', () => ({ readableRepositories: async () => [], projectRepositoryFilter: () => ({}) }));
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }));
vi.mock('@/lib/require-session', () => ({ requireSession: async () => ({ session: {} }) }));
vi.mock('@/lib/rexillar', () => ({
  memberFor: vi.fn(), WorkspaceAccessError: class extends Error {}, REXILLAR_ORG: 'Rexillar',
}));
vi.mock('@/models/WorkspaceMember', () => ({ default: { find: vi.fn() } }));
vi.mock('@/models/OrganizationTask', () => ({ default: { findOneAndUpdate: vi.fn() } }));

const updatedAt = new Date().toISOString();
const patch = (ownerGithubLogin, extra = {}) => PATCH({
  json: async () => ({ ownerGithubLogin, updatedAt, ...extra }),
}, { params: { id: 'a'.repeat(24) } });
beforeEach(() => {
  vi.resetAllMocks();
  memberFor.mockResolvedValue({ role: 'MAINTAINER' });
  Task.findOneAndUpdate.mockResolvedValue({});
});
function members(rows) {
  WorkspaceMember.find.mockReturnValue({ select: () => ({ limit: () => ({ lean: async () => rows }) }) });
}
it('resolves an admitted owner server-side and checks the task version', async () => {
  members([{ userId: 'trusted' }]);
  expect((await patch('@Dev', { ownerUserId: 'forged' })).status).toBe(200);
  expect(WorkspaceMember.find).toHaveBeenCalledWith({
    githubLogin: 'dev', admissionStatus: 'ADMITTED', role: { $in: ['ADMIN', 'MAINTAINER', 'MENTOR', 'CONTRIBUTOR'] },
  });
  expect(Task.findOneAndUpdate.mock.calls[0][0]).toMatchObject({ organization: 'Rexillar', updatedAt: new Date(updatedAt) });
  expect(Task.findOneAndUpdate.mock.calls[0][1].$set).toEqual({ ownerUserId: 'trusted', ownerGithubLogin: 'dev' });
});
it('clears both owner fields', async () => {
  await patch('');
  expect(Task.findOneAndUpdate.mock.calls[0][1].$set).toEqual({ ownerUserId: null, ownerGithubLogin: '' });
});
it('rejects unknown and ambiguous logins', async () => {
  for (const rows of [[], [{}, {}]]) {
    members(rows);
    expect((await patch('dev')).status).toBe(400);
  }
  expect(Task.findOneAndUpdate).not.toHaveBeenCalled();
});
it('denies non-maintainers before lookup', async () => {
  memberFor.mockRejectedValue(Object.assign(new WorkspaceAccessError(), { status: 403 }));
  expect((await patch('dev')).status).toBe(403);
  expect(WorkspaceMember.find).not.toHaveBeenCalled();
});
it('rejects stale changes', async () => {
  Task.findOneAndUpdate.mockResolvedValue(null);
  expect((await patch('')).status).toBe(409);
});
