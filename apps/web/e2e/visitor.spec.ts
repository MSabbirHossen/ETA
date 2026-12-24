import { test, expect } from '@playwright/test';

test.describe('public pages', () => {
  for (const [path, heading] of [
    ['/courses', 'Courses'],
    ['/blog', 'Blog'],
    ['/resources', 'Resources'],
    ['/announcements', 'Announcements'],
    ['/calendar', 'Calendar'],
    ['/certificate/verify', 'Check a certificate'],
  ]) {
    test(`${path} opens without signing in`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveTitle(/ETA|Exploratory Training Academy/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    });
  }

  test('the home page leads to admission and courses', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main a[href="/admissions/apply"]').first()).toBeVisible();
    await expect(page.locator('main a[href="/courses"]').first()).toBeVisible();
  });

  test('robots.txt disallows search crawlers on private authenticated portals', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain('Disallow: /admin/');
    expect(body).toContain('Disallow: /student/');
    expect(body).toContain('Disallow: /teacher/');
    expect(body).toContain('Disallow: /guardian/');
    expect(body).toContain('Disallow: /api/');
  });

  test('sitemap.xml serves valid public sitemap index', async ({ request }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain('<urlset');
    expect(body).toContain('/courses');
  });
});
