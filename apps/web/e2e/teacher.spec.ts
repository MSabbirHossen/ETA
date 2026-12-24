import { test, expect } from '@playwright/test';
import { batch, course, loginAs, mockApi, testUsers } from './helpers/auth';

const assignment = {
  _id: 'assignment-a', title: 'Build a contact form', courseId: 'course-a', batchId: 'batch-a',
  totalMarks: 50, passMarks: 20, status: 'published', dueDate: '2026-11-20T23:59:59.000Z',
};
const submission = {
  _id: 'submission-a', assignmentId: 'assignment-a', studentId: 'user-student-a', studentName: 'Tariq Al-Mansoor',
  attemptNumber: 1, submissionType: 'text', textContent: 'My form checks every field.', status: 'submitted',
  submittedAt: '2026-11-18T14:30:00.000Z', attachments: [],
};
const teaching = { '/courses': [course], '/batches': [batch] };

test('a suggested grade is saved only when the teacher saves it', async ({ page }) => {
  const requests = await mockApi(page, {
    ...teaching,
    '/assignments': [assignment],
    '/assignments/assignment-a/submissions': [submission],
    'POST /ai/assignments/rubric-feedback': {
      suggestedScore: 90, feedback: 'Clear validation.', strengths: ['Labels on every field'], areasForImprovement: ['Shorter functions'], rubricCriteriaMatch: [],
    },
    'PATCH /submissions/submission-a/review': { ...submission, status: 'graded', score: 45 },
  });
  await loginAs(page, testUsers.teacherA);
  await page.goto('/teacher/assignments');
  await page.getByRole('button', { name: 'View submissions' }).click();
  await page.getByRole('button', { name: 'Grade', exact: true }).click();
  await page.getByRole('button', { name: 'Suggest feedback' }).click();
  await expect(page.getByText('Labels on every field')).toBeVisible();
  await page.getByRole('button', { name: 'Use this score' }).click();
  expect(requests.filter((request) => request.method === 'PATCH')).toEqual([]);

  await page.getByRole('button', { name: 'Save grade' }).click();
  await expect.poll(() => requests.find((request) => request.method === 'PATCH')?.body?.score).toBe(45);
});

test('a suggested question is saved only when the teacher saves it', async ({ page }) => {
  const requests = await mockApi(page, {
    ...teaching,
    '/questions': [],
    'POST /ai/questions/generate': [
      { prompt: 'Which keyword declares a constant?', type: 'MCQ', difficulty: 'EASY', marks: 2, options: [{ id: 'a', text: 'const', isCorrect: true }, { id: 'b', text: 'var', isCorrect: false }] },
    ],
    'POST /questions': { id: 'question-a' },
  });
  const saved = () => requests.filter((request) => request.method === 'POST' && request.path === '/questions');
  await loginAs(page, testUsers.teacherA);
  await page.goto('/teacher/question-bank');
  await page.getByRole('button', { name: 'Suggest questions' }).click();
  await page.getByRole('button', { name: 'Suggest', exact: true }).click();
  await page.getByRole('button', { name: 'Check and save' }).click();
  await expect(page.getByRole('textbox', { name: /^Question/ })).toHaveValue('Which keyword declares a constant?');
  expect(saved()).toEqual([]);

  await page.getByRole('button', { name: 'Save question' }).click();
  await expect.poll(() => saved().length).toBe(1);
  expect(saved()[0].body).toMatchObject({ courseId: 'course-a', marks: 2 });
});
