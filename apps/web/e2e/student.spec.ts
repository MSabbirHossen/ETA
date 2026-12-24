import { test, expect } from '@playwright/test';
import { loginAs, mockApi, studentAnswers, testUsers } from './helpers/auth';

test('a student sees their courses on the home page', async ({ page }) => {
  await mockApi(page, studentAnswers);
  await loginAs(page, testUsers.studentA);
  await page.goto('/student/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tariq Al-Mansoor');
  await expect(page.getByText('Web development with JavaScript').first()).toBeVisible();
});

test('a student cannot open office pages', async ({ page }) => {
  await mockApi(page, studentAnswers);
  await loginAs(page, testUsers.studentA);
  await page.goto('/admin/finance');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You cannot open this page');
});

test('Ask ETA explains when the assistant is switched off', async ({ page }) => {
  await mockApi(page, studentAnswers);
  await loginAs(page, testUsers.studentA);
  await page.goto('/student/ask-eta');
  await expect(page.getByRole('main').getByText('Not found')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ask ETA');
});

test('signing out closes private pages', async ({ page }) => {
  await mockApi(page, studentAnswers);
  await loginAs(page, testUsers.studentA);
  await page.goto('/student/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tariq Al-Mansoor');
  await page.evaluate(() => sessionStorage.setItem('__ETA_TEST_LOGGED_OUT__', 'true'));
  await page.getByRole('banner').getByRole('button', { name: /account/i }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).not.toHaveURL(/\/student/);
  await page.goto('/student/dashboard');
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await expect(page.getByText('Web development with JavaScript')).toHaveCount(0);
});
