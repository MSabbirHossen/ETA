import { createHash, randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { EnrollmentStatus,
  IQuestion,
  ISafeQuestion,
  IAssessment,
  IAssessmentAttempt,
  ISafeAssessmentAttemptView,
  CreateQuestionDto,
  UpdateQuestionDto,
  CreateAssessmentDto,
  UpdateAssessmentDto,
  SaveAnswersDto,
  ReviewAttemptDto,
  UserRole,
} from '@eta/types';
import {
  NotFoundError,
  ForbiddenError,
  BadRequestError,
} from '../../common/errors.js';
import {
  QuestionModel,
  QuestionDocument,
  toIQuestion,
  toISafeQuestion,
} from './question.model.js';
import {
  AssessmentModel,
  AssessmentDocument,
  toIAssessment,
} from './assessment.model.js';
import { NotificationDispatcher } from '../communication/notification-dispatcher.js';
import {
  AssessmentAttemptModel,
  AssessmentAttemptDocument,
  toIAssessmentAttempt,
} from './attempt.model.js';
import { Course } from '../academic/course.model.js';
import { Batch } from '../academic/batch.model.js';
import { Enrollment } from '../academic/enrollment.model.js';
import { resolveAcademicAccess, scopedIdFilter } from '../../common/academic-access.js';
import { withStudentNames } from '../../common/people.js';
import { containsText } from '../../common/text.js';

function toIdString(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof (val as any).toHexString === 'function') return (val as any).toHexString();
  if (typeof (val as any).toString === 'function') {
    const s = (val as any).toString();
    if (s !== '[object Object]') return s;
  }
  if ((val as any)._id) return toIdString((val as any)._id);
  return String(val);
}

/** Statuses in which learners can see an assessment. */
const RELEASED_STATUSES = ['PUBLISHED', 'LIVE', 'CLOSED'];

/** Orders items by a hash of the seed: unpredictable, but the same every time for one seed. */
function stableShuffle<T>(items: T[], seed: string, key: (item: T) => string): T[] {
  const rank = (item: T) => createHash('sha256').update(`${seed}:${key(item)}`).digest('hex');
  return items
    .map((item) => ({ item, rank: rank(item) }))
    .sort((a, b) => a.rank.localeCompare(b.rank))
    .map(({ item }) => item);
}

function toPercentage(obtained: number, total: number): number {
  return total > 0 ? Math.round((obtained / total) * 100) : 0;
}

/** Whether an answer is right, or `null` when a teacher has to judge it. */
function checkObjectiveAnswer(question: QuestionDocument, answer: IAttemptAnswerLike): boolean | null {
  const correctIds = (question.options ?? []).filter((o) => o.isCorrect).map((o) => o.id);
  switch (question.type) {
    case 'MCQ':
      return Boolean(answer.selectedOptionId) && correctIds.includes(answer.selectedOptionId!);
    case 'MULTIPLE_SELECT': {
      const selected = new Set(answer.selectedOptionIds ?? []);
      return (
        correctIds.length > 0 &&
        selected.size === correctIds.length &&
        correctIds.every((id) => selected.has(id))
      );
    }
    case 'TRUE_FALSE':
      return (
        typeof answer.booleanAnswer === 'boolean' &&
        String(answer.booleanAnswer) === String(question.correctAnswer)
      );
    default:
      return null;
  }
}

interface IAttemptAnswerLike {
  selectedOptionId?: string;
  selectedOptionIds?: string[];
  booleanAnswer?: boolean;
}

/** Applies the assessment's result release policy. */
function areResultsReleased(
  attempt: AssessmentAttemptDocument,
  assessment: AssessmentDocument | null
): boolean {
  if (attempt.gradingStatus === 'PENDING') return false;
  switch (assessment?.resultReleasePolicy) {
    case 'AFTER_CLOSE':
      return Date.now() > new Date(assessment.closesAt ?? assessment.dueAt).getTime();
    case 'MANUAL':
      return Boolean(attempt.reviewedAt);
    default:
      return true;
  }
}

