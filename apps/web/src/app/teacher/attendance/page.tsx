"use client";

import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { Attendance } from '../../../components/teaching/Attendance';

export default function TeacherAttendancePage() {
  return (
    <Page roles={[UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPER_ADMIN]}>
      <Attendance canMark />
    </Page>
  );
}
