import type { Page } from '@playwright/test';
import { UserRole } from '@eta/types';

export const testUsers = {
  studentA: {
    _id: 'user-student-a',
    firebaseUid: 'uid-student-a',
    name: 'Tariq Al-Mansoor',
    email: 'tariq.a@eta.academy',
    roles: [UserRole.STUDENT],
    activeRole: UserRole.STUDENT,
    status: 'active',
  },
  studentB: {
    _id: 'user-student-b',
    firebaseUid: 'uid-student-b',
    name: 'Laila Hassan',
    email: 'laila.b@eta.academy',
    roles: [UserRole.STUDENT],
    activeRole: UserRole.STUDENT,
    status: 'active',
  },
  teacherA: {
    _id: 'user-teacher-a',
    firebaseUid: 'uid-teacher-a',
    name: 'Dr. Farooq Khan',
    email: 'farooq.teacher@eta.academy',
    roles: [UserRole.TEACHER],
    activeRole: UserRole.TEACHER,
    status: 'active',
  },
  guardianA: {
    _id: 'user-guardian-a',
    firebaseUid: 'uid-guardian-a',
    name: 'Rashid Al-Mansoor',
    email: 'rashid.guardian@eta.academy',
    roles: [UserRole.GUARDIAN],
    activeRole: UserRole.GUARDIAN,
    status: 'active',
  },
  adminA: {
    _id: 'user-admin-a',
    firebaseUid: 'uid-admin-a',
    name: 'Operations Director',
    email: 'ops.admin@eta.academy',
    roles: [UserRole.ADMIN],
    activeRole: UserRole.ADMIN,
    status: 'active',
  },
  superAdminA: {
    _id: 'user-super-admin-a',
    firebaseUid: 'uid-super-admin-a',
    name: 'Executive Super Admin',
    email: 'executive@eta.academy',
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
    activeRole: UserRole.SUPER_ADMIN,
    status: 'active',
  },
};

export async function loginAs(page: Page, user: Record<string, unknown>, permissions: string[] = []) {
  await page.addInitScript(
    ({ sessionUser, sessionPerms }) => {
      try {
        if (sessionStorage.getItem('__ETA_TEST_LOGGED_OUT__') === 'true') {
          return;
        }
      } catch {
        // Ignore storage exceptions
      }
      (window as unknown as { __ETA_TEST_AUTH__: unknown }).__ETA_TEST_AUTH__ = {
        user: sessionUser,
        permissions: sessionPerms,
      };
    },
    { sessionUser: user, sessionPerms: permissions },
  );
}

/**
 * Answers API requests from a list of paths, so the screens can be tested without a server.
 * Anything not listed fails like a missing record. What the API itself allows is tested in apps/api.
 */
export async function mockApi(page: Page, answers: Record<string, unknown>) {
  const requests: Array<{ method: string; path: string; body: Record<string, unknown> | null }> = [];
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, '');
    requests.push({ method: request.method(), path, body: request.postDataJSON() });
    const key = `${request.method()} ${path}`;
    const data = key in answers ? answers[key] : request.method() === 'GET' ? answers[path] : undefined;
    const failed = data === undefined;
    return route.fulfill({
      status: failed ? 404 : 200,
      headers: cors,
      contentType: 'application/json',
      body: JSON.stringify(failed ? { success: false, code: 'NOT_FOUND', message: 'Not found' } : { success: true, data }),
    });
  });
  return requests;
}

const cors = {
  'access-control-allow-origin': 'http://localhost:3000',
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'authorization,content-type',
  'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE',
};

export const course = { _id: 'course-a', title: 'Web development with JavaScript', code: 'WEB-101', status: 'ACTIVE' };
export const batch = {
  _id: 'batch-a', courseId: 'course-a', batchName: 'Evening batch', batchCode: 'WEB-101-A',
  startDate: '2026-01-10T00:00:00.000Z', endDate: '2026-06-10T00:00:00.000Z',
};
export const enrolment = { _id: 'enrolment-a', courseId: 'course-a', batchId: 'batch-a', status: 'active' };

/** What the student home page asks for */
export const studentAnswers = {
  '/enrollments/my-enrollments': [enrolment],
  '/courses': [course],
  '/batches': [batch],
  '/classes': [],
};
