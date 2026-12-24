import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { API_BASE_PATH } from '@eta/config';
import { getEnv, isAllowedOrigin } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { authRateLimit, globalRateLimit } from './middleware/rate-limit.js';
import { cacheControlMiddleware } from './middleware/cache-control.js';
import { healthRouter } from './modules/health/health.route.js';
import { authRouter } from './modules/auth/auth.route.js';
import { userRouter } from './modules/users/user.route.js';
import { academicRouter } from './modules/academic/academic.route.js';
import { learningRouter } from './modules/learning/learning.route.js';
import { assignmentRouter } from './modules/assignment/assignment.route.js';
import { assessmentRouter } from './modules/assessment/assessment.route.js';
import { attendanceRouter } from './modules/attendance/attendance.route.js';
import { gradebookRouter } from './modules/gradebook/gradebook.route.js';
import { admissionRouter } from './modules/admission/admission.route.js';
import { guardianRouter } from './modules/guardian/guardian.route.js';
import { announcementRouter } from './modules/communication/announcement.route.js';
import { notificationRouter } from './modules/communication/notification.route.js';
import { calendarRouter } from './modules/calendar/calendar.route.js';
import { messagingRouter } from './modules/messaging/messaging.route.js';
import { certificateRouter } from './modules/certificates/certificate.route.js';
import { financeRouter } from './modules/finance/finance.route.js';
import { cmsRouter } from './modules/cms/cms.route.js';
import { blogRouter } from './modules/blog/blog.route.js';
import { resourceRouter } from './modules/resources/resource.route.js';
import { searchRouter } from './modules/search/search.route.js';
import { analyticsRouter } from './modules/analytics/analytics.route.js';
import { auditRouter } from './modules/audit/audit.route.js';
import { aiRouter } from './modules/ai/ai.route.js';
import { cronRouter } from './modules/cron/cron.route.js';

/**
 * Express application factory — PRD §64
 *
 * Separating app creation from server startup enables testing
 * without binding to a port.
 */
export function createApp(): express.Application {
  const { NODE_ENV, TRUST_PROXY } = getEnv();
  const app = express();
  app.set('trust proxy', NODE_ENV === 'production' ? TRUST_PROXY : false);
  // Every query value is a plain string. The default parser turns ?role[$ne]=x into an
  // object, which would let a visitor put MongoDB operators into a filter. This must be
  // set before the first app.use(), which fixes the parser in place.
  app.set('query parser', (query: string) => Object.fromEntries(new URLSearchParams(query)));

  // Security headers — PRD §73
  app.use(helmet());

  // Only the configured websites may call the API from a browser.
  app.use(
    cors({
      origin: (origin, callback) => callback(null, !origin || isAllowedOrigin(origin)),
      credentials: true,
      maxAge: 86_400,
    }),
  );

  app.use(globalRateLimit);

  app.use(express.json({ limit: '1mb' }));

  // Request logging — PRD §79 (only in non-test)
  if (NODE_ENV !== 'test') {
    app.use(morgan(NODE_ENV === 'production' ? 'combined' : 'dev'));
  }

  // Cache-Control headers — PRD §77, Phase 17
  app.use(cacheControlMiddleware);

  // ── API Routes ───────────────────────────────────────────────
  app.use(`${API_BASE_PATH}/health`, healthRouter);
  app.use(`${API_BASE_PATH}/auth`, authRateLimit, authRouter);
  app.use(`${API_BASE_PATH}/users`, userRouter);
  app.use(API_BASE_PATH, academicRouter);
  app.use(API_BASE_PATH, learningRouter);
  app.use(API_BASE_PATH, assignmentRouter);
  app.use(API_BASE_PATH, assessmentRouter);
  app.use(API_BASE_PATH, attendanceRouter);
  app.use(API_BASE_PATH, gradebookRouter);
  app.use(API_BASE_PATH, admissionRouter);
  app.use(API_BASE_PATH, guardianRouter);
  app.use(`${API_BASE_PATH}/announcements`, announcementRouter);
  app.use(`${API_BASE_PATH}/notifications`, notificationRouter);
  app.use(`${API_BASE_PATH}/calendar`, calendarRouter);
  app.use(API_BASE_PATH, messagingRouter);
  app.use(`${API_BASE_PATH}/certificates`, certificateRouter);
  app.use(`${API_BASE_PATH}/finance`, financeRouter);
  app.use(API_BASE_PATH, financeRouter);
  app.use(`${API_BASE_PATH}/cms`, cmsRouter);
  app.use(`${API_BASE_PATH}/blog`, blogRouter);
  app.use(`${API_BASE_PATH}/resources`, resourceRouter);
  app.use(`${API_BASE_PATH}/search`, searchRouter);
  app.use(API_BASE_PATH, analyticsRouter);
  app.use(API_BASE_PATH, auditRouter);
  app.use(API_BASE_PATH, aiRouter);
  app.use(API_BASE_PATH, cronRouter);


  // ── Error Handling ───────────────────────────────────────────
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
