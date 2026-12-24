import { EnrollmentStatus, ResourceType, UserRole } from '@eta/types';

/** Translation keys for role names */
export const ROLE_KEYS: Record<UserRole, string> = {
  [UserRole.STUDENT]: 'roles.student',
  [UserRole.TEACHER]: 'roles.teacher',
  [UserRole.GUARDIAN]: 'roles.guardian',
  [UserRole.STAFF]: 'roles.staff',
  [UserRole.ADMIN]: 'roles.admin',
  [UserRole.SUPER_ADMIN]: 'roles.superAdmin',
  [UserRole.VISITOR]: 'roles.visitor',
};

/** Translation keys for the state of an enrolment */
export const ENROLMENT_KEYS = {
  [EnrollmentStatus.PENDING]: 'site.enrolPending',
  [EnrollmentStatus.ACTIVE]: 'site.enrolActive',
  [EnrollmentStatus.COMPLETED]: 'site.enrolCompleted',
  [EnrollmentStatus.DROPPED]: 'site.enrolDropped',
  [EnrollmentStatus.SUSPENDED]: 'site.enrolSuspended',
  [EnrollmentStatus.CANCELLED]: 'site.enrolCancelled',
} as const;

/** Translation keys for the kinds of study material */
export const RESOURCE_KEYS = {
  [ResourceType.DOCUMENT]: 'site.typeDocument',
  [ResourceType.VIDEO]: 'site.typeVideo',
  [ResourceType.LEARNING_GUIDE]: 'site.typeLearningGuide',
  [ResourceType.PUBLIC_LESSON]: 'site.typePublicLesson',
  [ResourceType.PDF]: 'PDF',
  [ResourceType.TEMPLATE]: 'site.typeTemplate',
} as const;

/** Stored codes that do not read well when simply split into words. */
const SPECIAL: Record<string, string> = {
  google_meet: 'Google Meet',
  zoom: 'Zoom',
  mcq: 'Multiple choice, one answer',
  multiple_select: 'Multiple choice, several answers',
  true_false: 'True or false',
  pdf: 'PDF',
  faq: 'FAQ',
  id_proof: 'ID document',
  teacher_reviewed: 'Waiting for approval',
  admin_approved: 'Approved',
  super_admin: 'Super admin',
};

/** Turns a stored code such as PARTIALLY_PAID or in-progress into "Partially paid". */
export function label(code?: string | null): string {
  if (!code) return '';
  const key = code.toLowerCase().replace(/-/g, '_');
  if (SPECIAL[key]) return SPECIAL[key];
  const words = key.replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
