import { test, expect } from '@playwright/test';

for (const path of ['/student/dashboard', '/teacher/dashboard', '/guardian/dashboard', '/admin/dashboard', '/profile', '/messages']) {
  test(`${path} asks a visitor to sign in`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/login\\?redirect=${encodeURIComponent(path)}`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in');
  });
}

test('the sign-in form has labelled fields and can show the password', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByLabel('Email')).toBeVisible();
  const password = page.getByLabel('Password', { exact: true });
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByLabel('Show password').check();
  await expect(password).toHaveAttribute('type', 'text');
});

test('the registration form asks for a name, email and password', async ({ page }) => {
  await page.goto('/register');
  for (const name of ['Full name', 'Email', 'Password']) await expect(page.getByLabel(name, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible();
});
