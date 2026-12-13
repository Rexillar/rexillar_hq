import crypto from 'crypto';
import { describe, expect, it, vi, beforeEach } from 'vitest';

// Mock Mongoose models before importing lib/rexillar.js
const mockFindOneAndUpdate = vi.fn();
const mockFindOne = vi.fn();
const mockCreate = vi.fn();
const mockCountDocuments = vi.fn();

vi.mock('@/models/WorkspaceMember', () => ({
  default: {
    findOneAndUpdate: (...args) => mockFindOneAndUpdate(...args),
    findOne: (...args) => mockFindOne(...args),
    create: (...args) => mockCreate(...args),
    countDocuments: (...args) => mockCountDocuments(...args),
  },
}));

const mockIntegrationFindOne = vi.fn();
vi.mock('@/models/GitHubRecord', () => ({ default: {} }));
vi.mock('@/models/WorkspaceIntegration', () => ({
  default: {
    findOne: (...args) => mockIntegrationFindOne(...args),
  },
}));

import { createSession, verifySession } from '@/lib/auth';
import { getActiveOrg, memberFor, requireMaintainer, resolveMembership, webhookValid, WorkspaceAccessError } from '@/lib/rexillar';
import { validateDocPath } from '@/lib/docs-path';

describe('P0 Security: Webhook HMAC Verification', () => {
  beforeEach(() => {
    process.env.REXILLAR_GITHUB_WEBHOOK_SECRET = 'test-webhook-secret-123';
  });

  it('accepts valid sha256 HMAC signatures', () => {
    const payload = JSON.stringify({ action: 'opened', repository: { name: 'rexillar_app' } });
    const sig = `sha256=${crypto.createHmac('sha256', 'test-webhook-secret-123').update(payload).digest('hex')}`;
    expect(webhookValid(payload, sig)).toBe(true);
  });

  it('rejects tampered payloads and mismatched-length signatures without throwing', () => {
    const payload = JSON.stringify({ action: 'opened' });
    expect(webhookValid(payload, 'sha256=invalid')).toBe(false);
    expect(webhookValid(payload, '')).toBe(false);
  });
});

describe('P0 Security: Documentation Path Traversal Prevention', () => {
  it('allows valid README.md and docs/**/*.md paths', () => {
    expect(validateDocPath('README.md')).toBe('README.md');
    expect(validateDocPath('/docs/architecture/SYSTEM.md')).toBe('docs/architecture/SYSTEM.md');
  });

  it('blocks directory traversal, backslashes, and non-markdown files', () => {
    expect(validateDocPath('../.env')).toBeNull();
    expect(validateDocPath('docs/../../package.json')).toBeNull();
    expect(validateDocPath('docs\\secret.md')).toBeNull();
    expect(validateDocPath('app/api/auth/login/route.js')).toBeNull();
  });
});

