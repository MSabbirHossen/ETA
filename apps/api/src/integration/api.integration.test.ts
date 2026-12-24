import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  BatchStatus,
  EnrollmentStatus,
  GradePublicationStatus,
  InvoiceStatus,
  LessonStatus,
  LessonVisibility,
  PaymentMethod,
  UserRole,
} from '@eta/types';
import { createUser, newId, startApi } from './harness.js';

vi.mock('../config/firebase.js', () => ({
  initializeFirebase: vi.fn(),
  admin: {
    auth: () => ({
      verifyIdToken: async (token: string) => ({
        uid: token,
        email: token.includes('@') ? token : `${token}@example.com`,
        email_verified: !token.startsWith('unverified'),
      }),
    }),
  },
}));

vi.stubEnv('MONGODB_URI', 'mongodb://127.0.0.1/unused');
vi.stubEnv('FIREBASE_PROJECT_ID', 'test');
vi.stubEnv('FIREBASE_CLIENT_EMAIL', 'test@example.com');
vi.stubEnv('FIREBASE_PRIVATE_KEY', 'test');
vi.stubEnv('FRONTEND_URL', 'https://eta.example.com,https://www.eta.example.com');
vi.stubEnv('FEATURE_AI_STUDY_ASSISTANT', 'false');
vi.stubEnv('SUPER_ADMIN_BOOTSTRAP_EMAIL', 'unverified-owner@example.com');

let api: Awaited<ReturnType<typeof startApi>>;
let course: any, otherCourse: any, batch: any;
let student: any, admin: any;
const day = 86_400_000;

async function createBatch(courseId: unknown, code: string, teacherIds: unknown[] = []) {
  const { Batch } = await import('../modules/academic/batch.model.js');
  return Batch.create({
    courseId,
    batchName: code,
    batchCode: code,
    startDate: new Date(Date.now() - 30 * day),
    endDate: new Date(Date.now() + 90 * day),
    enrollmentStart: new Date(Date.now() - 60 * day),
    enrollmentEnd: new Date(Date.now() + 30 * day),
    studentLimit: 30,
    teacherIds,
    status: Object.values(BatchStatus)[0],
  } as any);
}

beforeAll(async () => {
  api = await startApi();
  const { Course } = await import('../modules/academic/course.model.js');
  const { Enrollment } = await import('../modules/academic/enrollment.model.js');
  const { GuardianLink } = await import('../modules/users/guardian-link.model.js');

  student = await createUser('student', UserRole.STUDENT);
  await createUser('stranger', UserRole.STUDENT);
  admin = await createUser('admin', UserRole.ADMIN);
  const teacher = await createUser('teacher', UserRole.TEACHER);
  await createUser('other-teacher', UserRole.TEACHER);
  const guardian = await createUser('guardian', UserRole.GUARDIAN);
  const unverifiedGuardian = await createUser('pending-guardian', UserRole.GUARDIAN);

  course = await Course.create({
    programId: newId(), title: 'Algebra', slug: 'algebra', code: 'ALG', description: 'Algebra',
    teacherIds: [teacher._id],
  } as any);
  otherCourse = await Course.create({
    programId: newId(), title: 'Physics', slug: 'physics', code: 'PHY', description: 'Physics',
  } as any);
  batch = await createBatch(course._id, 'ALG-1', [teacher._id]);
  await Enrollment.create({
    studentId: student._id, courseId: course._id, batchId: batch._id, status: EnrollmentStatus.ACTIVE,
  } as any);
  await GuardianLink.create([
    { guardianId: guardian._id, studentId: student._id, relationship: 'FATHER', status: 'ACTIVE', verified: true, linkedBy: admin._id },
    { guardianId: unverifiedGuardian._id, studentId: student._id, relationship: 'MOTHER', status: 'ACTIVE', verified: false, linkedBy: admin._id },
  ] as any);
}, 60_000);

afterAll(async () => {
  await api?.stop();
});

