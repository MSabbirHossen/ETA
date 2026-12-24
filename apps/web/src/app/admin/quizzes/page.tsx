"use client";

import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { Quizzes } from '../../../components/teaching/Quizzes';

export default function AdminQuizzesPage() {
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <Quizzes office />
    </Page>
  );
}
