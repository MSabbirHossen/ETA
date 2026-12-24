import { getEnv } from '../../config/env.js';
import mongoose from 'mongoose';
import { UserStatus, AdmissionStatus, AttendanceSessionStatus, SubmissionStatus,
  UserRole,
  EnrollmentStatus,
  AttendanceStatus,
  type IAdminAnalytics,
  type IAdminAnalyticsSummary,
  type ITeacherActivityItem,
} from '@eta/types';
import { User } from '../users/user.model.js';
import { Enrollment } from '../academic/enrollment.model.js';
import { Course } from '../academic/course.model.js';
import { AttendanceRecord, AttendanceSession } from '../attendance/attendance.model.js';
import { AssessmentAttemptModel } from '../assessment/attempt.model.js';
import { Assignment } from '../assignment/assignment.model.js';
import { AssignmentSubmission } from '../assignment/submission.model.js';
import { CertificateModel } from '../certificates/certificate.model.js';
import { AdmissionApplication } from '../admission/admission-application.model.js';
import { Payment } from '../finance/payment.model.js';
import { Refund } from '../finance/refund.model.js';

export class AdminAnalyticsService {
  /**
   * Computes institutional administration analytics (PRD §54.3).
   */
  public static async getAdminAnalytics(filters?: {
    from?: string;
    to?: string;
    courseId?: string;
    batchId?: string;
    granularity?: string;
  }): Promise<IAdminAnalytics> {
    const fromDate = filters?.from ? new Date(filters.from) : undefined;
    const toDate = filters?.to ? new Date(filters.to) : undefined;
    const courseFilter = filters?.courseId && mongoose.Types.ObjectId.isValid(filters.courseId)
      ? new mongoose.Types.ObjectId(filters.courseId)
      : undefined;
    const batchFilter = filters?.batchId && mongoose.Types.ObjectId.isValid(filters.batchId)
      ? new mongoose.Types.ObjectId(filters.batchId)
      : undefined;

    // 1. Student Population & Growth
    const totalStudents = await User.countDocuments({
      roles: UserRole.STUDENT,
    });

    const activeStudents = await User.countDocuments({
      roles: UserRole.STUDENT,
      status: UserStatus.ACTIVE,
    });

    const studentGrowthQuery: Record<string, any> = {
      roles: UserRole.STUDENT,
    };
    if (fromDate || toDate) {
      studentGrowthQuery.createdAt = {};
      if (fromDate) studentGrowthQuery.createdAt.$gte = fromDate;
      if (toDate) studentGrowthQuery.createdAt.$lte = toDate;
    }
    const studentGrowth = await User.countDocuments(studentGrowthQuery);

    // 2. Course Enrollments & Completion
    const enrollmentQuery: Record<string, any> = {};
    if (courseFilter) enrollmentQuery.courseId = courseFilter;
    if (batchFilter) enrollmentQuery.batchId = batchFilter;
    if (fromDate || toDate) {
      enrollmentQuery.enrollmentDate = {};
      if (fromDate) enrollmentQuery.enrollmentDate.$gte = fromDate;
      if (toDate) enrollmentQuery.enrollmentDate.$lte = toDate;
    }

    const allEnrollments = await Enrollment.find(enrollmentQuery)
      .populate('courseId', 'title code')
      .lean();

    const totalEnrollments = allEnrollments.length;
    let activeEnrollments = 0;
    let completedEnrollments = 0;
    const courseEnrollmentMap: Record<string, { title: string; count: number }> = {};

    for (const enr of allEnrollments) {
      if (enr.status === EnrollmentStatus.ACTIVE) activeEnrollments++;
      if (enr.status === EnrollmentStatus.COMPLETED) completedEnrollments++;

      const cObj = enr.courseId as any;
      if (cObj) {
        const cId = (cObj._id || cObj).toString();
        const cTitle = cObj.title || 'Course';
        if (!courseEnrollmentMap[cId]) {
          courseEnrollmentMap[cId] = { title: cTitle, count: 0 };
        }
        courseEnrollmentMap[cId].count++;
      }
    }

    const courseCompletionRate =
      totalEnrollments > 0 ? Math.round((completedEnrollments / totalEnrollments) * 100) : 0;

    const enrollmentBreakdown = Object.entries(courseEnrollmentMap).map(([id, data]) => ({
      courseId: id,
      courseTitle: data.title,
      count: data.count,
    }));

    // 3. Overall Attendance Rate
    const attendanceQuery: Record<string, any> = {};
    if (courseFilter) attendanceQuery.courseId = courseFilter;
    if (batchFilter) attendanceQuery.batchId = batchFilter;
    if (fromDate || toDate) {
      attendanceQuery.createdAt = {};
      if (fromDate) attendanceQuery.createdAt.$gte = fromDate;
      if (toDate) attendanceQuery.createdAt.$lte = toDate;
    }

    const attendanceRecords = await AttendanceRecord.find(attendanceQuery).lean();
    let presentCount = 0;
    let lateCount = 0;
    for (const r of attendanceRecords) {
      if (r.status === AttendanceStatus.PRESENT) presentCount++;
      else if (r.status === AttendanceStatus.LATE) lateCount++;
    }
    const totalAttendanceCount = attendanceRecords.length;
    const overallAttendanceRate =
      totalAttendanceCount > 0
        ? Math.round(((presentCount + lateCount) / totalAttendanceCount) * 100)
        : null;

    // 4. Assessment Performance
    const attemptQuery: Record<string, any> = {
      gradingStatus: { $in: ['AUTO_GRADED', 'MANUALLY_GRADED'] },
    };
    if (batchFilter) attemptQuery.batchId = batchFilter;
    if (fromDate || toDate) {
      attemptQuery.submittedAt = {};
      if (fromDate) attemptQuery.submittedAt.$gte = fromDate;
      if (toDate) attemptQuery.submittedAt.$lte = toDate;
    }

    const gradedAttempts = await AssessmentAttemptModel.find(attemptQuery).lean();
    let scoreSum = 0;
    let passedCount = 0;
    for (const att of gradedAttempts) {
      const pct = att.percentage ?? (att.totalMarks > 0 ? (att.obtainedMarks ?? 0) / att.totalMarks * 100 : 0);
      scoreSum += pct;
      if (att.isPassed) passedCount++;
    }
    const averageAssessmentScore =
      gradedAttempts.length > 0 ? Math.round((scoreSum / gradedAttempts.length) * 100) / 100 : null;
    const assessmentPassRate =
      gradedAttempts.length > 0 ? Math.round((passedCount / gradedAttempts.length) * 100) : null;

    // 5. Certificates Issued (Excluding REVOKED/REPLACED)
    const certQuery: Record<string, any> = {
      status: 'ISSUED',
    };
    if (courseFilter) certQuery.courseId = courseFilter;
    if (fromDate || toDate) {
      certQuery.issuedAt = {};
      if (fromDate) certQuery.issuedAt.$gte = fromDate;
      if (toDate) certQuery.issuedAt.$lte = toDate;
    }
    const certificatesIssued = await CertificateModel.countDocuments(certQuery);

    // 6. Application Conversion
    const appQuery: Record<string, any> = {};
    if (fromDate || toDate) {
      appQuery.submittedAt = {};
      if (fromDate) appQuery.submittedAt.$gte = fromDate;
      if (toDate) appQuery.submittedAt.$lte = toDate;
    }
    const totalApplications = await AdmissionApplication.countDocuments(appQuery);
    const enrolledApplications = await AdmissionApplication.countDocuments({
      ...appQuery,
      status: AdmissionStatus.ENROLLED,
    });
    const applicationConversionRate =
      totalApplications > 0 ? Math.round((enrolledApplications / totalApplications) * 100) : 0;

    // 7. Finance & Revenue
    const paymentQuery: Record<string, any> = {
      status: 'COMPLETED',
    };
    if (fromDate || toDate) {
      paymentQuery.paidAt = {};
      if (fromDate) paymentQuery.paidAt.$gte = fromDate;
      if (toDate) paymentQuery.paidAt.$lte = toDate;
    }
    const completedPayments = await Payment.find(paymentQuery).select('amountMinor currency').lean();
    // Amounts in different currencies cannot be added up, so report the most used one
    const currencyCounts = new Map<string, number>();
    for (const p of completedPayments) {
      currencyCounts.set(p.currency, (currencyCounts.get(p.currency) ?? 0) + 1);
    }
    const currency = [...currencyCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? getEnv().DEFAULT_CURRENCY;
    let grossRevenueMinor = 0;
    for (const p of completedPayments) {
      if (p.currency === currency) grossRevenueMinor += p.amountMinor;
    }

    const refundQuery: Record<string, any> = {
      status: 'COMPLETED',
    };
    if (fromDate || toDate) {
      refundQuery.refundedAt = {};
      if (fromDate) refundQuery.refundedAt.$gte = fromDate;
      if (toDate) refundQuery.refundedAt.$lte = toDate;
    }
    const completedRefunds = await Refund.find(refundQuery).select('amountMinor currency').lean();
    let refundAmountMinor = 0;
    for (const r of completedRefunds) {
      if (!r.currency || r.currency === currency) refundAmountMinor += r.amountMinor;
    }

    const netRevenueMinor = grossRevenueMinor - refundAmountMinor;

    // 8. Teacher Activity
    const teachers = await User.find({ roles: UserRole.TEACHER }).select('_id name email').lean();
    const teacherActivity: ITeacherActivityItem[] = [];

    const finalizedSessions = await AttendanceSession.find({
      status: AttendanceSessionStatus.FINALIZED,
    }).select('finalizedBy').lean();

    const createdAssignments = await Assignment.find().select('teacherId').lean();
    const gradedSubmissions = await AssignmentSubmission.find({ status: SubmissionStatus.GRADED }).select('reviewedBy').lean();

    for (const t of teachers) {
      const tId = t._id.toString();
      const sessionsTaught = finalizedSessions.filter((s: any) => s.finalizedBy?.toString() === tId).length;
      const assignsCreated = createdAssignments.filter((a: any) => a.teacherId?.toString() === tId).length;
      const subsGraded = gradedSubmissions.filter((s: any) => s.reviewedBy?.toString() === tId).length;

      teacherActivity.push({
        teacherId: tId,
        teacherName: t.name,
        teacherEmail: t.email,
        classesTaught: sessionsTaught,
        attendanceFinalized: sessionsTaught,
        assignmentsCreated: assignsCreated,
        submissionsGraded: subsGraded,
      });
    }

    // 9. Growth over the last six calendar months
    const now = new Date();
    const growthTrend = await Promise.all(
      Array.from({ length: 6 }, async (_, index) => {
        const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
        const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
        const period = { $gte: start, $lt: end };
        const enrollmentScope: Record<string, any> = { enrollmentDate: period };
        if (courseFilter) enrollmentScope.courseId = courseFilter;
        if (batchFilter) enrollmentScope.batchId = batchFilter;
        const [newStudents, newEnrollments] = await Promise.all([
          User.countDocuments({ roles: UserRole.STUDENT, createdAt: period }),
          Enrollment.countDocuments(enrollmentScope),
        ]);
        return {
          label: start.toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }),
          newStudents,
          newEnrollments,
        };
      }),
    );

    const summary: IAdminAnalyticsSummary = {
      totalStudents,
      activeStudents,
      studentGrowth,
      totalEnrollments,
      activeEnrollments,
      courseCompletionRate,
      overallAttendanceRate,
      averageAssessmentScore,
      assessmentPassRate,
      certificatesIssued,
      applicationConversionRate,
      totalApplications,
      enrolledApplications,
      grossRevenueMinor,
      refundAmountMinor,
      netRevenueMinor,
      currency,
    };

    return {
      summary,
      growthTrend,
      enrollmentBreakdown,
      teacherActivity,
    };
  }
}