/** The student's own view of an attempt, with marks removed until they are released. */
function toStudentAttempt(
  attempt: AssessmentAttemptDocument,
  assessment: AssessmentDocument | null
): IAssessmentAttempt {
  const dto = toIAssessmentAttempt(attempt);
  if (areResultsReleased(attempt, assessment)) return { ...dto, resultsReleased: true };
  return {
    ...dto,
    resultsReleased: false,
    obtainedMarks: undefined,
    percentage: undefined,
    isPassed: undefined,
    feedback: undefined,
    answers: dto.answers.map(
      ({ questionId, selectedOptionId, selectedOptionIds, booleanAnswer, textAnswer }) => ({
        questionId,
        selectedOptionId,
        selectedOptionIds,
        booleanAnswer,
        textAnswer,
      })
    ),
  };
}

export class AssessmentService {
  /**
   * Scope guard: Verifies that the actor has permission to manage the academic area.
   */
  private async verifyTeacherScope(
    actorId: string,
    actorRoles: UserRole[],
    courseId: string,
    batchId?: string
  ): Promise<void> {
    const isSuperAdmin = actorRoles.includes(UserRole.SUPER_ADMIN);
    const isAdmin = actorRoles.includes(UserRole.ADMIN);
    if (isSuperAdmin || isAdmin) return;

    if (!actorRoles.includes(UserRole.TEACHER)) {
      throw new ForbiddenError('Forbidden: Insufficient privileges');
    }

    const course = await Course.findById(courseId);
    if (!course) {
      throw new NotFoundError('Course not found');
    }

    const isCourseTeacher = course.teacherIds?.some(
      (id: Types.ObjectId | string) => id?.toString() === actorId
    );

    let isBatchTeacher = false;
    if (batchId) {
      const batch = await Batch.findById(batchId);
      if (batch) {
        isBatchTeacher = batch.teacherIds?.some(
          (id: Types.ObjectId | string) => id?.toString() === actorId
        );
      }
    }

    if (!isCourseTeacher && !isBatchTeacher) {
      throw new ForbiddenError('Forbidden: You are not assigned to teach this course or batch');
    }
  }

  // ==========================================
  // QUESTION BANK
  // ==========================================

  async createQuestion(
    actorId: string,
    actorRoles: UserRole[],
    dto: CreateQuestionDto
  ): Promise<IQuestion> {
    await this.verifyTeacherScope(actorId, actorRoles, dto.courseId);

    const question = await QuestionModel.create({
      ...dto,
      courseId: new Types.ObjectId(dto.courseId),
      subjectId: dto.subjectId ? new Types.ObjectId(dto.subjectId) : undefined,
      moduleId: dto.moduleId ? new Types.ObjectId(dto.moduleId) : undefined,
      lessonId: dto.lessonId ? new Types.ObjectId(dto.lessonId) : undefined,
      createdBy: new Types.ObjectId(actorId),
    });

    return toIQuestion(question);
  }

  async updateQuestion(
    actorId: string,
    actorRoles: UserRole[],
    questionId: string,
    dto: UpdateQuestionDto
  ): Promise<IQuestion> {
    const question = await QuestionModel.findById(questionId);
    if (!question) {
      throw new NotFoundError('Question not found');
    }

    await this.verifyTeacherScope(actorId, actorRoles, question.courseId.toString());

    Object.assign(question, {
      ...dto,
      subjectId: dto.subjectId ? new Types.ObjectId(dto.subjectId) : question.subjectId,
      moduleId: dto.moduleId ? new Types.ObjectId(dto.moduleId) : question.moduleId,
      lessonId: dto.lessonId ? new Types.ObjectId(dto.lessonId) : question.lessonId,
    });

    await question.save();
    return toIQuestion(question);
  }

  async getQuestionById(
    actorId: string,
    actorRoles: UserRole[],
    questionId: string
  ): Promise<IQuestion> {
    const question = await QuestionModel.findById(questionId);
    if (!question) {
      throw new NotFoundError('Question not found');
    }

    await this.verifyTeacherScope(actorId, actorRoles, question.courseId.toString());
    return toIQuestion(question);
  }

