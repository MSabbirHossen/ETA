import { test, expect } from '@playwright/test';
import { loginAs, mockApi, studentAnswers, testUsers } from './helpers/auth';

test('the chosen language and direction stay after a reload', async ({ page }) => {
  await mockApi(page, { ...studentAnswers, 'PATCH /users/me': {} });
  await loginAs(page, testUsers.studentA);
  await page.goto('/student/dashboard');
  const html = page.locator('html');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toContainText('Tariq Al-Mansoor');
  await expect(html).toHaveAttribute('dir', 'ltr');

  const choose = async (name: string) => {
    await page.getByRole('button', { name: /language|ভাষা|اللغة/i }).first().click();
    await page.getByRole('banner').getByText(name, { exact: true }).last().click();
  };
  await choose('বাংলা');
  await expect(html).toHaveAttribute('lang', 'bn');
  await choose('العربية');
  await expect(html).toHaveAttribute('lang', 'ar');
  await expect(html).toHaveAttribute('dir', 'rtl');
  await page.reload();
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(heading).toContainText('Tariq Al-Mansoor');
});

for (const locale of ['en', 'bn', 'ar']) {
  test(`public pages fit a 320 pixel screen (${locale})`, async ({ page, context }) => {
    await context.addCookies([{ name: 'eta_locale', value: locale, url: 'http://localhost:3000' }]);
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ['/', '/courses', '/calendar', '/certificate/verify', '/login', '/register']) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
    }
  });
}
