import { getEnv } from './config/env.js';
import { initializeFirebase } from './config/firebase.js';
import { EmailService } from './modules/communication/email/email.service.js';
import { SmtpEmailAdapter } from './modules/communication/email/email.adapter.js';

/** Sets up email and Firebase. Shared by the normal server and the Vercel function. */
export function initializeServices(): void {
  const env = getEnv();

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

  initializeFirebase();
}
