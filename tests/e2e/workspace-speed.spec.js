import { test, expect } from '@playwright/test';
import { SignJWT } from 'jose';
import os from 'node:os';
import path from 'node:path';

test.skip(!process.env.REVIEW_TEST_KEY || !!process.env.PLAYWRIGHT_BASE_URL, 'Local test server only');

test.beforeEach(async ({ context, baseURL, page }) => {
  const token = await new SignJWT({ name: 'Reviewer' }).setProtectedHeader({ alg: 'HS256' })
    .setIssuer('ops').setAudience('ops-web').setSubject('speed-test').setExpirationTime('10m')
    .sign(new TextEncoder().encode(process.env.REVIEW_TEST_KEY));
  await context.addCookies([{ name: 'ops_session', value: token, url: baseURL }]);
  await page.setViewportSize({ width: 390, height: 844 });
});

test('workspace speed overlaps requests and reuses public list', async ({ page }) => {
  const start = Date.now();
  const requests = [];
  let privateCalls = 0;
  await page.route('**/api/hq/**', async route => {
    if (!route.request().url().endsWith('/access')) {
      privateCalls++;
      return route.abort();
    }
    requests.push({ kind: 'access', at: Date.now() - start });
    await new Promise(resolve => setTimeout(resolve, 1200));
    await route.fulfill({ json: { admitted: false } });
  });
  await page.route('**/api/rexillar/public/orgs/Rexillar/repos?**', async route => {
    requests.push({ kind: 'list', at: Date.now() - start });
    await new Promise(resolve => setTimeout(resolve, 1200));
    await route.fulfill({ json: [{ name: 'example', private: false, owner: { login: 'Rexillar' } }] });
  });
  await page.route('**/api/rexillar/public/repos/Rexillar/example/contents', route => route.fulfill({ json: [{ type: 'dir', name: 'src', path: 'src' }] }));
  await page.route('**/api/rexillar/public/repos/Rexillar/example/git/trees/HEAD', route => route.fulfill({ json:{tree:[{type:'blob',path:'README.md'}]} }));
  await page.route('**/api/rexillar/public/repos/Rexillar/example/readme', route => route.fulfill({ json: { path: 'README.md', size: 5, encoding: 'base64', content: 'SGVsbG8=' } }));
  await page.goto('/hq/architecture', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Loading Architecture' })).toBeVisible();
  console.log('Shell visible (ms)', Date.now() - start);
  await page.screenshot({ path: path.join(os.tmpdir(), 'rex-workspace-loading.png') });
  await expect(page.getByRole('button', { name: 'src/' })).toBeVisible();
  console.log('Content visible (ms)', Date.now() - start, requests);
  const next = Date.now();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Documentation', exact: true }).click();
  await expect(page.getByText('Hello', { exact: true })).toBeVisible();
  console.log('Second view (ms)', Date.now() - next);
  // Recheck membership for team tabs without re-fetching the public repository list.
  expect(requests.filter(r => r.kind === 'list')).toHaveLength(1);
  expect(requests.filter(r => r.kind === 'access')).toHaveLength(2);
  expect(Math.abs(requests[0].at - requests[1].at)).toBeLessThan(600);
  expect(privateCalls).toBe(0);
});

test('workspace speed recovers after an access failure', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/hq/access', route => ++attempts === 1 ? route.fulfill({ status: 503 }) : route.fulfill({ json: { admitted: false } }));
  await page.route('**/api/rexillar/public/orgs/Rexillar/repos?**', route => route.fulfill({ json: [] }));
  await page.goto('/hq/git');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('No public repositories.')).toBeVisible();
  expect(attempts).toBe(2);
});
