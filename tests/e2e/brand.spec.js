import { expect, test } from '@playwright/test';

for (const width of [320, 390, 768, 1440]) {
  test('one workspace entry at ' + width, async ({page}) => {
    await page.setViewportSize({width, height:900});
    await page.goto('/');
    await expect(page).toHaveTitle(/^REXILLAR HQ/);
    const nav = page.getByRole('navigation', {name:'Primary navigation'});
    await expect(nav.locator('a[href="/login"], a[href="/hq/home"]')).toHaveCount(1);
    await expect(nav.getByRole('link',{name:'REXILLAR HQ home'})).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({path:test.info().outputPath('landing.png')});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await nav.getByRole('link',{name:'Open HQ'}).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('link',{name:/Continue with GitHub/})).toHaveAttribute('href','/api/auth/github/start');
  });
}

test('open demo, switch projects and filter tasks', async ({page}) => {
  await page.goto('/');
  await page.getByRole('link',{name:'Explore demo'}).click();
  const project = page.locator('.demo-workspace aside button').nth(1);
  const name = await project.locator('span').innerText();
  await project.click();
  await expect(page.locator('.demo-workspace h3').first()).toHaveText(name);
  const filter = page.locator('.demo-task-toolbar button').nth(1);
  await filter.click();
  await expect(filter).toHaveClass(/active/);
});

test('signed-out thread link reaches the GitHub sign-in action intact',async({page})=>{
  const target='/hq/room/reviews?repo=rexillar_hq&thread=abc';
  await page.goto(target);
  expect(new URL(page.url()).searchParams.get('next')).toBe(target);
  await expect(page.getByRole('link',{name:/Continue with GitHub/})).toHaveAttribute('href','/api/auth/github/start?next='+encodeURIComponent(target));
});
