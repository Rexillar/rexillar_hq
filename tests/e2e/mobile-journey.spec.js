import { test, expect } from '@playwright/test';
import { SignJWT } from 'jose';
import os from 'node:os';
import path from 'node:path';

test.skip(!process.env.REVIEW_TEST_KEY || !!process.env.PLAYWRIGHT_BASE_URL, 'Local test fixtures only');

for (const width of [340, 390, 1440]) {
  test('home to review and personal capture ' + width, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const token = await new SignJWT({ name: 'Reviewer' }).setProtectedHeader({ alg: 'HS256' })
      .setIssuer('ops').setAudience('ops-web').setSubject('review-test').setExpirationTime('10m')
      .sign(new TextEncoder().encode(process.env.REVIEW_TEST_KEY));
    await page.context().addCookies([{ name: 'ops_session', value: token, url: baseURL }]);
    const rows = ['Improve repository search', 'Check the mobile review flow'].map((body, index) => ({
      body, authorName: ['Aditi', 'Neil'][index], _id: String(index + 1).repeat(24), createdAt: new Date().toISOString(), replies: index + 1,
    }));
    const shots = async name => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
      await page.screenshot({ path: path.join(os.tmpdir(), 'rex-' + name + width + '.png') });
    };
    await page.route('**/api/**', route => {
      const req = route.request();
      const url = new URL(req.url());
      let data = [];
      if (url.pathname.endsWith('/me')) data = { user: { displayName: 'Mohit Jadeja', githubLogin: 'reviewer' } };
      if (url.pathname.endsWith('/messages')) data = url.searchParams.has('parentId') ? [] : rows;
      if (url.pathname.endsWith('/my-work')) data = { reviews: [{ _id: 'a', title: 'Fix sign-in on Android', repository: 'rexillar_app', number: 42, url: 'https://github.com/Rexillar/rexillar_app/pull/42' }] };
      if (req.method() === 'POST') data = { _id: 'test', status: 'TODO', ...req.postDataJSON() };
      return route.fulfill({ json: { success: true, writable: true, data } });
    });
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Open HQ' }).click();
    await expect(page).toHaveURL(/\/hq\/home/);
    await expect(page.getByText(/, Mohit/)).toBeVisible();
    await expect(page.getByText(rows[0].body)).toBeVisible();
    await shots('home');
    await page.getByText(rows[0].body).click();
    await expect(page.getByPlaceholder('Reply in thread…')).toBeVisible();
    await page.goto('/hq/home');
    await page.getByText('Request a review', { exact: true }).click();
    await expect(page.getByLabel('Message', { exact: true })).toBeFocused();
    await shots('compose');
    if (width === 390) {
      const form = page.locator('.rx-discussion form');
      const rect = await form.boundingBox();
      expect(rect.y + rect.height).toBeGreaterThan(740);
      await page.setViewportSize({ width, height: 460 });
      await shots('short');
      const send = await page.getByRole('button', { name: 'Send', exact: true }).boundingBox();
      expect(send.y + send.height).toBeLessThan(460);
      await page.setViewportSize({ width, height: 844 });
    }
    const connections = [];
    page.on('request', req => { if (req.url().includes('/api/rexillar/connection')) connections.push(req.url()); });
    if (width < 768) await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await expect(page.getByText('Signed in as @reviewer')).toBeVisible();
    await expect(page.getByLabel('Switch workspace')).toHaveCount(0);
    await expect(page.getByLabel('GitHub organization')).toHaveCount(0);
    expect(connections).toEqual([]);
    await shots('account');
    await page.goto('/personal');
    await expect(page.getByText('Create your first task')).toBeVisible();
    await shots('personal');
    await page.getByRole('button', { name: 'New task' }).click();
    await page.getByLabel('Task', { exact: true }).fill('Review the navigation');
    await shots('editor');
    if (width === 390) {
      const grip = await page.locator('.rx-sheet .rx-grip').boundingBox();
      await page.mouse.move(grip.x + 55, grip.y + 10);
      await page.mouse.down();
      await page.mouse.move(grip.x + 55, grip.y + 110, { steps: 6 });
      await page.mouse.up();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await page.getByRole('button', { name: 'New task' }).click();
      await expect(page.getByLabel('Task', { exact: true })).toHaveValue('Review the navigation');
    }
    await page.getByRole('button', { name: 'Add task' }).click();
    await expect(page.getByRole('checkbox', { name: 'Review the navigation' })).toBeVisible();
    await page.getByRole('button', { name: 'Notes', exact: true }).click();
    await page.getByRole('button', { name: 'New note' }).click();
    await page.getByLabel('Note', { exact: true }).fill('Keep this private');
    await page.getByRole('button', { name: 'Save note' }).click();
    await expect(page.getByText('Keep this private')).toBeVisible();
  });
}
