import type { ReactNode } from 'react';
import { UserRole } from '@eta/types';
import { ProtectedRoute } from '../auth/ProtectedRoute';
import { Footer } from './Footer';
import { Header } from './Header';

interface PageProps {
  /** Roles that may open the page; leave out for pages anyone may read */
  roles?: UserRole[];
  children: ReactNode;
}

const PUBLIC_ROLES = [UserRole.STUDENT, UserRole.GUARDIAN, UserRole.VISITOR];

export function Page({ roles, children }: PageProps) {
  // Teacher and office pages are written in English, so they keep its direction
  const english = roles && !roles.some((role) => PUBLIC_ROLES.includes(role));
  const page = (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Header />
      <main id="content" {...(english ? { dir: 'ltr', lang: 'en' } : {})} className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">{children}</main>
      <Footer />
    </div>
  );
  return roles ? <ProtectedRoute allowedRoles={roles}>{page}</ProtectedRoute> : page;
}
