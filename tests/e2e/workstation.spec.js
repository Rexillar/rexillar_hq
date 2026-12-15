import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { SignJWT } from 'jose';

const SESSION_SECRET = process.env.SESSION_SECRET || 'ci-placeholder-session-secret-32chars';

async function createTestSessionCookie(overrides = {}) {
  const secret = new TextEncoder().encode(SESSION_SECRET);
  return new SignJWT({
    email: overrides.email || 'maintainer@rexillar.dev',
    name: overrides.name || 'Rexillar Maintainer',
    githubLogin: overrides.githubLogin || 'mohitrajsinh',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('ops')
    .setAudience('ops-web')
    .setSubject(overrides.userId || '507f1f77bcf86cd799439011')
    .setIssuedAt()
    .setExpirationTime('1d')
    .sign(secret);
}

async function mockAuthenticatedWorkspace(page, { admissionStatus = 'ADMITTED', role = 'ADMIN' } = {}) {
  await page.route('**/api/auth/me', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        user: {
          id: '507f1f77bcf86cd799439011',
          email: 'maintainer@rexillar.dev',
          name: 'Rexillar Maintainer',
          githubLogin: 'mohitrajsinh',
        },
      }),
    });
  });

  await page.route('**/api/hq/**', async route => {
    const url = route.request().url();
    if (new URL(url).pathname === '/api/hq/access') {
      await route.fulfill({ json: { admitted: admissionStatus === 'ADMITTED', canManage: admissionStatus === 'ADMITTED' && ['ADMIN', 'MAINTAINER'].includes(role) } });
      return;
    }
    if (admissionStatus !== 'ADMITTED') {
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error:
            admissionStatus === 'REVOKED'
              ? 'Workspace access has been revoked by an administrator.'
              : 'Workspace admission is pending administrator approval.',
        }),
      });
      return;
    }

    if (url.includes('/api/hq/git/tree')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          repo: 'rexillar_app',
          ref: 'main',
          tree: [
            { path: 'README.md', type: 'blob', size: 1024 },
            { path: 'app/hq/page.js', type: 'blob', size: 2048 },
          ],
          branches: [{ name: 'main', protected: true }],
        }),
      });
      return;
    }

    if (url.includes('/api/hq/git')) {
      const repoName = new URL(url).searchParams.get('repo') || 'rexillar_app';
      const commit = {
        sha: 'cb293be1234567890abcdef1234567890abcdef12',
        shortSha: 'cb293be', headline: 'Improve project loading states',
        message: 'Improve project loading states', authorName: 'Contributor',
        date: '2026-12-10T12:00:00Z', parents: [], branches: ['main'],
      };
      const data = url.includes('/commit?') ? {
        ...commit, url: 'https://github.com/Rexillar/rexillar_app', files: [],
        stats: { additions: 12, deletions: 4 },
      } : {
        repoName, repository: 'Rexillar/' + repoName, branch: 'main',
        availableRepos: ['example', 'rexillar_app'], branches: [{ name: 'main', protected: true, sha: commit.sha }],
        commits: [commit], tags: [],
      };
      await route.fulfill({ json: { success: true, data } });
      return;
    }

    if (url.includes('/api/hq/architecture')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          org: 'Rexillar',
          repo: 'rexillar_app',
          repos: [{ name: 'rexillar_app' }],
          commitSha: 'cb293be',
          scannedAt: '2026-12-10T12:00:00Z',
          nodes: [
            {
              id: 'next',
              label: 'Next.js App Router',
              category: 'Client',
              version: '14.2.35',
              evidenceFile: 'package.json',
              confidence: 'verified',
              layer: 'Client',
            },
          ],
          edges: [],
        }),
      });
      return;
    }

    if (url.includes('/api/hq/docs')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            repository:'Rexillar/rexillar_hq', repoName:'rexillar_hq', availableRepos:['rexillar_hq'],
            files:['README.md'], filePath:'README.md', liveSha:'123abc',
            liveContent:'# Workspace guide\n\n[Unsafe](javascript:invalid) [Documentation](https://docs.github.com)',
            drafts:[], audits:[], role, writeCapable:role === 'ADMIN' || role === 'MAINTAINER',
          },
        }),
      });
      return;
    }

    if (url.includes('/api/hq/impact')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            organization: 'Rexillar',
            repository: 'rexillar_app',
            availableRepos: ['rexillar_app'],
            recentCommits: [{ sha: 'cb293be1234567890abcdef1234567890abcdef12', shortSha: 'cb293be', message: 'Test commit', author: 'mohitrajsinh' }],
            openPrs: [],
            target: { kind: 'commit', title: 'cb293be · Test commit', sha: 'cb293be', url: 'https://github.com/Rexillar/rexillar_app' },
            checks: [{ name: 'quality-gates', status: 'completed', conclusion: 'success' }],
            report: {
              changedFiles: [{ filename: 'lib/auth.js', status: 'modified', additions: 5, deletions: 2, layers: ['Backend'], securitySensitive: true, reasons: ['Auth boundary'] }],
              affectedLayers: ['Backend'],
              directlyAffected: [{ id: 'backend-auth', name: 'JOSE Session & OAuth', category: 'Backend', provenance: 'verified', relationship: 'MODIFIES', reason: 'Directly modifies lib/auth.js' }],
              potentiallyImpacted: [],
              securitySensitiveFiles: ['lib/auth.js'],
              docReviewCandidates: [{ path: 'docs/SECURITY_ARCHITECTURE.md', reason: 'Security boundary modified' }],
              testCandidates: [{ path: 'tests/security.test.js', reason: 'Security-sensitive file modified' }],
              releaseReadiness: 'security-review-required',
            },
          },
        }),
      });
      return;
    }

    if (url.includes('/api/hq/context')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          org: 'Rexillar',
          repo: 'rexillar_app',
          summary: { projects: 1, issuesAndPrs: 2, docs: 1 },
          relationships: [
            {
              type: 'Project',
              verification: 'verified',
              title: 'REXILLAR_APP · REXILLAR HQ',
              status: 'Open',
            },
          ],
        }),
      });
      return;
    }

    if (url.includes('/api/hq/members')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          members: [
            {
              userId: '507f1f77bcf86cd799439011',
              email: 'maintainer@rexillar.dev',
              githubLogin: 'mohitrajsinh',
              role,
              admissionStatus,
            },
          ],
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, projects: [], items: [], tasks: [], decisions: [], deliveries: [] }),
    });
  });

  await page.route('**/api/rexillar/**', async route => {
    if (admissionStatus !== 'ADMITTED') {
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: 'Workspace admission is pending administrator approval.' }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        connected: true,
        org: 'Rexillar',
        repos: [{ name: 'rexillar_app', fullName: 'Rexillar/rexillar_app' }],
        issues: [],
        triage: [],
        messages: [],
      }),
    });
  });
}

