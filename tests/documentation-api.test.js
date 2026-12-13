import { beforeEach, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/hq/docs/route';

const m = vi.hoisted(() => ({ github: vi.fn(), access: vi.fn(), drafts: vi.fn() }));
vi.mock('@/lib/require-session', () => ({ requireSession: async () => ({ session: { userId: 'fixture' } }) }));
vi.mock('@/lib/mongodb', () => ({ default: async () => {} }));
vi.mock('@/lib/repository-reads', () => ({ resolveReadTarget: m.access }));
vi.mock('@/lib/rexillar', () => ({
  getActiveOrg: async () => 'Rexillar', memberFor: async () => ({ role: 'VIEWER' }), github: m.github,
}));
vi.mock('@/models/DocumentationDraft', () => ({ default: { find: m.drafts } }));
vi.mock('@/models/DocumentationAudit', () => ({ default: {} }));

const get = query => GET(new Request('https://example.org/api/hq/docs?repo=sample&' + query));
beforeEach(() => {
  vi.clearAllMocks();
  m.access.mockResolvedValue({ repo: 'sample', allowed: ['sample'] });
  m.github.mockImplementation(async url => url.includes('/git/trees/')
    ? { tree: [{ type: 'blob', path: 'nested/first steps.md' }, { type: 'blob', path: 'src/index.js' }] }
    : { type: 'file', size: 7, encoding: 'base64', content: Buffer.from('# Guide').toString('base64') });
});

it('opens the first readable file when README is missing and withholds draft data', async () => {
  const { data } = await (await get('')).json();
  expect(data).toMatchObject({ files: ['nested/first steps.md'], filePath:'nested/first steps.md', liveContent:'# Guide', writeCapable:false });
  expect(m.github.mock.calls[1][0]).toBe('/repos/Rexillar/sample/contents/nested/first%20steps.md');
  expect(m.drafts).not.toHaveBeenCalled();
  expect((await POST({})).status).toBe(403);
});

it('checks access on every content search and rejects invalid paths before GitHub', async () => {
  const url = 'contentOnly=1&path=guide.md';
  const response = await get(url);
  expect((await response.json()).data).toEqual({ text: '# Guide' });
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  m.access.mockRejectedValueOnce(Object.assign(new Error('No longer readable'), { status: 403 }));
  expect((await get(url)).status).toBe(403);
  expect((await get('contentOnly=1&path=..%2Fprivate.md')).status).toBe(400);
  expect(m.github).toHaveBeenCalledTimes(1);
});