  async listQuestions(
    actorId: string,
    actorRoles: UserRole[],
    filter: {
      courseId?: string;
      subjectId?: string;
      type?: string;
      status?: string;
      search?: string;
    }
  ): Promise<IQuestion[]> {
    const query: Record<string, unknown> = {};

    if (filter.courseId) query.courseId = new Types.ObjectId(filter.courseId);
    if (filter.subjectId) query.subjectId = new Types.ObjectId(filter.subjectId);
    if (filter.type) query.type = filter.type;
    if (filter.status) query.status = filter.status;
    else query.status = { $ne: 'ARCHIVED' };

    if (filter.search) {
      query.prompt = containsText(filter.search);
    }

    if (!actorRoles.includes(UserRole.ADMIN) && !actorRoles.includes(UserRole.SUPER_ADMIN)) {
      const assignedCourses = await Course.find({ teacherIds: new Types.ObjectId(actorId) });
      const assignedIds = assignedCourses.map((c: any) => String(c._id));
      // Questions carry the answers, so asking for another course's bank returns nothing
      query.courseId = scopedIdFilter(filter.courseId, assignedIds);
    }

    const questions = await QuestionModel.find(query).sort({ createdAt: -1 });
    return questions.map(toIQuestion);
  }

  // ==========================================
  // ASSESSMENT CONFIGURATION & MANAGEMENT
  // ==========================================

  async createAssessment(
    actorId: string,
    actorRoles: UserRole[],
    dto: CreateAssessmentDto
  ): Promise<IAssessment> {
    await this.verifyTeacherScope(actorId, actorRoles, dto.courseId, dto.batchId);

    const batch = await Batch.findById(dto.batchId);
    if (!batch || batch.courseId.toString() !== dto.courseId) {
      throw new BadRequestError('Batch does not belong to the supplied course');
    }

    const questionIds = dto.questions.map((q) => new Types.ObjectId(q.questionId));
    const existingQuestions = await QuestionModel.find({ _id: { $in: questionIds } });
    if (existingQuestions.length !== questionIds.length) {
      throw new BadRequestError('One or more referenced questions do not exist');
    }

    const questionMap = new Map(existingQuestions.map((q) => [q._id.toString(), q]));
    let computedTotalMarks = 0;
    const configuredQuestions = dto.questions.map((q, idx) => {
      const qDoc = questionMap.get(q.questionId);
      const marks = q.marks !== undefined ? q.marks : (qDoc?.marks ?? 1);
      computedTotalMarks += marks;
      return {
        questionId: new Types.ObjectId(q.questionId),
        marks,
        order: q.order !== undefined ? q.order : idx + 1,
      };
    });

    const slug =
      dto.slug ||
      dto.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') + `-${Date.now().toString(36)}`;

    const assessment = await AssessmentModel.create({
      ...dto,
      slug,
      courseId: new Types.ObjectId(dto.courseId),
      batchId: new Types.ObjectId(dto.batchId),
      subjectId: dto.subjectId ? new Types.ObjectId(dto.subjectId) : undefined,
      moduleId: dto.moduleId ? new Types.ObjectId(dto.moduleId) : undefined,
      lessonId: dto.lessonId ? new Types.ObjectId(dto.lessonId) : undefined,
      createdBy: new Types.ObjectId(actorId),
      questions: configuredQuestions,
      totalMarks: computedTotalMarks,
      opensAt: new Date(dto.opensAt),
      dueAt: new Date(dto.dueAt),
      closesAt: dto.closesAt ? new Date(dto.closesAt) : undefined,
      status: dto.status || 'DRAFT',
    });

    return toIAssessment(assessment);
  }