const VIEWPORTS = [
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 800 },
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'desktop-1920', width: 1920, height: 1080 },
];

test.describe('P0 Security: Auth & Protected Route Isolation', () => {
  test('redirects signed-out users from protected HQ workstations to /login', async ({ page }) => {
    for (const route of ['/hq', '/hq/projects', '/hq/members', '/hq/architecture', '/explore/docs']) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test('rejects unauthenticated API requests with 401', async ({ request }) => {
    for (const api of [
      '/api/hq/projects',
      '/api/hq/members',
      '/api/hq/architecture',
      '/api/hq/docs',
      '/api/hq/git',
    ]) {
      const res = await request.get(api);
      expect(res.status()).toBe(401);
    }
  });
});

test.describe('P1 Responsive Layout & Accessibility (axe-core)', () => {
  for (const vp of VIEWPORTS) {
    test(`public landing and demo have zero horizontal overflow at ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of ['/', '/demo', '/login']) {
        await page.goto(route);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `Horizontal overflow detected on ${route} at ${vp.name}`).toBe(false);
      }
    });
  }

  test('interactive /demo workspace switches projects and passes axe-core critical checks', async ({ page }) => {
    await page.goto('/demo');
    await expect(page.getByRole('heading', { name: 'Project execution' })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    const critical = results.violations.filter(v => v.impact === 'critical');
    expect(critical).toEqual([]);
  });
});

test.describe('P0/P1 Authenticated Workstation, Isolation & Accessibility Gates', () => {
  test('rejects tampered ops_session cookie on protected routes and APIs', async ({ page, context }) => {
    await context.addCookies([
      {
        name: 'ops_session',
        value: 'tampered.jwt.token',
        domain: '127.0.0.1',
        path: '/',
      },
    ]);

    await page.goto('/hq');
    await expect(page).toHaveURL(/\/login/);

    const apiRes = await page.request.get('/api/hq/projects');
    expect(apiRes.status()).toBe(401);
  });

  test('renders authenticated HQ workstations with zero horizontal overflow across mobile, tablet, and desktop', async ({
    page,
    context,
  }) => {
    const token = await createTestSessionCookie();
    await context.addCookies([
      {
        name: 'ops_session',
        value: token,
        domain: '127.0.0.1',
        path: '/',
      },
    ]);
    await mockAuthenticatedWorkspace(page, { admissionStatus: 'ADMITTED', role: 'ADMIN' });

    const routes = ['/hq', '/hq/git', '/hq/architecture', '/hq/impact', '/hq/docs', '/hq/members'];
    const testViewports = [VIEWPORTS[0], VIEWPORTS[1], VIEWPORTS[2]];

    for (const vp of testViewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of routes) {
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `Horizontal overflow on ${route} at ${vp.name}`).toBe(false);
      }
    }
  });

  test('opens Context Graph inspector on mobile without horizontal overflow', async ({ page, context }) => {
    const token = await createTestSessionCookie();
    await context.addCookies([
      { name: 'ops_session', value: token, domain: '127.0.0.1', path: '/' },
    ]);
    await mockAuthenticatedWorkspace(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/hq/git');

    const contextBtn = page.getByRole('button', { name: /Context Graph/i }).first();
    await contextBtn.click();
    await expect(page.getByText('Engineering Context Graph')).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });

  test('authenticated workstations pass axe-core WCAG 2A/2AA critical checks', async ({ page, context }) => {
    const token = await createTestSessionCookie();
    await context.addCookies([
      { name: 'ops_session', value: token, domain: '127.0.0.1', path: '/' },
    ]);
    await mockAuthenticatedWorkspace(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    for (const route of ['/hq', '/hq/git', '/hq/architecture', '/hq/impact', '/hq/docs']) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();
      const critical = results.violations.filter(v => v.impact === 'critical');
      expect(critical, `Critical axe violations on ${route}`).toEqual([]);
    }
  });

  test('public /privacy and /terms reflect REXILLAR HQ identity without legacy OPS branding', async ({ page }) => {
    for (const route of ['/privacy', '/terms']) {
      await page.goto(route);
      const text = await page.locator('main').innerText();
      expect(text).toContain('REXILLAR HQ');
      expect(text).not.toMatch(/ops\.mohitrajsinh\.me|Gmail/i);
    }
  });
});

test('pending contributor can explore public Git and switch to personal work', async ({ page, context }) => {
  await context.addCookies([{ name: 'ops_session', value: await createTestSessionCookie(), domain: '127.0.0.1', path: '/' }]);
  await mockAuthenticatedWorkspace(page, { admissionStatus: 'PENDING', role: 'CONTRIBUTOR' });
  await page.route('**/api/rexillar/public/orgs/Rexillar/repos?**', route => route.fulfill({
    json: [{ id: 1, name: 'public-example', private: false, owner: { login: 'Rexillar' } }]
  }));
  await page.goto('/rexillar');
  await expect(page.getByRole('heading', { name: 'Explore Rexillar' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Inspect Git history' })).toHaveAttribute('href', '/rexillar/history/public-example');
  await page.route('**/api/rexillar/public/repos/Rexillar/public-example/commits?**', route => route.fulfill({json:[
    {sha:'abcdef1',commit:{message:'Merge feature'},parents:[{sha:'abcdef2'},{sha:'abcdef3'}]},
    {sha:'abcdef2',commit:{message:'Base commit'},parents:[]},
    {sha:'abcdef3',commit:{message:'Feature commit'},parents:[]},
  ]}));
  await page.goto('/hq/git');
  await expect(page.getByRole('img',{name:'Commit graph'}).locator('path')).toHaveCount(2);
  await page.getByRole('button',{name:/Merge feature/}).click();
  await expect(page.getByText('View commit on GitHub')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Git history' })).toBeVisible();
  await page.route('**/api/tasks', route => route.fulfill({ json: { success: true, data: [] } }));
  await page.route('**/api/personal/notes', route => route.fulfill({ json: { success: true, data: [] } }));
  await page.getByRole('link', { name: 'My Work', exact: true }).click();
  await page.getByRole('link', { name: 'Personal', exact: true }).click();
  await expect(page).toHaveURL(/\/personal$/);
});

test('two open HQ tabs remove private projects after a revocation check', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name:'ops_session', value:await createTestSessionCookie(), url:baseURL }]);
  const second = await context.newPage();
  let admitted = true;
  for (const tab of [page,second]) {
    await tab.clock.install();
    await mockAuthenticatedWorkspace(tab);
    await tab.route('**/api/hq/access', route => route.fulfill({
      json:{ admitted, canManage:admitted, status:admitted ? 'ADMITTED' : 'REVOKED' },
    }));
    await tab.route('**/api/hq/projects', route => route.fulfill({ json:{
      success:true, data:[{ _id:'507f1f77bcf86cd799439012', name:'Private rollout', identifier:'PLAN', repositoryNames:[] }],
      member:{ role:'ADMIN' },
    } }));
  }
  await Promise.all([page.goto('/hq/projects'), second.goto('/hq/projects')]);
  for (const tab of [page,second]) await expect(tab.getByText('Private rollout', {exact:true})).toBeVisible();
  admitted = false;
  for (const tab of [page,second]) {
    await tab.bringToFront();
    await tab.clock.fastForward(30000);
    await expect(tab.getByRole('link',{name:'Check team access'})).toBeVisible();
    await expect(tab.getByText('Private rollout',{exact:true})).toHaveCount(0);
  }
});

test('command palette opens a filtered message in its exact thread at 360 px', async ({ page, context }) => {
  const thread = '507f1f77bcf86cd799439001';
  const reply = '507f1f77bcf86cd799439002';
  const body = 'Searchable release reply';
  await page.setViewportSize({ width: 360, height: 800 });
  await context.addCookies([{ name: 'ops_session', value: await createTestSessionCookie(), domain: '127.0.0.1', path: '/' }]);
  await mockAuthenticatedWorkspace(page);
  await page.route('**/api/rexillar/search?**', route => {
    const params = new URL(route.request().url()).searchParams;
    const messages = params.get('q') === 'release' && params.get('channel') === 'reviews'
      ? [{ id: reply, body, author: 'teammate', href: '/hq/room/reviews?thread=' + thread + '&reply=' + reply }]
      : [];
    return route.fulfill({ json: { success: true, data: { messages, tasks: [], documents: [] } } });
  });
  await page.route('**/api/rexillar/messages?**', route => {
    const params = new URL(route.request().url()).searchParams;
    const root = { _id: thread, body: 'Release thread', authorName: 'Teammate', createdAt: new Date().toISOString() };
    const row = { ...root, _id: reply, parentId: thread, body };
    return route.fulfill({ json: params.get('parentId')
      ? { success: true, writable: true, parent: root, data: [row], target: row }
      : { success: true, writable: true, data: [root] } });
  });
  await page.goto('/hq/room/reviews');
  await page.getByRole('button', { name: 'Open command palette' }).click();
  const dialog = page.getByRole('dialog', { name: 'Command palette' });
  await dialog.getByPlaceholder('Search workspace…').fill('release');
  await dialog.getByRole('combobox', { name: 'Room' }).selectOption('reviews');
  await dialog.getByRole('option', { name: /Searchable release reply/ }).click();
  await expect(page).toHaveURL(new RegExp('thread=' + thread + '&reply=' + reply));
  await expect(page.locator('#message-' + reply)).toContainText(body);
});

test('public architecture and docs open in-app after sign-in without organization approval', async ({ page, context }) => {
  await context.addCookies([{ name: 'ops_session', value: await createTestSessionCookie(), domain: '127.0.0.1', path: '/' }]);
  await mockAuthenticatedWorkspace(page, { admissionStatus: 'PENDING', role: 'CONTRIBUTOR' });
  let privateRequests = 0;
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/hq/') && !request.url().endsWith('/api/hq/access')) privateRequests++; });
  await page.route('**/api/rexillar/public/orgs/Rexillar/repos?**', route => route.fulfill({ json: [{ name: 'sample', private: false, owner: {login:'Rexillar'} }] }));
  await page.route('**/api/rexillar/public/repos/Rexillar/sample/contents', route => route.fulfill({ json: [{ type:'dir', name:'src', path:'src' }] }));
  await page.route('**/api/rexillar/public/repos/Rexillar/sample/contents/src', route => route.fulfill({ json: [{ type:'file', name:'main.js', path:'src/main.js' }] }));
  await page.route('**/api/rexillar/public/repos/Rexillar/sample/git/trees/HEAD', route => route.fulfill({ json:{tree:[{type:'blob',path:'README.md'}]} }));
  await page.route('**/api/rexillar/public/repos/Rexillar/sample/readme', route => route.fulfill({ json: { path:'README.md', size:12, encoding:'base64', content:Buffer.from('Public guide').toString('base64') } }));
  await page.goto('/hq/architecture');
  await expect(page.getByRole('heading', { name: 'Architecture', exact: true })).toBeVisible();
  await page.getByRole('button', { name:'src/', exact:true }).click();
  await expect(page.getByRole('button', { name:'main.js' })).toBeVisible();
  await page.getByRole('link', { name: 'Documentation', exact: true }).click();
  await expect(page.getByText('Public guide', {exact:true})).toBeVisible();
  expect(privateRequests).toBe(0);
});

async function captureNavigation(page, name) {
  if (!process.env.NAV_SHOTS) return;
  await page.evaluate(async () => {
    await Promise.all(Array.from(document.images).filter(image => image.offsetWidth).map(image => image.decode()));
    await Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})));
  });
  await page.screenshot({ path: 'test-results/' + name + '.png' });
}

// These checks exercise the same shell that wraps both repository and organization views.
test('navigation rail, shortcuts, focus, palette and repository context', async ({ page, context }) => {
  await context.addCookies([{ name: 'ops_session', value: await createTestSessionCookie(), domain: '127.0.0.1', path: '/' }]);
  await mockAuthenticatedWorkspace(page);
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.goto('/hq/git?repo=example');
  const rail = page.locator('.hq-rail');
  await expect(page.getByRole('button', { name: 'Open Context Graph' })).toBeVisible();
  await expect(rail).toHaveCSS('width', '224px');
  await expect(rail.getByRole('link')).toHaveCount(9);
  await expect(page.locator('[aria-current="location"]')).toHaveAccessibleName('Code');
  await expect(page.getByRole('link', { name: 'Architecture', exact: true }).first()).toHaveAttribute('href', '/hq/architecture?repo=example');
  await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute('href', /icon\.png/);
  await expect(page.getByText('Improve project loading states').first()).toBeVisible();
  await captureNavigation(page, 'expanded');
  await page.keyboard.press('Control+b');
  await expect(rail).toHaveCSS('width', '56px');
  await expect(rail.locator('img')).toHaveAttribute('src', /Rexillar-R-Monogram/);
  await rail.getByRole('link', { name: 'Documentation' }).focus();
  await expect(rail.getByText('Documentation')).toBeVisible();
  await captureNavigation(page, 'compact');
  await page.reload();
  await expect(rail).toHaveCSS('width', '56px');
  await page.keyboard.press('Control+k');
  const search = page.getByPlaceholder('Search workspace…');
  await search.fill('diagnostics');
  await expect(page.getByRole('option', { name: 'Diagnostics' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+b');
  await expect(rail).toHaveCSS('width', '224px');
  const report = await new AxeBuilder({ page }).include('.hq-rail').include('.hq-bar').include('.hq-module-tabs')
    .withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(report.violations.map(v => v.id)).toEqual([]);
});

test('mobile drawer returns focus, filters actions and closes on navigation', async ({ page, context }) => {
  await context.addCookies([{ name: 'ops_session', value: await createTestSessionCookie(), domain: '127.0.0.1', path: '/' }]);
  await mockAuthenticatedWorkspace(page, { role: 'CONTRIBUTOR' });
  await page.setViewportSize({ width: 360, height: 700 });
  await page.goto('/hq/git');
  const menu = page.getByRole('button', { name: 'Open navigation' });
  await menu.click();
  const drawer = page.getByRole('dialog', { name: 'Workspace navigation' });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('navigation').getByRole('link')).toHaveCount(8);
  await captureNavigation(page, 'drawer');
  const result = await new AxeBuilder({ page }).include('.hq-drawer').withTags(['wcag2a','wcag2aa']).analyze();
  expect(result.violations.map(v => v.id)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await page.route('**/api/rexillar/search?**', route => route.fulfill({
    json: { success: true, data: { messages: [], tasks: [], documents: [] } },
  }));
  await page.keyboard.press('Control+k');
  await page.getByPlaceholder('Search workspace…').fill('diagnostics');
  await expect(page.getByText('No matching results.')).toBeVisible();
  await page.keyboard.press('Escape');
  await menu.click();
  await drawer.getByRole('link', { name: 'Documentation' }).click();
  await expect(page).toHaveURL(/\/hq\/docs/);
  await expect(drawer).toHaveCount(0);
  await expect(page.locator('.hq-content')).toHaveCount(1);
});

for (const role of ['VIEWER', 'CONTRIBUTOR', 'MAINTAINER', 'ADMIN']) {
  test(role + ' can see mixed work and only managers can refresh', async ({ page, context, baseURL }) => {
    await context.addCookies([{name:'ops_session', value:await createTestSessionCookie(), url:baseURL}]);
    await mockAuthenticatedWorkspace(page, {role});
    const data = ['issue','pull','issue','pull'].map((kind, i) => ({
      kind, _id:String(i), number:i+1, repository:'docs', title:'Visible '+kind+' '+i,
      url:'https://github.com/Rexillar/docs/issues/'+(i+1)
    }));
    await page.route('**/api/rexillar/triage', route => route.fulfill({json:{success:true, role, data, readableCount:1}}));
    await page.route('**/api/rexillar/sync', route => route.fulfill({json:{success:true, data:{records:4}}}));
    await page.goto('/rexillar?view=issues');
    await expect(page.getByRole('link',{name:/Visible (issue|pull)/})).toHaveCount(4);
    const refresh = page.getByRole('button',{name:'Refresh GitHub'});
    if (['ADMIN','MAINTAINER'].includes(role)) {
      await refresh.click();
      await expect(page.getByText(/4 open items visible/)).toBeVisible();
    } else {
      await expect(refresh).toHaveCount(0);
      await expect(page.getByRole('button',{name:'Create issue'})).toHaveCount(0);
    }
  });
}

test('manager claims an unassigned project and fills their task handle', async ({page, context, baseURL})=>{
  const id = 'a'.repeat(24);
  await context.addCookies([{name:'ops_session',value:await createTestSessionCookie(),url:baseURL}]);
  await mockAuthenticatedWorkspace(page);
  const project = {_id:id,name:'Example',status:'ACTIVE',health:'ON_TRACK',repositoryNames:[]};
  await page.route('**/api/hq/projects/'+id, route=>{
    const patch = route.request().method()==='PATCH';
    if (patch) expect(route.request().postDataJSON()).toEqual({assignToMe:true});
    return route.fulfill({json:{success:true,canClaim:!patch,data:{...project,ownerGithubLogin:patch?'alex':''}}});
  });
  await page.route('**/api/hq/projects/'+id+'/tasks',route=>route.fulfill({json:{success:true,data:[],member:{role:'ADMIN',githubLogin:'alex'}}}));
  await page.goto('/hq/projects/'+id);
  await page.getByRole('button',{name:'Assign to me',exact:true}).click();
  await expect(page.getByText('@alex',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Add task'}).first().click();
  await page.getByRole('button',{name:'Assign to me (@alex)'}).click();
  await expect(page.getByLabel('Assign to GitHub username')).toHaveValue('alex');
});

test('HQ keeps the navigation rail and one content region across route changes',async({page,context,baseURL})=>{
  await context.addCookies([{name:'ops_session', value:await createTestSessionCookie(), url:baseURL}]);
  await mockAuthenticatedWorkspace(page);
  await page.goto('/hq/git?repo=example');
  await expect(page.getByRole('button',{name:'Open Context Graph'})).toBeVisible();
  const rail=await page.locator('.hq-rail').elementHandle();
  await page.getByRole('link',{name:'Architecture',exact:true}).first().click();
  await expect(page).toHaveURL(/hq\/architecture\?repo=example/);
  expect(await rail.evaluate(el=>el.isConnected)).toBe(true);
  await expect(page.locator('.hq-content')).toHaveCount(1);
});

test('docs opens in MD Viewer and switches modes without rendering unsafe links', async ({ page, context, baseURL }) => {
  await context.addCookies([{name:'ops_session', value:await createTestSessionCookie(), url:baseURL}]);
  await mockAuthenticatedWorkspace(page);
  await page.goto('/hq/docs');
  const article = page.locator('article').filter({hasText:'Workspace guide'});
  await expect(article).toBeVisible();
  await expect(article.getByRole('link',{name:'Documentation'})).toHaveAttribute('href','https://docs.github.com');
  await expect(article.getByRole('link',{name:'Unsafe'})).toHaveCount(0);
  for (const mode of ['Split','Markdown','Rich Text','Git Diff','MD Viewer']) {
    await page.getByRole('button',{name:mode,exact:true}).click();
    if (mode === 'Split' || mode === 'MD Viewer') await expect(article).toBeVisible();
    else await expect(article).toHaveCount(0);
  }
});

test('public documentation supports deep links, folders, search and the mobile file drawer', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'ops_session', value: await createTestSessionCookie(), url: baseURL }]);
  await page.route('**/api/hq/access', route => route.fulfill({json:{admitted:true,canManage:true}}));
  await page.route('**/api/rexillar/document-search',route=>route.fulfill({json:{matches:['docs/Runbook.md'],cursor:4,total:4,skipped:0}}));
  const paths = {
    'README.md': '# Workspace handbook\n\n[Start here](docs/how%20to/Guide.md)',
    'docs/how to/Guide.md': '# First steps\n\n[Back](../../README.md)',
    'docs/Runbook.md': '# Rollback\n\nCheck the recovery token.',
    'CONTRIBUTING.md': '# Contributing',
    'src/ignored.js': 'Ignored',
  };
  let privateCalls = 0;
  page.on('request', req => { if (req.url().includes('/api/hq/docs')) privateCalls++; });
  await page.route('**/api/rexillar/public/orgs/Rexillar/repos?**', route => route.fulfill({json:[{name:'sample',private:false,owner:{login:'Rexillar'}}]}));
  await page.route('**/api/rexillar/public/repos/Rexillar/sample/**', route => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname.split('/sample/')[1]);
    if (path === 'git/trees/HEAD') return route.fulfill({ json:{tree:Object.keys(paths).map(path => ({path,type:'blob'}))} });
    const file = path === 'readme' ? 'README.md' : path.slice('contents/'.length);
    if (!paths[file]) return route.fulfill({status:404});
    return route.fulfill({json:{path:file,size:paths[file].length,encoding:'base64',content:Buffer.from(paths[file]).toString('base64')}});
  });
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/explore/docs?repo=sample');
  await expect(page.getByRole('heading',{name:'Workspace handbook'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Team docs',exact:true})).toHaveAttribute('href','/hq/knowledge?repo=sample');
  await expect(page.getByText('ignored.js')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'CONTRIBUTING.md'})).toBeVisible();
  await page.getByRole('link',{name:'Start here'}).click();
  await expect(page.getByRole('heading',{name:'First steps'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Guide.md'})).toHaveAttribute('aria-current','page');
  await expect(page.getByRole('link',{name:'Open in HQ'})).toHaveAttribute('href','/hq/docs?repo=sample&path=docs%2Fhow%20to%2FGuide.md');
  await page.reload();
  await expect(page.getByRole('heading',{name:'First steps'})).toBeVisible();
  await page.getByRole('button',{name:'Hide files'}).click();
  await expect(page.getByRole('complementary',{name:'Document files'})).toHaveCount(0);
  await page.setViewportSize({width:360,height:800});
  await page.getByRole('button',{name:'Browse files'}).click();
  const dialog = page.getByRole('dialog',{name:'Document files'});
  await expect(dialog).toBeVisible();
  await dialog.getByRole('searchbox').fill('recovery token');
  await dialog.getByRole('button',{name:'Search file contents'}).click();
  await dialog.getByRole('button',{name:'docs/Runbook.md'}).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('heading',{name:'Rollback'})).toBeVisible();
  await expect(page).toHaveURL(/path=docs%2FRunbook.md/);
  await expect(page.getByRole('button',{name:'Save draft'})).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goBack();
  await expect(page.getByRole('heading',{name:'First steps'})).toBeVisible();
  await page.goto('/explore/docs?repo=missing&path=README.md');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Repository unavailable');
  await expect(page.locator('article')).toHaveCount(0);
  expect(privateCalls).toBe(0);
});

test('organization readers see documentation tabs and no publishing controls', async ({page,context,baseURL}) => {
  await context.addCookies([{name:'ops_session',value:await createTestSessionCookie(),url:baseURL}]);
  await mockAuthenticatedWorkspace(page,{role:'VIEWER'});
  await page.goto('/hq/docs?repo=rexillar_hq');
  await expect(page.locator('article')).toContainText('Workspace guide');
  await expect(page.getByRole('link',{name:'Team docs',exact:true})).toHaveAttribute('href','/hq/knowledge?repo=rexillar_hq');
  await expect(page.getByRole('link',{name:'Decisions',exact:true})).toHaveAttribute('href','/hq/decisions?repo=rexillar_hq');
  await expect(page.getByRole('button',{name:'Save draft'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Publish PR'})).toHaveCount(0);
});

test('team docs open by ID and render Markdown for read-only members', async ({page, context, baseURL}) => {
  await context.addCookies([{name:'ops_session',value:await createTestSessionCookie(),url:baseURL}]);
  await mockAuthenticatedWorkspace(page, {role:'VIEWER'});
  await page.route('**/api/hq/documents', route => route.fulfill({json:{
    success:true, member:{role:'VIEWER'}, data:[{_id:'abc', title:'Release guide', category:'RUNBOOK',content:'# Deployment checklist'}],
  }}));
  await page.goto('/hq/knowledge?repo=sample&doc=abc');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading',{name:'Deployment checklist'})).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Edit'})).toHaveCount(0);
  await dialog.getByRole('button',{name:'Close document'}).click();
  await expect(page).toHaveURL(/knowledge\?repo=sample$/);
  await page.getByRole('button',{name:/Release guide/}).click();
  await expect(page).toHaveURL(/doc=abc/);
});

test('mobile review keeps the same send ID on retry and can be resolved and reopened',async({page,context,baseURL})=>{
  await context.addCookies([{name:'ops_session',value:await createTestSessionCookie(),url:baseURL}]);
  await page.setViewportSize({width:375,height:740});
  await mockAuthenticatedWorkspace(page);
  const sent=[];
  let row;
  await page.route('**/api/rexillar/messages**',route=>{
    const request=route.request();
    if (request.url().includes('mentions=1')) return route.fulfill({json:{success:true,logins:['alex'],reviewers:['alex']}});
    if (request.method()==='POST') {
      const input=request.postDataJSON();
      sent.push(input);
      if (sent.length===1) return route.abort();
      row={_id:'b'.repeat(24),authorName:'Test',createdAt:new Date().toISOString(),body:input.body,reviewerLogin:input.reviewer,
        githubUrl:input.githubUrl,reviewState:'OPEN',canResolve:true};
      return route.fulfill({json:{success:true,data:{_id:row._id}}});
    }
    if (request.method()==='PATCH') {
      row.reviewState=request.postDataJSON().reviewState;
      return route.fulfill({json:{success:true}});
    }
    return route.fulfill({json:{success:true,account:'member',writable:true,canMention:true,data:row?[row]:[]}});
  });
  await page.goto('/hq/room/reviews?compose=1');
  await page.getByLabel('Rexillar commit, issue or pull request').fill('app@deadbee');
  await page.getByLabel('Reviewer',{exact:true}).selectOption('alex');
  await page.getByPlaceholder('Ask for a review…').fill('Check the pagination fix');
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.getByRole('button',{name:'Retry send'}).click();
  await expect(page.getByText('Check the pagination fix')).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(sent[0]).toMatchObject({review:true,reviewer:'alex',clientId:expect.any(String)});
  expect(sent[1]).toEqual(sent[0]);
  await page.getByRole('button',{name:'Resolve review'}).click();
  await page.getByRole('button',{name:'Reopen review'}).click();
  await expect(page.getByRole('button',{name:'Resolve review'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('Inbox opens an older thread and restores the reply draft after reload',async({page,context,baseURL})=>{
  await context.addCookies([{name:'ops_session',value:await createTestSessionCookie(),url:baseURL}]);
  await page.setViewportSize({width:390,height:770});
  await mockAuthenticatedWorkspace(page);
  const id='a'.repeat(24);
  const item={id:'message-'+id,kind:'Reviews',title:'Check pagination',detail:'Alex',status:'unread',href:'/hq/room/reviews?thread='+id};
  await page.route('**/api/rexillar/inbox**',route=>{
    if (route.request().method()==='PATCH') item.status=route.request().postDataJSON().status;
    return route.fulfill({json:{success:true,data:[item]}});
  });
  await page.route('**/api/rexillar/messages**',route=>{
    const thread=new URL(route.request().url()).searchParams.get('parentId');
    const root={_id:id,body:'Older review request',authorName:'Alex',createdAt:new Date().toISOString()};
    return route.fulfill({json:{success:true,writable:true,account:'tester',parent:thread===id?root:null,data:[]}});
  });
  await page.goto('/hq/home?view=inbox');
  await page.getByRole('button',{name:'Mark done'}).click();
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await page.getByRole('link',{name:/Check pagination/}).click();
  await expect(page.getByText('Older review request')).toBeVisible();
  expect(item.status).toBe('done');
  const reply=page.getByPlaceholder('Reply in thread…');
  await reply.fill('The second page is covered.');
  await page.reload();
  await expect(reply).toHaveValue('The second page is covered.');
  await page.getByRole('button',{name:'Close thread'}).click();
  await expect(page).toHaveURL(/\/hq\/room\/reviews$/);
  await expect(page.getByPlaceholder('Ask for a review…')).toHaveValue('');
});

test('Home shows GitHub connection advice instead of an empty review queue',async({page,context,baseURL})=>{
  await context.addCookies([{name:'ops_session',value:await createTestSessionCookie(),url:baseURL}]);
  await mockAuthenticatedWorkspace(page);
  const status='Connect your GitHub login in Settings to see My Work.';
  await page.route('**/api/rexillar/my-work',route=>route.fulfill({json:{success:true,data:{status,issues:[],reviews:[]}}}));
  await page.route('**/api/rexillar/inbox**',route=>route.fulfill({json:{success:true,data:[]}}));
  await page.route('**/api/rexillar/messages**',route=>route.fulfill({json:{success:true,writable:true,data:[]}}));
  await page.goto('/hq/home');
  await expect(page.getByText(status,{exact:false})).toBeVisible();
  await expect(page.getByRole('link',{name:'Check account'})).toHaveAttribute('href','/account');
  await expect(page.getByText(/caught up|No pending GitHub reviews/i)).toHaveCount(0);
});

test('Account saves quiet hours and notification privacy without requesting browser permission', async ({page,context,baseURL}) => {
  await context.addCookies([{ name:'ops_session', value:await createTestSessionCookie(), url:baseURL }]);
  await page.addInitScript(() => {
    window.notificationRequests = 0;
    Notification.requestPermission = () => {
      window.notificationRequests++;
      return Promise.resolve('denied');
    };
  });
  await page.setViewportSize({ width:360, height:800 });
  await mockAuthenticatedWorkspace(page);
  const defaults = { quietEnabled:false, quietStart:'22:00', quietEnd:'07:00', hideSender:true, timeZone:'UTC' };
  await page.route('**/api/auth/me', route => route.fulfill({
    json:{success:true,data:{user:{displayName:'Tester',githubLogin:'tester'}}},
  }));
  let values = defaults;
  await page.route('**/api/rexillar/notification-preferences', route => {
    if (route.request().method() === 'PATCH') values = route.request().postDataJSON();
    return route.fulfill({ json:{ success:true, data:values, stored:true, quietNow:false } });
  });
  await page.goto('/account');
  await page.getByRole('checkbox', {name:'Quiet hours',exact:true}).check();
  await page.getByLabel('Start', {exact:true}).fill('21:30');
  await page.getByLabel('Time zone', {exact:true}).fill('Asia/Kolkata');
  await expect(page.getByRole('checkbox', {name:/Hide sender/})).toBeChecked();
  await page.getByRole('button',{name:'Save notification settings'}).click();
  await expect(page.getByText('Saved notification settings.')).toBeVisible();
  expect(values).toEqual({ ...defaults, quietEnabled:true, quietStart:'21:30', timeZone:'Asia/Kolkata' });
  expect(await page.evaluate(() => window.notificationRequests)).toBe(0);
});
