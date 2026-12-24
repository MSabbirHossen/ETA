import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { initializeFirebase } from './config/firebase.js';
import { EmailService } from './modules/communication/email/email.service.js';
import { SmtpEmailAdapter } from './modules/communication/email/email.adapter.js';
import { startScheduler } from './modules/cron/jobs.js';

/**
 * Server entry point — PRD §64
 *
 * Initializes all external services (DB, Firebase) then starts listening.
 * Graceful shutdown is handled for clean connection closure.
 */
async function main(): Promise<void> {
  const env = getEnv();
  const { PORT, NODE_ENV, ENABLE_SCHEDULER } = env;

  if (env.SMTP_HOST && env.EMAIL_FROM) {
    EmailService.setAdapter(
      new SmtpEmailAdapter({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        user: env.SMTP_USER,
        password: env.SMTP_PASSWORD,
        from: env.EMAIL_FROM,
      }),
    );
  } else {
    console.warn('SMTP is not configured: notification emails will not be delivered.');
  }

  // Initialize external services
  initializeFirebase();

  try {
    await connectDatabase();
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error(`MongoDB connection failed on startup: ${errorMsg}`);
    if (NODE_ENV === 'production') {
      throw err;
    }
    console.warn(
      'Starting without a database (development only). Check MONGODB_URI in apps/api/.env.',
    );
  }

  // Create and start Express
  const app = createApp();

  const server = app.listen(PORT, () => {
    console.log(`ETA API running on port ${PORT} [${NODE_ENV}]`);
  });

  const stopScheduler = ENABLE_SCHEDULER ? startScheduler() : () => {};

  let shuttingDown = false;
  const shutdown = (signal: string, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received. Shutting down.`);
    stopScheduler();
    // Open streams and idle connections must not keep the process alive forever
    setTimeout(() => process.exit(exitCode || 1), 10_000).unref();
    server.close(() => {
      void disconnectDatabase().finally(() => process.exit(exitCode));
    });
    server.closeIdleConnections();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled promise rejection:', reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('Uncaught exception:', err);
    shutdown('uncaughtException', 1);
  });
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