  async updateAssessment(
    actorId: string,
    actorRoles: UserRole[],
    assessmentId: string,
    dto: UpdateAssessmentDto
  ): Promise<IAssessment> {
    const assessment = await AssessmentModel.findById(assessmentId);
    if (!assessment) {
      throw new NotFoundError('Assessment not found');
    }

    await this.verifyTeacherScope(
      actorId,
      actorRoles,
      assessment.courseId.toString(),
      assessment.batchId.toString()
    );

    if (dto.questions) {
      if (await AssessmentAttemptModel.exists({ assessmentId: assessment._id })) {
        throw new BadRequestError('Questions cannot change after students have started this assessment');
      }
      const questionIds = dto.questions.map((q) => new Types.ObjectId(q.questionId));
      const existingQuestions = await QuestionModel.find({ _id: { $in: questionIds } });
      const questionMap = new Map(existingQuestions.map((q) => [q._id.toString(), q]));
      let computedTotalMarks = 0;
      assessment.questions = dto.questions.map((q, idx) => {
        const qDoc = questionMap.get(q.questionId);
        const marks = q.marks !== undefined ? q.marks : (qDoc?.marks ?? 1);
        computedTotalMarks += marks;
        return {
          questionId: new Types.ObjectId(q.questionId),
          marks,
          order: q.order !== undefined ? q.order : idx + 1,
        };
      });
      assessment.totalMarks = computedTotalMarks;
    }

    if (dto.title) assessment.title = dto.title;
    if (dto.description !== undefined) assessment.description = dto.description;
    if (dto.instructions !== undefined) assessment.instructions = dto.instructions;
    if (dto.durationMinutes) assessment.durationMinutes = dto.durationMinutes;
    if (dto.passMark !== undefined) assessment.passMark = dto.passMark;
    if (dto.attemptsAllowed) assessment.attemptsAllowed = dto.attemptsAllowed;
    if (dto.shuffleQuestions !== undefined) assessment.shuffleQuestions = dto.shuffleQuestions;
    if (dto.shuffleOptions !== undefined) assessment.shuffleOptions = dto.shuffleOptions;
    if (dto.negativeMarking !== undefined) assessment.negativeMarking = dto.negativeMarking;
    if (dto.negativeMarksPerQuestion !== undefined)
      assessment.negativeMarksPerQuestion = dto.negativeMarksPerQuestion;
    if (dto.resultReleasePolicy) assessment.resultReleasePolicy = dto.resultReleasePolicy;
    if (dto.assessmentType) assessment.assessmentType = dto.assessmentType;
    if (dto.opensAt) assessment.opensAt = new Date(dto.opensAt);
    if (dto.dueAt) assessment.dueAt = new Date(dto.dueAt);
    if (dto.closesAt !== undefined)
      assessment.closesAt = dto.closesAt ? new Date(dto.closesAt) : undefined;
    if (dto.status) assessment.status = dto.status;

    await assessment.save();
    return toIAssessment(assessment);
  }

  async publishAssessment(
    actorId: string,
    actorRoles: UserRole[],
    assessmentId: string
  ): Promise<IAssessment> {
    const assessment = await AssessmentModel.findById(assessmentId);
    if (!assessment) {
      throw new NotFoundError('Assessment not found');
    }

    await this.verifyTeacherScope(
      actorId,
      actorRoles,
      assessment.courseId.toString(),
      assessment.batchId.toString()
    );

    if (assessment.questions.length === 0) {
      throw new BadRequestError('Cannot publish assessment with no questions');
    }

    assessment.status = 'PUBLISHED';
    await assessment.save();
    const result = toIAssessment(assessment);

    // Side-effect: dispatch notification to enrolled students
    NotificationDispatcher.dispatchAssessmentPublished(result, assessment.batchId.toString()).catch((err) => {
      console.error('[AssessmentService] Notification dispatch failed:', err?.message || err);
    });

    return result;
  }

  async listAssessments(
    actorId: string,
    activeRole: UserRole,
    query: { courseId?: string; batchId?: string; status?: string }
  ): Promise<IAssessment[]> {
    const filter: Record<string, unknown> = {};
    if (query.courseId) filter.courseId = new Types.ObjectId(query.courseId);

    const access = await resolveAcademicAccess(actorId, activeRole);
    if (!access.unrestricted) filter.batchId = scopedIdFilter(query.batchId, access.batchIds);
    else if (query.batchId) filter.batchId = new Types.ObjectId(query.batchId);

    if (access.unrestricted || activeRole === UserRole.TEACHER) {
      if (query.status) filter.status = query.status;
    } else {
      filter.status = { $in: RELEASED_STATUSES };
    }

    const assessments = await AssessmentModel.find(filter).sort({ dueAt: 1 });
    return assessments.map(toIAssessment);
  }