describe('HTTP basics', () => {
  it('only allows configured browser origins', async () => {
    const allowed = await api.request('GET', '/health', undefined, undefined, { Origin: 'https://www.eta.example.com' });
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://www.eta.example.com');
    const denied = await api.request('GET', '/health', undefined, undefined, { Origin: 'https://evil.example' });
    expect(denied.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('answers bad input with 4xx, not 500', async () => {
    expect((await api.request('PATCH', '/users/profile', 'student', '{bad json')).status).toBe(400);
    expect((await api.request('GET', '/users/not-an-id', 'admin')).status).toBeLessThan(500);
    expect((await api.request('PATCH', '/users/profile', 'student', { name: 'x'.repeat(1_200_000) })).status).toBe(413);
  });

  it('answers 404 for unknown paths while AI is switched off', async () => {
    expect((await api.request('GET', '/nope', 'student')).status).toBe(404);
    expect((await api.request('POST', '/ai/chat', 'student', { message: 'hi' })).status).toBe(503);
  });

  it('ignores query operators', async () => {
    const response = await api.request('GET', '/users?search[$ne]=x&search=.*(', 'admin');
    expect(response.status).toBe(200);
    expect(response.json.data).toEqual([]);
  });
});

describe('sign-in', () => {
  it('does not make an unverified address super admin', async () => {
    const { User } = await import('../modules/users/user.model.js');
    const response = await api.request('POST', '/auth/sync', 'unverified-owner', {});
    expect(response.status).toBeLessThan(300);
    const user = await User.findOne({ firebaseUid: 'unverified-owner' });
    expect(user!.roles).not.toContain(UserRole.SUPER_ADMIN);
  });

  it('does not hand an existing account to an unverified sign-up', async () => {
    const { User } = await import('../modules/users/user.model.js');
    await createUser('unverified-victim-original', UserRole.ADMIN, { email: 'unverified-x@example.com' });
    const response = await api.request('POST', '/auth/sync', 'unverified-x', {});
    expect(response.status).toBe(403);
    expect(await User.findOne({ firebaseUid: 'unverified-x' })).toBeNull();
  });
});

describe('lessons', () => {
  let lessons: Record<string, any>;
  beforeAll(async () => {
    const { Lesson } = await import('../modules/learning/lesson.model.js');
    const make = (slug: string, courseId: unknown, status: LessonStatus, visibility: LessonVisibility) =>
      Lesson.create({ moduleId: newId(), courseId, title: slug, slug, status, visibility, sequenceOrder: 1 } as any);
    lessons = {
      enrolled: await make('enrolled', course._id, LessonStatus.PUBLISHED, LessonVisibility.ENROLLMENT_ONLY),
      draft: await make('draft', course._id, LessonStatus.DRAFT, LessonVisibility.ENROLLMENT_ONLY),
      other: await make('other', otherCourse._id, LessonStatus.PUBLISHED, LessonVisibility.ENROLLMENT_ONLY),
      public: await make('public', otherCourse._id, LessonStatus.PUBLISHED, LessonVisibility.PUBLIC),
    };
  });

  it.each([
    ['student', ['enrolled', 'public']],
    ['stranger', ['public']],
    ['guardian', ['enrolled', 'public']],
    ['pending-guardian', ['public']],
    ['teacher', ['draft', 'enrolled', 'public']],
    ['other-teacher', ['public']],
    ['admin', ['draft', 'enrolled', 'other', 'public']],
  ])('%s sees only permitted lessons', async (uid, expected) => {
    const response = await api.request('GET', '/lessons', uid);
    expect(response.status).toBe(200);
    expect(response.json.data.map((lesson: any) => lesson.slug).sort()).toEqual(expected);
    for (const [slug, lesson] of Object.entries(lessons)) {
      const single = await api.request('GET', `/lessons/${lesson._id}`, uid);
      expect(single.status === 200, `${uid} opening ${slug}`).toBe(expected.includes(slug));
    }
  });
});

describe('course catalogue', () => {
  it('hides drafts and private courses from people outside them', async () => {
    const { Course } = await import('../modules/academic/course.model.js');
    const base = { programId: newId(), description: 'x' };
    const open = await Course.create({ ...base, title: 'Open', slug: 'open', code: 'OPEN', status: 'active', visibility: 'public' } as any);
    const draft = await Course.create({ ...base, title: 'Draft', slug: 'draft', code: 'DRAFT', status: 'draft', visibility: 'public' } as any);
    const codes = async (path: string, token?: string) =>
      (await api.request('GET', path, token)).json.data.map((item: any) => item.code);

    expect(await codes('/courses')).toContain('OPEN');
    expect(await codes('/courses')).not.toContain('DRAFT');
    expect(await codes('/courses', 'admin')).toContain('DRAFT');
    expect(await codes('/courses?mine=true', 'teacher')).toEqual(['ALG']);
    expect((await api.request('GET', `/courses/${draft._id}`)).status).toBe(404);
    expect((await api.request('GET', `/courses/${open._id}`)).status).toBe(200);
  });

  it('lists modules only for courses the person belongs to', async () => {
    const { Subject } = await import('../modules/academic/subject.model.js');
    const { Module } = await import('../modules/academic/module.model.js');
    for (const [owner, name] of [[course, 'Equations'], [otherCourse, 'Motion']]) {
      const subject = await Subject.create({ title: name, code: name, courseId: owner._id, sequence: 1 } as any);
      await Module.create({ title: name, subjectId: subject._id, sequence: 1 } as any);
    }
    const titles = async (path: string, token: string) =>
      (await api.request('GET', path, token)).json.data.map((item: any) => item.title);
    expect(await titles('/modules', 'student')).toEqual(['Equations']);
    expect(await titles(`/modules?courseId=${otherCourse._id}`, 'student')).toEqual([]);
    expect((await titles('/modules', 'admin')).sort()).toEqual(['Equations', 'Motion']);
  });
});

describe('records that include linked details', () => {
  it('returns linked students and applications with their course and batch', async () => {
    const linked = await api.request('GET', '/guardians/my-students', 'guardian');
    expect(linked.status, JSON.stringify(linked.json)).toBe(200);
    expect(linked.json.data[0].enrollments[0]).toMatchObject({
      courseId: { title: 'Algebra' },
      batchId: { batchName: 'ALG-1' },
    });

    const { AdmissionApplication } = await import('../modules/admission/admission-application.model.js');
    await AdmissionApplication.create({
      applicantId: student._id, programId: newId(), courseId: course._id, batchId: batch._id,
      personalInfo: { fullName: 'A', email: 'a@example.com', phone: '1' }, status: 'SUBMITTED',
    } as any);
    const applications = await api.request('GET', '/admissions?limit=50', 'admin');
    expect(applications.status, JSON.stringify(applications.json)).toBe(200);
  });
});

describe('payments', () => {
  let invoiceId: string;
  const pay = (amountMinor: number, extra = {}) =>
    api.request('POST', '/payments', 'admin', {
      invoiceId, amountMinor, paymentMethod: PaymentMethod.CASH, ...extra,
    });

  beforeAll(async () => {
    const created = await api.request('POST', '/invoices', 'admin', {
      studentId: student._id.toString(),
      courseId: course._id.toString(),
      lineItems: [{ name: 'Tuition', itemType: 'TUITION', unitAmountMinor: 10_000, quantity: 1 }],
      dueDate: new Date(Date.now() + day).toISOString(),
    });
    expect(created.status, JSON.stringify(created.json)).toBe(201);
    invoiceId = created.json.data.id;
  });

  it('refuses an invoice with nothing on it', async () => {
    const response = await api.request('POST', '/invoices', 'admin', {
      studentId: student._id.toString(), dueDate: new Date().toISOString(),
    });
    expect(response.status).toBe(400);
  });

  it('never accepts more than the balance when payments arrive together', async () => {
    const { Invoice } = await import('../modules/finance/invoice.model.js');
    const { Payment } = await import('../modules/finance/payment.model.js');
    const results = await Promise.all(Array.from({ length: 5 }, () => pay(4_000)));
    expect(results.filter((result) => result.status === 201)).toHaveLength(2);
    const invoice = await Invoice.findById(invoiceId);
    expect(invoice!.paidAmountMinor).toBe(8_000);
    expect(invoice!.balanceMinor).toBe(2_000);
    expect(await Payment.countDocuments({ invoiceId })).toBe(2);
  });

  it('records a gateway transaction once', async () => {
    const { Payment } = await import('../modules/finance/payment.model.js');
    await pay(500, { externalTransactionId: 'gw-1' });
    await pay(500, { externalTransactionId: 'gw-1' });
    expect(await Payment.countDocuments({ externalTransactionId: 'gw-1' })).toBe(1);
  });

  it('shows records only to the student, their verified guardian and the office', async () => {
    const { Payment } = await import('../modules/finance/payment.model.js');
    const payment = await Payment.findOne({ invoiceId });
    const paths = [
      `/invoices/${invoiceId}`, `/payments/${payment!._id}`, `/payments/${payment!._id}/receipt`,
      `/payments/student/${student._id}`, `/invoices/student/${student._id}`,
    ];
    for (const path of paths) {
      for (const uid of ['student', 'guardian', 'admin']) {
        expect((await api.request('GET', path, uid)).status, `${uid} ${path}`).toBe(200);
      }
      for (const uid of ['pending-guardian', 'teacher']) {
        expect((await api.request('GET', path, uid)).status, `${uid} ${path}`).toBe(403);
      }
      // A student list request always answers with the student's own records
      const other = await api.request('GET', path, 'stranger');
      expect(JSON.stringify(other.json)).not.toContain(payment!.paymentNumber);
    }
    const all = await api.request('GET', '/payments', 'pending-guardian');
    expect(JSON.stringify(all.json)).not.toContain(payment!.paymentNumber);
  });

  it('refunds at most what was paid', async () => {
    const { Payment } = await import('../modules/finance/payment.model.js');
    const { Invoice } = await import('../modules/finance/invoice.model.js');
    const payment = await Payment.findOne({ invoiceId, amountMinor: 4_000 });
    const ask = (amountMinor: number) =>
      api.request('POST', '/refunds', 'admin', { paymentId: payment!._id.toString(), amountMinor, reason: 'Left the course' });
    const first = await ask(3_000);
    expect(first.status, JSON.stringify(first.json)).toBe(201);
    expect((await ask(3_000)).status).toBe(400);
    const approvals = await Promise.all(
      [1, 2, 3].map(() => api.request('POST', `/refunds/${first.json.data.id}/approve`, 'admin', { approved: true })),
    );
    expect(approvals.filter((result) => result.status === 200), JSON.stringify(approvals[0]!.json)).toHaveLength(1);
    expect((await Invoice.findById(invoiceId))!.refundedAmountMinor).toBe(3_000);
  });

  it('marks late invoices as overdue', async () => {
    const { Invoice } = await import('../modules/finance/invoice.model.js');
    const { runMaintenanceJobs } = await import('../modules/cron/jobs.js');
    await Invoice.updateOne({ _id: invoiceId }, { dueDate: new Date(Date.now() - day) });
    expect((await runMaintenanceJobs()).failed).toEqual([]);
    expect((await Invoice.findById(invoiceId))!.status).toBe(InvoiceStatus.OVERDUE);
  });
});

describe('quizzes', () => {
  it('gives two simultaneous starts the same attempt', async () => {
    const { QuestionModel } = await import('../modules/assessment/question.model.js');
    const { AssessmentModel } = await import('../modules/assessment/assessment.model.js');
    const { AssessmentAttemptModel } = await import('../modules/assessment/attempt.model.js');
    await AssessmentAttemptModel.init();
    const question = await QuestionModel.create({
      prompt: '1 + 1', type: 'MCQ', marks: 1, courseId: course._id, createdBy: admin._id, status: 'ACTIVE',
      options: [{ id: 'a', text: '2', isCorrect: true }, { id: 'b', text: '3', isCorrect: false }],
    } as any);
    const assessment = await AssessmentModel.create({
      title: 'Sums', slug: 'sums', courseId: course._id, batchId: batch._id, createdBy: admin._id,
      questions: [{ questionId: question._id, marks: 1, order: 1 }], totalMarks: 1, passMark: 40,
      durationMinutes: 10, attemptsAllowed: 1, resultReleasePolicy: 'IMMEDIATE',
      opensAt: new Date(Date.now() - day), dueAt: new Date(Date.now() + day), status: 'PUBLISHED',
    } as any);
    const starts = await Promise.all(
      Array.from({ length: 4 }, () => api.request('POST', `/assessments/${assessment._id}/attempts/start`, 'student', {})),
    );
    expect(starts.map((start) => start.status)).toEqual([201, 201, 201, 201]);
    expect(await AssessmentAttemptModel.countDocuments({ assessmentId: assessment._id })).toBe(1);
  });

  it('grades with the quiz marks and hides results until release', async () => {
    const { QuestionModel } = await import('../modules/assessment/question.model.js');
    const { AssessmentModel } = await import('../modules/assessment/assessment.model.js');
    const question = await QuestionModel.create({
      prompt: 'Pick both primes', type: 'MULTIPLE_SELECT', marks: 1, courseId: course._id, createdBy: admin._id, status: 'ACTIVE',
      options: [
        { id: 'a', text: '2', isCorrect: true }, { id: 'b', text: '3', isCorrect: true }, { id: 'c', text: '4', isCorrect: false },
      ],
    } as any);
    const assessment = await AssessmentModel.create({
      title: 'Primes', slug: 'primes', courseId: course._id, batchId: batch._id, createdBy: admin._id,
      questions: [{ questionId: question._id, marks: 5, order: 1 }], totalMarks: 5, passMark: 40,
      durationMinutes: 10, attemptsAllowed: 1, shuffleOptions: true, resultReleasePolicy: 'AFTER_CLOSE',
      opensAt: new Date(Date.now() - day), dueAt: new Date(Date.now() + day), status: 'PUBLISHED',
    } as any);

    expect((await api.request('POST', `/assessments/${assessment._id}/attempts/start`, 'stranger', {})).status).toBe(403);
    const started = await api.request('POST', `/assessments/${assessment._id}/attempts/start`, 'student', {});
    expect(started.status, JSON.stringify(started.json)).toBe(201);
    expect(JSON.stringify(started.json)).not.toContain('isCorrect');
    const attemptId = started.json.data.attemptId ?? started.json.data.attempt?.id ?? started.json.data.id;

    const saved = await api.request('POST', `/assessments/attempts/${attemptId}/answers`, 'student', {
      answers: [{ questionId: question._id.toString(), selectedOptionIds: ['b', 'a'] }],
    });
    expect(saved.status, JSON.stringify(saved.json)).toBe(200);
    const submitted = await api.request('POST', `/assessments/attempts/${attemptId}/submit`, 'student', {});
    expect(submitted.status).toBe(200);
    expect(submitted.json.data.resultsReleased).toBe(false);
    expect(submitted.json.data.obtainedMarks).toBeUndefined();

    await AssessmentModel.updateOne({ _id: assessment._id }, { dueAt: new Date(Date.now() - 1000) });
    const released = await api.request('GET', `/assessments/attempts/${attemptId}/me`, 'student');
    expect(released.json.data).toMatchObject({ obtainedMarks: 5, percentage: 100, isPassed: true });
  });
});

describe('gradebook', () => {
  it('requires approval, then freezes published grades', async () => {
    const { GradebookService } = await import('../modules/gradebook/gradebook.service.js');
    const { GradeResult } = await import('../modules/gradebook/grade-result.model.js');
    const args = [admin._id.toString(), [UserRole.ADMIN], course._id.toString(), batch._id.toString()] as const;
    await GradebookService.calculateBatchGrades(...args);
    await expect(GradebookService.publishResults(...args, {} as any)).rejects.toThrow('Approve the results first');
    await GradebookService.approveResults(...args, {} as any);
    await GradebookService.publishResults(...args, {} as any);
    await GradeResult.updateOne({ studentId: student._id }, { finalPercentage: 91 });
    const [again] = await GradebookService.calculateBatchGrades(...args);
    expect(again).toMatchObject({ finalPercentage: 91, publicationStatus: GradePublicationStatus.PUBLISHED });
  });
});

describe('certificates', () => {
  it('previews eligibility and verifies without exposing grades', async () => {
    const preview = await api.request('GET', `/certificates/eligibility?studentId=${student._id}&courseId=${course._id}`, 'admin');
    expect(preview.status, JSON.stringify(preview.json)).toBe(200);

    const { CertificateService } = await import('../modules/certificates/certificate.service.js');
    const issued = await CertificateService.issueCertificate(
      { studentId: student._id.toString(), courseId: course._id.toString(), batchId: batch._id.toString(), allowOverride: true, overrideReason: 'Integration test' } as any,
      admin,
    );
    const verified = await api.request('GET', `/certificates/verify/${issued.verificationCode}`);
    expect(verified.json.data).toMatchObject({ valid: true, studentName: 'student', courseTitle: 'Algebra' });
    expect(verified.json.data).not.toHaveProperty('gpa');
    expect((await api.request('GET', `/certificates/verify/${issued.id}`)).status).toBe(404);
    expect((await api.request('GET', `/certificates/${issued.id}/download`, 'stranger')).status).toBe(403);
    const file = await api.request('GET', `/certificates/${issued.id}/download`, 'student');
    expect(file.headers.get('content-type')).toContain('application/pdf');
  });
});

describe('message contacts', () => {
  it('offers only people each person may write to', async () => {
    const roles = async (token: string) => {
      const response = await api.request('GET', '/conversations/contacts', token);
      expect(response.status, JSON.stringify(response.json)).toBe(200);
      return [...new Set(response.json.data.map((contact: any) => contact.role))].sort();
    };
    expect(await roles('student')).toEqual(['admin', 'teacher']);
    expect(await roles('stranger')).toEqual(['admin']);
    expect(await roles('teacher')).toEqual(['admin', 'guardian', 'student', 'teacher']);

    const guardian = await api.request('GET', '/conversations/contacts', 'guardian');
    const teacher = guardian.json.data.find((contact: any) => contact.role === 'teacher');
    expect(teacher.studentId).toBe(student._id.toString());
    const sent = await api.request('POST', '/conversations', 'guardian', {
      recipientId: teacher._id, studentId: teacher.studentId, initialMessage: 'Hello',
    });
    expect(sent.status, JSON.stringify(sent.json)).toBe(201);
  });
});

describe('class records', () => {
  it('keeps attendance lists away from students', async () => {
    expect((await api.request('GET', '/attendance/sessions', 'student')).status).toBe(403);
    expect((await api.request('GET', '/attendance/sessions', 'teacher')).status).toBe(200);
  });
});

describe('own work', () => {
  it('keeps the teacher\'s private notes and other students\' work away from students', async () => {
    const { Assignment } = await import('../modules/assignment/assignment.model.js');
    const { AssignmentSubmission } = await import('../modules/assignment/submission.model.js');
    const teacher = await createUser('notes-teacher', UserRole.TEACHER);
    const classmate = await createUser('classmate', UserRole.STUDENT);
    const assignment = await Assignment.create({
      title: 'Essay', slug: 'essay', courseId: course._id, batchId: batch._id, createdBy: teacher._id, teacherId: teacher._id, instructions: 'Write one page',
      totalMarks: 10, passMarks: 4, dueDate: new Date(Date.now() + day), status: 'published',
    } as any);
    await AssignmentSubmission.create([student, classmate].map((person, index) => ({
      assignmentId: assignment._id, studentId: person._id, attemptNumber: 1, submissionType: 'text',
      textContent: `essay ${index}`, status: 'graded', score: 7, feedback: 'Good', privateNotes: 'Watch for copying',
    })) as any);

    for (const path of ['/assignments/submissions/me', `/assignments/${assignment._id}/my-submissions`]) {
      const mine = await api.request('GET', path, 'student');
      expect(mine.status, path).toBe(200);
      const body = JSON.stringify(mine.json);
      expect(body).toContain('essay 0');
      expect(body).not.toContain('essay 1');
      expect(body).not.toContain('Watch for copying');
    }
    expect((await api.request('GET', `/assignments/${assignment._id}/submissions`, 'student')).status).toBe(403);
  });

  it('lists only the student\'s own quiz attempts', async () => {
    const mine = await api.request('GET', '/assessments/attempts/me', 'student');
    expect(mine.status).toBe(200);
    expect(mine.json.data.length).toBeGreaterThan(0);
    const none = await api.request('GET', '/assessments/attempts/me', 'stranger');
    expect(none.json.data).toEqual([]);
  });
});
