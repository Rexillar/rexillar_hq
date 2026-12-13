import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ member: vi.fn(), update: vi.fn() }));
vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }));
vi.mock('@/lib/require-session', () => ({ requireSession: async () => ({ session: { userId: 'owner' } }) }));
vi.mock('@/lib/rexillar', () => ({ memberFor: mocks.member, REXILLAR_ORG: 'Rexillar' }));
vi.mock('@/lib/repository-reads', () => ({ readableRepositories: async () => [], projectRepositoryFilter: () => ({}) }));
vi.mock('@/models/OrganizationProject', () => ({ default: { distinct: async () => ['project'] } }));
vi.mock('@/models/OrganizationTask', () => ({ default: { findOneAndUpdate: mocks.update } }));
import { PATCH } from '@/app/api/hq/tasks/[id]/route';

const id = '507f1f77bcf86cd799439011';
const update = body => PATCH({ json: async () => body }, { params: { id } });
describe('task assignment authority', () => {
  beforeEach(() => vi.resetAllMocks());
  it('checks the owner and visible project in the database update', async () => {
    mocks.member.mockResolvedValue({ role: 'CONTRIBUTOR' });
    mocks.update.mockResolvedValueOnce({ status: 'DONE' }).mockResolvedValueOnce(null);
    expect((await update({ status: 'DONE' })).status).toBe(200);
    expect(mocks.update.mock.calls[0][0]).toMatchObject({ _id: id, ownerUserId: 'owner', projectId: { $in: ['project'] } });
    expect((await update({ status: 'DONE' })).status).toBe(404);
    expect((await update({ title: 'Change title' })).status).toBe(403);
  });
  it('denies a viewer even when a task status is supplied', async () => {
    mocks.member.mockResolvedValue({ role: 'VIEWER' });
    expect((await update({ status: 'DONE' })).status).toBe(403);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('requires a blocked reason when setting status to BLOCKED', async () => {
    mocks.member.mockResolvedValue({ role: 'CONTRIBUTOR' });
    expect((await update({ status: 'BLOCKED' })).status).toBe(400);
    mocks.update.mockResolvedValueOnce({ status: 'BLOCKED', blockedReason: 'Waiting on API' });
    expect((await update({ status: 'BLOCKED', blockedReason: 'Waiting on API' })).status).toBe(200);
  });
});
