import { test, expect } from '@playwright/test';
import { batch, course, loginAs, mockApi, testUsers } from './helpers/auth';

const pages = ['dashboard', 'people', 'admissions', 'academic', 'classes', 'finance', 'certificates', 'guardians', 'announcements', 'content', 'cms', 'analytics', 'audit'];

test('office pages open and still show their heading when the API fails', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mockApi(page, { '/courses': [course], '/batches': [batch] });
  await loginAs(page, testUsers.superAdminA);
  for (const name of pages) {
    await page.goto(`/admin/${name}`);
    await expect(page.getByRole('heading', { level: 1 }), name).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('a teacher cannot open the activity log', async ({ page }) => {
  await mockApi(page, {});
  await loginAs(page, testUsers.teacherA);
  await page.goto('/admin/audit');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You cannot open this page');
});
