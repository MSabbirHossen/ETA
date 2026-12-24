"use client";

import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { Gradebook } from '../../../components/gradebook/Gradebook';

export default function TeacherGradebookPage() {
  return (
    <Page roles={[UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.STAFF]}>
      <Gradebook
        title="Gradebook"
        description="Totals come from marked assignments, quizzes and attendance. Students see them after the office publishes the results."
        canPublish={false}
      />
    </Page>
  );
}
