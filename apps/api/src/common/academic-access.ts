import mongoose from 'mongoose';
import { EnrollmentStatus, UserRole } from '@eta/types';
import { Batch } from '../modules/academic/batch.model.js';
import { Course } from '../modules/academic/course.model.js';
import { Enrollment } from '../modules/academic/enrollment.model.js';
import { GuardianLink } from '../modules/users/guardian-link.model.js';
import { ForbiddenError } from './errors.js';

/** The courses and batches a person may read, given the role they are acting in. */
export interface AcademicAccess {
  /** Office roles read everything; the id lists are then empty and must be ignored. */
  unrestricted: boolean;
  courseIds: string[];
  batchIds: string[];
}

const OFFICE_ROLES: readonly UserRole[] = [UserRole.STAFF, UserRole.ADMIN, UserRole.SUPER_ADMIN];

export function isOfficeRole(role?: UserRole): boolean {
  return Boolean(role && OFFICE_ROLES.includes(role));
}

const unique = (ids: unknown[]): string[] => [
  ...new Set(ids.filter(Boolean).map((id) => String(id))),
];

async function accessFromEnrollments(studentIds: string[]): Promise<AcademicAccess> {
  if (studentIds.length === 0) return { unrestricted: false, courseIds: [], batchIds: [] };
  const enrollments = await Enrollment.find({
    studentId: { $in: studentIds.map((id) => new mongoose.Types.ObjectId(id)) },
    status: EnrollmentStatus.ACTIVE,
  })
    .select('courseId batchId')
    .lean();
  return {
    unrestricted: false,
    courseIds: unique(enrollments.map((e) => e.courseId)),
    batchIds: unique(enrollments.map((e) => e.batchId)),
  };
}

/** Students this guardian has an active link to that the academy has verified. */
export async function getVerifiedStudentIds(guardianId: string): Promise<string[]> {
  const links = await GuardianLink.find({
    guardianId: new mongoose.Types.ObjectId(guardianId),
    status: 'ACTIVE',
    verified: true,
  })
    .select('studentId')
    .lean();
  return unique(links.map((link) => link.studentId));
}

async function accessFromTeaching(teacherId: string): Promise<AcademicAccess> {
  const id = new mongoose.Types.ObjectId(teacherId);
  const courses = await Course.find({ teacherIds: id }).select('_id').lean();
  const courseIds = courses.map((course) => course._id);
  // Teaching a whole course covers every batch of it; teaching a batch covers only that batch.
  const batches = await Batch.find({ $or: [{ teacherIds: id }, { courseId: { $in: courseIds } }] })
    .select('_id courseId')
    .lean();
  return {
    unrestricted: false,
    courseIds: unique([...courseIds, ...batches.map((batch) => batch.courseId)]),
    batchIds: unique(batches.map((batch) => batch._id)),
  };
}

export async function resolveAcademicAccess(
  userId: string | undefined,
  role: UserRole | undefined,
): Promise<AcademicAccess> {
  if (isOfficeRole(role)) return { unrestricted: true, courseIds: [], batchIds: [] };
  if (userId && role === UserRole.STUDENT) return accessFromEnrollments([userId]);
  if (userId && role === UserRole.TEACHER) return accessFromTeaching(userId);
  if (userId && role === UserRole.GUARDIAN) {
    return accessFromEnrollments(await getVerifiedStudentIds(userId));
  }
  return { unrestricted: false, courseIds: [], batchIds: [] };
}

/** Allows office roles, the student themself, and their verified guardians. */
export async function assertCanReadStudentRecord(
  studentId: string,
  actorId: string | undefined,
  role: UserRole | undefined,
): Promise<void> {
  if (isOfficeRole(role)) return;
  if (actorId && role === UserRole.STUDENT && actorId === studentId) return;
  if (actorId && role === UserRole.GUARDIAN) {
    const link = await GuardianLink.findOne({
      guardianId: new mongoose.Types.ObjectId(actorId),
      studentId: new mongoose.Types.ObjectId(studentId),
      status: 'ACTIVE',
      verified: true,
    }).lean();
    if (link) return;
  }
  throw new ForbiddenError("You are not authorized to view this student's records");
}

/** Combines a caller-supplied id filter with the ids they are allowed to read. */
export function scopedIdFilter(
  requested: string | undefined,
  allowed: string[],
): { $in: mongoose.Types.ObjectId[] } {
  const ids = requested ? allowed.filter((id) => id === requested) : allowed;
  return { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) };
}
