"use client";

import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { Quizzes } from '../../../components/teaching/Quizzes';

export default function TeacherQuizzesPage() {
  return (
    <Page roles={[UserRole.TEACHER]}>
      <Quizzes />
    </Page>
  );
}