  async getAssessmentById(
    actorId: string,
    activeRole: UserRole,
    assessmentId: string
  ): Promise<IAssessment> {
    const assessment = await AssessmentModel.findById(assessmentId);
    if (!assessment) {
      throw new NotFoundError('Assessment not found');
    }

    const access = await resolveAcademicAccess(actorId, activeRole);
    if (!access.unrestricted) {
      if (!access.batchIds.includes(assessment.batchId.toString())) {
        throw new ForbiddenError('You are not enrolled in the batch for this assessment');
      }
      if (activeRole !== UserRole.TEACHER && !RELEASED_STATUSES.includes(assessment.status)) {
        throw new ForbiddenError('Assessment is not available');
      }
    }

    return toIAssessment(assessment);
  }

  // ==========================================
  // ATTEMPT WORKFLOW & SECURE TAKING
  // ==========================================

  async startAttempt(
    studentId: string,
    assessmentId: string
  ): Promise<ISafeAssessmentAttemptView> {
    const assessment = await AssessmentModel.findById(assessmentId);
    if (!assessment) {
      throw new NotFoundError('Assessment not found');
    }

    const enrollment = await Enrollment.findOne({
      studentId: new Types.ObjectId(studentId),
      batchId: assessment.batchId,
      status: EnrollmentStatus.ACTIVE,
    });
    if (!enrollment) {
      throw new ForbiddenError('Forbidden: You are not enrolled in this assessment cohort');
    }

    if (assessment.status !== 'PUBLISHED' && assessment.status !== 'LIVE') {
      throw new BadRequestError('Assessment is not open for attempts');
    }

    const now = new Date();
    if (now < assessment.opensAt) {
      throw new BadRequestError('Assessment has not opened yet');
    }
    const closesAt = assessment.closesAt ?? assessment.dueAt;
    if (closesAt && now > closesAt) {
      throw new BadRequestError('Assessment has closed');
    }

    const existingAttempts = await AssessmentAttemptModel.find({
      assessmentId: new Types.ObjectId(assessmentId),
      studentId: new Types.ObjectId(studentId),
    }).sort({ attemptNumber: 1 });

    const activeAttempt = existingAttempts.find((att) => att.status === 'IN_PROGRESS');
    if (activeAttempt) {
      if (now > activeAttempt.expiresAt) {
        await this.autoSubmitAttempt(activeAttempt);
      } else {
        return this.buildSafeAttemptView(activeAttempt, assessment);
      }
    }

    const terminalAttempts = existingAttempts.filter((att) => att.status !== 'IN_PROGRESS');
    if (terminalAttempts.length >= assessment.attemptsAllowed) {
      throw new BadRequestError('Maximum attempts reached for this assessment');
    }

    const attemptNumber = terminalAttempts.length + 1;

    const durationMs = assessment.durationMinutes * 60 * 1000;
    const hardCloseTime = closesAt ? closesAt.getTime() : Infinity;
    const expiresAt = new Date(Math.min(now.getTime() + durationMs, hardCloseTime));

    let questionIds = assessment.questions.map((q) => q.questionId.toString());
    if (assessment.shuffleQuestions) {
      questionIds = stableShuffle(questionIds, randomUUID(), (id) => id);
    }

    let newAttempt;
    try {
      newAttempt = await AssessmentAttemptModel.create({
        assessmentId: assessment._id,
        studentId: new Types.ObjectId(studentId),
        batchId: assessment.batchId,
        attemptNumber,
        startedAt: now,
        expiresAt,
        status: 'IN_PROGRESS',
        gradingStatus: 'PENDING',
        answers: [],
        questionOrder: questionIds,
        totalMarks: assessment.totalMarks,
      });
    } catch (err) {
      // Two starts at the same moment (a double click, two tabs) share one attempt.
      if ((err as { code?: number }).code !== 11000) throw err;
      const started = await AssessmentAttemptModel.findOne({
        assessmentId: assessment._id,
        studentId: new Types.ObjectId(studentId),
        attemptNumber,
        status: 'IN_PROGRESS',
      });
      if (!started) throw err;
      newAttempt = started;
    }

    return this.buildSafeAttemptView(newAttempt, assessment);
  }

