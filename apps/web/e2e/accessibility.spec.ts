import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { batch, course, loginAs, mockApi, studentAnswers, testUsers } from './helpers/auth';

async function check(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze();
  expect(violations.map((item) => `${item.id}: ${item.nodes.map((node) => node.target).join(' | ')}`)).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`${scheme} theme`, () => {
    test.beforeEach(({ page }) => page.addInitScript((theme) => localStorage.setItem('eta_theme', theme), scheme));

    for (const path of ['/', '/courses', '/calendar', '/login', '/register', '/certificate/verify']) {
      test(`${path} has no accessibility faults`, async ({ page }) => {
        await page.goto(path);
        await check(page);
      });
    }

    test('student home has no accessibility faults', async ({ page }) => {
      await mockApi(page, studentAnswers);
      await loginAs(page, testUsers.studentA);
      await page.goto('/student/dashboard');
      await check(page);
    });

    test('teacher home and quizzes have no accessibility faults', async ({ page }) => {
      await mockApi(page, { '/courses': [course], '/batches': [batch], '/classes': [], '/assessments': [] });
      await loginAs(page, testUsers.teacherA);
      for (const path of ['/teacher/dashboard', '/teacher/quizzes']) {
        await page.goto(path);
        await check(page);
      }
    });

    test('office home and finance have no accessibility faults', async ({ page }) => {
      await mockApi(page, {});
      await loginAs(page, testUsers.superAdminA);
      for (const path of ['/admin/dashboard', '/admin/finance']) {
        await page.goto(path);
        await check(page);
      }
    });
  });
}
