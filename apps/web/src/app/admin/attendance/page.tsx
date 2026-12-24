"use client";

import { UserRole } from '@eta/types';
import { Page } from '../../../components/layout/Page';
import { Attendance } from '../../../components/teaching/Attendance';
import { useAuth } from '../../../context/AuthContext';

export default function AdminAttendancePage() {
  const { activeRole } = useAuth();
  return (
    <Page roles={[UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.STAFF]}>
      <Attendance canMark={activeRole !== UserRole.STAFF} />
    </Page>
  );
}
