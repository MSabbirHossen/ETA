import { test, expect } from '@playwright/test';
import { batch, course, loginAs, mockApi, testUsers } from './helpers/auth';

const child = {
  linkId: 'link-a',
  relationship: 'FATHER',
  student: { _id: 'user-student-a', name: 'Tariq Al-Mansoor' },
  enrollments: [{ _id: 'enrolment-a', courseId: course, batchId: batch, status: 'active' }],
};

test('a guardian sees the courses of a linked student', async ({ page }) => {
  await mockApi(page, { '/guardians/my-students': [child] });
  await loginAs(page, testUsers.guardianA);
  await page.goto('/guardian/dashboard');
  await expect(page.getByText('Tariq Al-Mansoor').first()).toBeVisible();
});

test("a guardian sees the student's fees", async ({ page }) => {
  const requests = await mockApi(page, {
    '/guardians/my-students': [child],
    '/finance/invoices/student/user-student-a': [
      { _id: 'invoice-a', invoiceNumber: 'INV-1', status: 'unpaid', currency: 'BDT', totalMinor: 500000, balanceMinor: 500000, lineItems: [{ name: 'Tuition' }], dueDate: '2026-12-31T00:00:00.000Z', issuedAt: '2026-12-01T00:00:00.000Z' },
    ],
    '/finance/payments/student/user-student-a': [],
  });
  await loginAs(page, testUsers.guardianA);
  await page.goto('/guardian/finance');
  await expect(page.getByText(/5,000/).first()).toBeVisible();
  expect(requests.some((request) => request.path === '/finance/invoices')).toBe(false);
});

test('a guardian without a verified link sees no student', async ({ page }) => {
  await mockApi(page, { '/guardians/my-students': [] });
  await loginAs(page, testUsers.guardianA);
  await page.goto('/guardian/dashboard');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your children');
  await expect(page.getByText('Tariq Al-Mansoor')).toHaveCount(0);
});