describe('P0 Security: Strict Workspace Admission & RBAC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.REXILLAR_ADMIN_EMAILS = 'admin@rexillar.dev';
    process.env.REXILLAR_ADMIN_LOGINS = '';
    mockCountDocuments.mockResolvedValue(1);
  });

  it('auto-admits configured bootstrap admin emails as ADMIN', async () => {
    mockFindOneAndUpdate.mockResolvedValueOnce({
      userId: 'u1',
      role: 'ADMIN',
      admissionStatus: 'ADMITTED',
    });

    const member = await memberFor({ userId: 'u1', email: 'admin@rexillar.dev', githubLogin: 'mohit' });
    expect(member.role).toBe('ADMIN');
    expect(member.admissionStatus).toBe('ADMITTED');
  });

  it('rejects un-admitted GitHub OAuth users with 403 WorkspaceAccessError', async () => {
    mockFindOne.mockResolvedValueOnce(null);
    mockCreate.mockResolvedValueOnce({
      userId: 'u2',
      role: 'CONTRIBUTOR',
      admissionStatus: 'PENDING',
    });

    await expect(
      memberFor({ userId: 'u2', email: 'stranger@example.com', githubLogin: 'stranger' }),
    ).rejects.toThrow(WorkspaceAccessError);
  });

  it('rejects REVOKED members even if they previously existed', async () => {
    mockFindOne.mockResolvedValueOnce({
      userId: 'u3',
      role: 'MAINTAINER',
      admissionStatus: 'REVOKED',
    });

    await expect(
      memberFor({ userId: 'u3', email: 'former@example.com' }),
    ).rejects.toThrow('Workspace access has been revoked by an administrator.');
  });

  it('keeps an explicitly pending admin role pending until admission', async () => {
    mockFindOne.mockResolvedValueOnce({
      userId: 'u5',
      role: 'ADMIN',
      admissionStatus: 'PENDING',
      githubLogin: 'owner',
      save: vi.fn(),
    });

    await expect(memberFor({ userId: 'u5', email: 'owner@example.com', githubLogin: 'owner' })).rejects.toThrow(WorkspaceAccessError);
  });

  it('blocks CONTRIBUTOR from maintainer-only actions', async () => {
    mockFindOne.mockResolvedValueOnce({
      userId: 'u4',
      role: 'CONTRIBUTOR',
      admissionStatus: 'ADMITTED',
      githubLogin: 'contrib',
    });

    await expect(
      requireMaintainer({ userId: 'u4', email: 'contrib@example.com' }),
    ).rejects.toThrow('Maintainer permission required.');
  });

  it('allows MAINTAINER and ADMIN for maintainer-only actions', async () => {
    mockFindOne.mockResolvedValueOnce({
      userId: 'u6',
      role: 'MAINTAINER',
      admissionStatus: 'ADMITTED',
      githubLogin: 'maint',
    });

    const maint = await requireMaintainer({ userId: 'u6', email: 'maint@example.com' });
    expect(maint.role).toBe('MAINTAINER');
  });

  it('keeps the first unassigned account pending for restricted resources', async () => {
    process.env.REXILLAR_ADMIN_EMAILS = '';
    process.env.REXILLAR_ADMIN_LOGINS = '';
    mockFindOne.mockResolvedValueOnce(null);
    mockCreate.mockImplementationOnce(async member => member);
    const member = await resolveMembership({ userId: 'first', githubLogin: 'reader' });
    expect(member).toMatchObject({ role: 'CONTRIBUTOR', admissionStatus: 'PENDING' });
    expect(mockFindOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe('P0 Security: Session JWT Verification', () => {
  beforeEach(() => {
    process.env.SESSION_SECRET = 'test-session-secret-minimum-32-chars-ok';
  });

  it('verifies valid signed session tokens and rejects tampered or empty tokens', async () => {
    const token = await createSession({
      _id: 'user-123',
      primaryEmail: 'dev@rexillar.dev',
      displayName: 'Dev User',
      githubLogin: 'devuser',
    });
    const verified = await verifySession(token);
    expect(verified).toEqual({
      userId: 'user-123',
      email: 'dev@rexillar.dev',
      name: 'Dev User',
      githubLogin: 'devuser',
    });

    expect(await verifySession('')).toBeNull();
    expect(await verifySession(`${token}tampered`)).toBeNull();
  });
});

describe('P0 Security: Role Boundaries & Org Context Isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.REXILLAR_ADMIN_EMAILS = 'admin@rexillar.dev';
    process.env.REXILLAR_ADMIN_LOGINS = '';
    mockCountDocuments.mockResolvedValue(1);
  });

  it('rejects unauthenticated null session with 401 WorkspaceAccessError', async () => {
    await expect(resolveMembership(null)).rejects.toThrow('Authentication required.');
    await expect(resolveMembership({})).rejects.toThrow('Authentication required.');
  });

  it('blocks READ members from maintainer-only actions and allows ADMIN', async () => {
    mockFindOne.mockResolvedValueOnce({
      userId: 'u-read',
      role: 'READ',
      admissionStatus: 'ADMITTED',
      githubLogin: 'reader',
    });
    await expect(
      requireMaintainer({ userId: 'u-read', email: 'reader@rexillar.dev' }),
    ).rejects.toThrow('Maintainer permission required.');

    mockFindOne.mockResolvedValueOnce({
      userId: 'u-admin',
      role: 'ADMIN',
      admissionStatus: 'ADMITTED',
      githubLogin: 'owner',
    });
    const admin = await requireMaintainer({ userId: 'u-admin', email: 'owner@rexillar.dev' });
    expect(admin.role).toBe('ADMIN');
  });

  it('pins the workspace to Rexillar despite a custom integration', async () => {
    mockIntegrationFindOne.mockReturnValueOnce({ organization: 'CustomOrg' });
    expect(await getActiveOrg()).toBe('Rexillar');
  });
});
