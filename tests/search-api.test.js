import { beforeEach, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/rexillar/search/route';
import WorkspaceMember from '@/models/WorkspaceMember';
import TeamMessage from '@/models/TeamMessage';
import OrganizationProject from '@/models/OrganizationProject';
import OrganizationTask from '@/models/OrganizationTask';
import OrganizationDocument from '@/models/OrganizationDocument';

vi.mock('@/lib/mongodb', () => ({ default: vi.fn() }));
vi.mock('@/lib/require-session', () => ({ requireSession: async () => ({ session: { userId: 'u1' } }) }));
vi.mock('@/lib/project-reads', () => ({ projectScope: async () => ({ repositories: ['rexillar_hq'], unavailable: false }) }));
vi.mock('@/lib/repository-reads', () => ({ projectRepositoryFilter: () => ({}) }));
vi.mock('@/models/WorkspaceMember', () => ({ default: { findOne: vi.fn() } }));
vi.mock('@/models/TeamMessage', () => ({ default: { find: vi.fn() } }));
vi.mock('@/models/OrganizationProject', () => ({ default: { distinct: vi.fn() } }));
vi.mock('@/models/OrganizationTask', () => ({ default: { find: vi.fn() } }));
vi.mock('@/models/OrganizationDocument', () => ({ default: { find: vi.fn() } }));

function chain(rows) {
  return { select: () => ({ sort: () => ({ limit: () => ({ lean: async () => rows }) }) }) };
}

beforeEach(() => {
  vi.resetAllMocks();
});

it('denies revoked members from searching', async () => {
  WorkspaceMember.findOne.mockReturnValue({ select: () => ({ lean: async () => ({ admissionStatus: 'REVOKED' }) }) });
  const res = await GET({ url: 'https://hq.test/api/rexillar/search?q=release' });
  expect(res.status).toBe(403);
  expect(TeamMessage.find).not.toHaveBeenCalled();
});

it('restricts non-admitted users to public reviews and excludes tasks and docs', async () => {
  WorkspaceMember.findOne.mockReturnValue({ select: () => ({ lean: async () => null }) });
  TeamMessage.find.mockReturnValue(chain([{ _id: 'm1', channel: 'reviews', body: 'Check PR', authorName: 'Jo' }]));
  const res = await GET({ url: 'https://hq.test/api/rexillar/search?q=Check' });
  expect(res.status).toBe(200);
  expect(TeamMessage.find.mock.calls[0][0]).toMatchObject({
    channel: { $in: ['reviews'] },
    deletedAt: null,
    hiddenFor: { $ne: 'u1' },
  });
  expect(OrganizationTask.find).not.toHaveBeenCalled();
  expect(OrganizationDocument.find).not.toHaveBeenCalled();
});

it('excludes maintainers room for contributors while searching visible tasks and docs', async () => {
  WorkspaceMember.findOne.mockReturnValue({ select: () => ({ lean: async () => ({ admissionStatus: 'ADMITTED', role: 'CONTRIBUTOR' }) }) });
  TeamMessage.find.mockReturnValue(chain([]));
  OrganizationProject.distinct.mockResolvedValue(['p1']);
  OrganizationTask.find.mockReturnValue(chain([{ _id: 't1', projectId: 'p1', title: 'Fix sync', status: 'TODO', priority: 'HIGH' }]));
  OrganizationDocument.find.mockReturnValue(chain([{ _id: 'd1', title: 'Runbook', category: 'ops' }]));

  const res = await GET({ url: 'https://hq.test/api/rexillar/search?q=sync' });
  expect(res.status).toBe(200);
  expect(TeamMessage.find.mock.calls[0][0].channel.$in).not.toContain('maintainers');
  const json = await res.json();
  expect(json.data.tasks).toHaveLength(1);
  expect(json.data.documents).toHaveLength(1);
  expect(json.data.documents[0].href).toBe('/hq/knowledge?doc=d1');
  expect(OrganizationDocument.find.mock.calls[0][0].$and[0].$or).toContainEqual({
    sourceRepository: { $in: ['rexillar_hq'] },
  });
});

it('omits replies hidden by their parent and deep-links to the exact visible reply', async () => {
  WorkspaceMember.findOne.mockReturnValue({ select: () => ({ lean: async () => null }) });
  TeamMessage.find.mockReturnValueOnce(chain([
    { _id: 'm1', parentId: 'hidden', channel: 'reviews', body: 'Hidden match' },
    { _id: 'm2', parentId: 'visible', channel: 'reviews', body: 'Visible match' },
  ])).mockReturnValueOnce({ select: () => ({ lean: async () => [{ _id: 'visible', channel: 'reviews' }] }) });
  const res = await GET({ url: 'https://hq.test/api/rexillar/search?q=match&to=2026-12-13' });
  expect(TeamMessage.find.mock.calls[0][0].createdAt.$lt.toISOString()).toBe('2026-12-14T00:00:00.000Z');
  expect(TeamMessage.find.mock.calls[1][0].hiddenFor).toEqual({ $ne: 'u1' });
  expect((await res.json()).data.messages.map(item => item.href)).toEqual(['/hq/room/reviews?thread=visible&reply=m2']);
});