  async saveAnswers(
    studentId: string,
    attemptId: string,
    dto: SaveAnswersDto
  ): Promise<{ savedCount: number; expiresAt: Date }> {
    const attempt = await AssessmentAttemptModel.findById(attemptId);
    if (!attempt) {
      throw new NotFoundError('Attempt not found');
    }

    if (attempt.studentId.toString() !== studentId) {
      throw new ForbiddenError('Forbidden: Cannot modify another student\'s attempt');
    }

    if (attempt.status !== 'IN_PROGRESS') {
      throw new BadRequestError('Cannot save answers on an inactive or submitted attempt');
    }

    const now = new Date();
    if (now > attempt.expiresAt) {
      await this.autoSubmitAttempt(attempt);
      throw new BadRequestError('Time has expired. Attempt was automatically submitted.');
    }

    const existingAnswerMap = new Map(
      attempt.answers.map((ans) => [ans.questionId.toString(), ans])
    );

    for (const item of dto.answers) {
      if (!attempt.questionOrder.includes(item.questionId)) {
        continue;
      }

      existingAnswerMap.set(item.questionId, {
        questionId: new Types.ObjectId(item.questionId),
        selectedOptionId: item.selectedOptionId,
        selectedOptionIds: item.selectedOptionIds,
        booleanAnswer: item.booleanAnswer,
        textAnswer: item.textAnswer,
      });
    }

    const answers = Array.from(existingAnswerMap.values());
    // Only while still in progress: a late autosave must not overwrite a graded attempt
    const saved = await AssessmentAttemptModel.updateOne(
      { _id: attempt._id, status: 'IN_PROGRESS' },
      { $set: { answers } }
    );
    if (saved.matchedCount === 0) {
      throw new BadRequestError('Cannot save answers on an inactive or submitted attempt');
    }

    return {
      savedCount: answers.length,
      expiresAt: attempt.expiresAt,
    };
  }

  async submitAttempt(studentId: string, attemptId: string): Promise<IAssessmentAttempt> {
    const attempt = await AssessmentAttemptModel.findById(attemptId);
    if (!attempt) {
      throw new NotFoundError('Attempt not found');
    }

    if (attempt.studentId.toString() !== studentId) {
      throw new ForbiddenError('Forbidden: Cannot submit another student\'s attempt');
    }

    if (attempt.status !== 'IN_PROGRESS') {
      throw new BadRequestError('Attempt has already been submitted or closed');
    }

    const now = new Date();
    const isTimeout = now > attempt.expiresAt;
    attempt.submittedAt = now;
    attempt.status = isTimeout ? 'AUTO_SUBMITTED' : 'SUBMITTED';

    const assessment = await this.gradeAttempt(attempt);
    return toStudentAttempt(attempt, assessment);
  }

  private async autoSubmitAttempt(attempt: AssessmentAttemptDocument): Promise<void> {
    attempt.submittedAt = new Date();
    attempt.status = 'AUTO_SUBMITTED';
    await this.gradeAttempt(attempt);
  }

