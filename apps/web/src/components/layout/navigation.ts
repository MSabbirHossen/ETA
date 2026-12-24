import { UserRole } from '@eta/types';
import type { SiteTranslations } from '../../i18n/dictionaries/site';

export interface NavLink {
  label: keyof SiteTranslations;
  href: string;
}

interface RoleNavigation {
  home: string;
  /** Always visible on wide screens: the pages this role opens most */
  main: NavLink[];
  more: NavLink[];
}

const publicPages: NavLink[] = [
  { label: 'resources', href: '/resources' },
  { label: 'blog', href: '/blog' },
  { label: 'checkCertificate', href: '/certificate/verify' },
];

const office: NavLink[] = [
  { label: 'dashboard', href: '/admin/dashboard' },
  { label: 'admissions', href: '/admin/admissions' },
  { label: 'attendance', href: '/admin/attendance' },
  { label: 'finance', href: '/admin/finance' },
];

const adminMore: NavLink[] = [
  { label: 'people', href: '/admin/people' },
  { label: 'academic', href: '/admin/academic' },
  { label: 'classes', href: '/admin/classes' },
  { label: 'articles', href: '/admin/content' },
  { label: 'assignments', href: '/admin/assignments' },
  { label: 'quizzes', href: '/admin/quizzes' },
  { label: 'gradebook', href: '/admin/gradebook' },
  { label: 'certificates', href: '/admin/certificates' },
  { label: 'guardians', href: '/admin/guardians' },
  { label: 'announcements', href: '/admin/announcements' },
  { label: 'website', href: '/admin/cms' },
  { label: 'reports', href: '/admin/analytics' },
  { label: 'auditLog', href: '/admin/audit' },
  { label: 'calendar', href: '/calendar' },
];

const admin: RoleNavigation = { home: '/admin/dashboard', main: office, more: adminMore };

const navigation: Record<UserRole, RoleNavigation> = {
  [UserRole.VISITOR]: {
    home: '/',
    main: [
      { label: 'courses', href: '/courses' },
      { label: 'admissions', href: '/admissions/apply' },
      { label: 'calendar', href: '/calendar' },
      { label: 'announcements', href: '/announcements' },
    ],
    more: publicPages,
  },
  [UserRole.STUDENT]: {
    home: '/student/dashboard',
    main: [
      { label: 'dashboard', href: '/student/dashboard' },
      { label: 'myCourses', href: '/student/courses' },
      { label: 'assignments', href: '/student/assignments' },
      { label: 'quizzes', href: '/student/quizzes' },
      { label: 'grades', href: '/student/grades' },
    ],
    more: [
      { label: 'askEta', href: '/student/ask-eta' },
      { label: 'attendance', href: '/student/attendance' },
      { label: 'progress', href: '/student/analytics' },
      { label: 'fees', href: '/student/finance' },
      { label: 'certificates', href: '/student/certificates' },
      { label: 'calendar', href: '/calendar' },
      { label: 'announcements', href: '/announcements' },
      { label: 'courses', href: '/courses' },
      { label: 'myApplications', href: '/admissions/my-applications' },
      { label: 'resources', href: '/resources' },
    ],
  },
  [UserRole.TEACHER]: {
    home: '/teacher/dashboard',
    main: [
      { label: 'dashboard', href: '/teacher/dashboard' },
      { label: 'attendance', href: '/teacher/attendance' },
      { label: 'assignments', href: '/teacher/assignments' },
      { label: 'gradebook', href: '/teacher/gradebook' },
    ],
    more: [
      { label: 'quizzes', href: '/teacher/quizzes' },
      { label: 'questionBank', href: '/teacher/question-bank' },
      { label: 'reports', href: '/teacher/analytics' },
      { label: 'calendar', href: '/calendar' },
      { label: 'announcements', href: '/announcements' },
      { label: 'resources', href: '/resources' },
    ],
  },
  [UserRole.GUARDIAN]: {
    home: '/guardian/dashboard',
    main: [
      { label: 'dashboard', href: '/guardian/dashboard' },
      { label: 'fees', href: '/guardian/finance' },
      { label: 'calendar', href: '/calendar' },
      { label: 'announcements', href: '/announcements' },
    ],
    more: [{ label: 'courses', href: '/courses' }, ...publicPages],
  },
  [UserRole.STAFF]: {
    home: '/admin/dashboard',
    main: office,
    more: [
      { label: 'guardians', href: '/admin/guardians' },
      { label: 'certificates', href: '/admin/certificates' },
      { label: 'announcements', href: '/admin/announcements' },
      { label: 'articles', href: '/admin/content' },
      { label: 'reports', href: '/admin/analytics' },
      { label: 'calendar', href: '/calendar' },
    ],
  },
  [UserRole.ADMIN]: admin,
  [UserRole.SUPER_ADMIN]: admin,
};

export function getNavigation(role: UserRole): RoleNavigation {
  return navigation[role] ?? navigation[UserRole.VISITOR];
}
