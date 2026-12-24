"use client";

import { AttendanceRecords, type AttendanceData } from '../../../components/records/AttendanceRecords';
import { RecordPage } from '../../../components/records/RecordPage';
import { apiClient } from '../../../lib/api-client';

const load = () => apiClient.get<AttendanceData>('/attendance/me');

export default function StudentAttendancePage() {
  return (
    <RecordPage title="attendance" description="attendanceText" load={load}>
      {(data) => <AttendanceRecords records={data.records ?? []} summary={data.summary} />}
    </RecordPage>
  );
}