  private async gradeAttempt(
    attempt: AssessmentAttemptDocument
  ): Promise<AssessmentDocument | null> {
    const assessment = await AssessmentModel.findById(attempt.assessmentId);
    if (!assessment) return null;

    const questionIds = attempt.questionOrder.map((id) => new Types.ObjectId(id));
    const questions = await QuestionModel.find({ _id: { $in: questionIds } });
    const questionMap = new Map(questions.map((q) => [toIdString(q._id || q), q]));
    // A question can be worth a different amount in each assessment
    const configuredMarks = new Map(
      assessment.questions.map((q) => [toIdString(q.questionId), q.marks])
    );

    let obtainedMarks = 0;
    let hasSubjective = questions.some((q) => q.type === 'SHORT_ANSWER' || q.type === 'ESSAY');

    for (const ans of attempt.answers) {
      const ansKey = toIdString(ans.questionId);
      const q = questionMap.get(ansKey);
      if (!q) continue;

      const isCorrect = checkObjectiveAnswer(q, ans);
      if (isCorrect === null) {
        hasSubjective = true;
        ans.isAutoGraded = false;
        continue;
      }
      ans.isAutoGraded = true;
      ans.isCorrect = isCorrect;
      ans.obtainedMarks = isCorrect ? (configuredMarks.get(ansKey) ?? q.marks) : 0;
      obtainedMarks += ans.obtainedMarks;
    }

    attempt.timeUsedSeconds = Math.max(
      1,
      Math.round(((attempt.submittedAt || new Date()).getTime() - attempt.startedAt.getTime()) / 1000)
    );

    const isAutoSubmitted = attempt.status === 'AUTO_SUBMITTED';

    if (hasSubjective) {
      attempt.gradingStatus = 'PENDING';
      attempt.status = 'UNDER_REVIEW';
      attempt.obtainedMarks = obtainedMarks;
    } else {
      attempt.gradingStatus = 'AUTO_GRADED';
      attempt.status = isAutoSubmitted ? 'AUTO_SUBMITTED' : 'GRADED';
      attempt.obtainedMarks = obtainedMarks;
      attempt.percentage = toPercentage(obtainedMarks, attempt.totalMarks);
      attempt.isPassed = attempt.percentage >= assessment.passMark;
    }

    await attempt.save();
    return assessment;
  }

  /** Closes attempts whose time ran out while the student was away. Returns how many. */
  async finalizeExpiredAttempts(filter: Record<string, unknown> = {}): Promise<number> {
    const expired = await AssessmentAttemptModel.find({
      ...filter,
      status: 'IN_PROGRESS',
      expiresAt: { $lt: new Date() },
    }).limit(500);
    for (const attempt of expired) await this.autoSubmitAttempt(attempt);
    return expired.length;
  }

  /** Publishes assessments whose scheduled opening time has arrived. */
  async publishScheduledAssessments(): Promise<number> {
    const due = await AssessmentModel.find({ status: 'SCHEDULED', opensAt: { $lte: new Date() } });
    for (const assessment of due) {
      assessment.status = 'PUBLISHED';
      await assessment.save();
      await NotificationDispatcher.dispatchAssessmentPublished(
        toIAssessment(assessment),
        assessment.batchId.toString()
      );
    }
    return due.length;
  }

  async reviewAttempt(
    actorId: string,
    actorRoles: UserRole[],
    attemptId: string,
    dto: ReviewAttemptDto
  ): Promise<IAssessmentAttempt> {
    const attempt = await AssessmentAttemptModel.findById(attemptId);
    if (!attempt) {
      throw new NotFoundError('Attempt not found');
    }

    const assessment = await AssessmentModel.findById(attempt.assessmentId);
    if (!assessment) {
      throw new NotFoundError('Assessment not found');
    }

    await this.verifyTeacherScope(
      actorId,
      actorRoles,
      assessment.courseId.toString(),
      assessment.batchId.toString()
    );

    if (attempt.status === 'IN_PROGRESS') {
      throw new BadRequestError('This attempt is still in progress');
    }

    const reviewMap = new Map(dto.reviews.map((r) => [r.questionId, r]));
    const maxMarks = new Map(assessment.questions.map((q) => [toIdString(q.questionId), q.marks]));
    for (const review of dto.reviews) {
      const max = maxMarks.get(review.questionId);
      if (max !== undefined && review.obtainedMarks > max) {
        throw new BadRequestError(`Marks cannot exceed ${max} for this question`);
      }
    }

    let totalScore = 0;
    for (const ans of attempt.answers) {
      const qId = ans.questionId.toString();
      const review = reviewMap.get(qId);
      if (review) {
        ans.obtainedMarks = review.obtainedMarks;
        if (review.feedback) ans.feedback = review.feedback;
      }
      totalScore += ans.obtainedMarks || 0;
    }

    attempt.obtainedMarks = totalScore;
    attempt.percentage = toPercentage(totalScore, attempt.totalMarks);
    attempt.isPassed = attempt.percentage >= assessment.passMark;
    attempt.gradingStatus = 'MANUALLY_GRADED';
    attempt.status = 'GRADED';
    attempt.reviewedBy = new Types.ObjectId(actorId);
    attempt.reviewedAt = new Date();
    if (dto.overallFeedback) attempt.feedback = dto.overallFeedback;

    await attempt.save();
    return toIAssessmentAttempt(attempt);
  }

