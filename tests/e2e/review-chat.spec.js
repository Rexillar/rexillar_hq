import { test, expect } from '@playwright/test';
import { SignJWT } from 'jose';

test.skip(!process.env.REVIEW_TEST_KEY || !!process.env.PLAYWRIGHT_BASE_URL, 'Requires isolated local test server and key');

for (const width of [390, 1600]) {
  test('review discussion at ' + width, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 900 });
    const token = await new SignJWT({ name: 'Reviewer' }).setProtectedHeader({ alg: 'HS256' })
      .setIssuer('ops').setAudience('ops-web').setSubject('review-test').setExpirationTime('10m')
      .sign(new TextEncoder().encode(process.env.REVIEW_TEST_KEY));
    await page.context().addCookies([{ name: 'ops_session', value: token, url: baseURL }]);
    const root = { _id: 'a'.repeat(24), authorName: 'Reviewer', body: 'Please check this change', createdAt: new Date().toISOString(), canEdit:true, canRemove:true,
      githubUrl: 'https://github.com/Rexillar/app/commit/deadbee', insight: { title: 'Improve layout', paths: ['app/page.js'], additions: 7, deletions: 2 } };
    const replies = [];
    await page.route('**/api/**', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!url.pathname.endsWith('/messages')) return route.fulfill({ json: { success: true, data: { user: { displayName: 'Reviewer' } } } });
      if (url.searchParams.has('mentions')) return route.fulfill({json:{success:true,mentors:1,logins:['alex']}});
      if (request.method() === 'PATCH') {
        const payload=request.postDataJSON();
        expect(payload.id).toBe(root._id);
        root.body=payload.body;
        root.editedAt=new Date().toISOString();
        return route.fulfill({json:{success:true}});
      }
      if (request.method() === 'DELETE') {
        const payload=request.postDataJSON();
        if (payload.scope === 'me') replies.splice(0);
        else Object.assign(root,{deletedAt:new Date().toISOString(),body:'Message deleted',githubUrl:'',editedAt:null,canEdit:false,canRemove:false});
        return route.fulfill({json:{success:true}});
      }
      if (request.method() === 'POST') {
        const payload = request.postDataJSON();
        expect(payload.parentId).toBe(root._id);
        replies.push({ ...root, _id: 'b'.repeat(24), body: payload.body, parentId:root._id, mentioned:true, mentionTags:['mentor','alex'], githubUrl: '' });
      }
      await route.fulfill({ json: { success: true, writable: true, canMention:true, data: url.searchParams.has('parentId') ? replies : [{ ...root, replies: replies.length }] } });
    });
    await page.goto('/hq/room/reviews');
    const guide = page.getByRole('region', { name: 'Review guide' });
    await expect(guide).toBeVisible();
    await page.getByRole('button', { name: 'Write a review request' }).click();
    await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeFocused();
    await page.reload();
    await page.getByRole('button', { name: 'Guide', exact: true }).click();
    await expect(guide).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss guide' }).click();
    await expect(page.getByText('Improve layout')).toBeVisible();
    await page.screenshot({ path: process.env.TEMP + '/rex-review' + width + '.png' });
    await page.getByRole('button', { name: 'Attach GitHub change' }).click();
    const tag = page.getByLabel('Rexillar commit, issue or pull request');
    await tag.fill('invalid');
    await page.getByLabel('Message', { exact: true }).fill('Review this');
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
    await tag.fill('app@deadbee');
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Remove attachment' }).click();
    await expect(page.getByRole('link', { name: 'Review chat', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Discuss', exact: true }).click();
    await page.getByPlaceholder('Reply in thread…').fill('Checked the change');
    await page.getByRole('button', { name: 'Close thread' }).click();
    await expect(page.getByLabel('Message', { exact: true })).toHaveValue('Review this');
    await page.getByRole('button', { name: 'Discuss', exact: true }).click();
    await expect(page.getByPlaceholder('Reply in thread…')).toHaveValue('Checked the change');
    const field = page.getByPlaceholder('Reply in thread…');
    await field.fill('Checked the change @men');
    await expect(page.getByRole('option',{name:/@mentor/})).toBeVisible();
    await field.press('Enter');
    await expect(field).toHaveValue('Checked the change @mentor ');
    await field.fill('Checked the change @mentor @al');
    await page.getByRole('option',{name:'@alex'}).click();
    await expect(field).toHaveValue('Checked the change @mentor @alex ');
    await page.getByRole('button', { name: 'Reply', exact: true }).click();
    await expect(page.getByText('Mentioned you',{exact:true})).toBeVisible();
    await expect(page.locator('mark',{hasText:'@mentor'})).toBeVisible();
    await expect(page.getByText('Checked the change')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Close thread' }).click();
    await expect(page.getByText('Checked the change')).toHaveCount(0);
    await expect(page.getByText('1 reply')).toBeVisible();
    const actions=page.getByRole('button',{name:'Message actions'});
    const dialog=page.getByRole('dialog',{name:'Message actions'});
    await actions.first().click();
    await dialog.getByRole('button',{name:'Edit',exact:true}).click();
    await dialog.getByRole('textbox').fill('Corrected review');
    await dialog.getByRole('button',{name:'Save changes'}).click();
    await expect(page.getByText('edited',{exact:true})).toBeVisible();
    await expect(page.locator('article p').filter({hasText:'Corrected review'})).toBeVisible();
    await actions.first().click();
    await dialog.getByRole('button',{name:'Delete for everyone'}).click();
    await dialog.getByRole('button',{name:'Cancel'}).click();
    await expect(page.locator('article p').filter({hasText:'Corrected review'})).toBeVisible();
    await actions.first().click();
    for (let i=0;i<2;i++) await dialog.getByRole('button',{name:'Delete for everyone'}).click();
    await expect(page.locator('article p').filter({hasText:'Message deleted'})).toBeVisible();
    await page.getByText('1 reply').click();
    await expect(page.getByText('Checked the change')).toBeVisible();
    await actions.last().click();
    for (let i=0;i<2;i++) await dialog.getByRole('button',{name:'Delete for me'}).click();
    await expect(page.getByText('Checked the change')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