  async getStudentAttempt(studentId: string, attemptId: string): Promise<IAssessmentAttempt> {
    const attempt = await AssessmentAttemptModel.findById(attemptId);
    if (!attempt) {
      throw new NotFoundError('Attempt not found');
    }

    if (attempt.studentId.toString() !== studentId) {
      throw new ForbiddenError('Forbidden: You cannot view another student\'s attempt');
    }

    if (attempt.status === 'IN_PROGRESS' && new Date() > attempt.expiresAt) {
      await this.autoSubmitAttempt(attempt);
    }

    const assessment = await AssessmentModel.findById(attempt.assessmentId);
    return toStudentAttempt(attempt, assessment);
  }

  /** Every attempt the student has made; marks stay hidden until they are released */
  async listStudentAttempts(studentId: string): Promise<IAssessmentAttempt[]> {
    const mine = { studentId: new Types.ObjectId(studentId) };
    await this.finalizeExpiredAttempts(mine);

    const attempts = await AssessmentAttemptModel.find(mine).sort({ startedAt: -1 });
    const assessments = await AssessmentModel.find({
      _id: { $in: attempts.map((attempt) => attempt.assessmentId) },
    });
    const byId = new Map(assessments.map((assessment) => [assessment._id.toString(), assessment]));
    return attempts.map((attempt) =>
      toStudentAttempt(attempt, byId.get(attempt.assessmentId.toString()) ?? null)
    );
  }

  async listAssessmentAttempts(
    actorId: string,
    actorRoles: UserRole[],
    assessmentId: string
  ): Promise<IAssessmentAttempt[]> {
    const assessment = await AssessmentModel.findById(assessmentId);
    if (!assessment) {
      throw new NotFoundError('Assessment not found');
    }

    await this.verifyTeacherScope(
      actorId,
      actorRoles,
      assessment.courseId.toString(),
      assessment.batchId.toString()
    );

    await this.finalizeExpiredAttempts({ assessmentId: new Types.ObjectId(assessmentId) });

    const attempts = await AssessmentAttemptModel.find({
      assessmentId: new Types.ObjectId(assessmentId),
    }).sort({ startedAt: -1 });

    return withStudentNames(
      attempts.map(toIAssessmentAttempt),
      attempts.map((attempt) => attempt.studentId)
    );
  }

  private async buildSafeAttemptView(
    attempt: AssessmentAttemptDocument,
    assessment: AssessmentDocument
  ): Promise<ISafeAssessmentAttemptView> {
    const questionIds = attempt.questionOrder.map((id) => new Types.ObjectId(id));
    const questions = await QuestionModel.find({ _id: { $in: questionIds } });
    const questionMap = new Map(questions.map((q) => [toIdString(q._id || q), q]));

    const safeQuestions: ISafeQuestion[] = attempt.questionOrder
      .map((qId) => {
        const qDoc = questionMap.get(toIdString(qId));
        if (!qDoc) return null;
        const safe = toISafeQuestion(qDoc);
        if (assessment.shuffleOptions && safe.options) {
          // Seeded by the attempt, so options keep their order when the page reloads
          safe.options = stableShuffle(safe.options, `${attempt._id}:${qId}`, (option) => option.id);
        }
        return safe;
      })
      .filter((q): q is ISafeQuestion => q !== null);

    return {
      serverTime: new Date(),
      attempt: toIAssessmentAttempt(attempt),
      assessment: {
        id: assessment._id.toString(),
        title: assessment.title,
        description: assessment.description,
        instructions: assessment.instructions,
        assessmentType: assessment.assessmentType,
        durationMinutes: assessment.durationMinutes,
        totalMarks: assessment.totalMarks,
        passMark: assessment.passMark,
        opensAt: assessment.opensAt,
        dueAt: assessment.dueAt,
        closesAt: assessment.closesAt,
        status: assessment.status,
        resultReleasePolicy: assessment.resultReleasePolicy,
      },
      questions: safeQuestions,
    };
  }
}

export const assessmentService = new AssessmentService();
