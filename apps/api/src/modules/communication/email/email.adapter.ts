import nodemailer, { type Transporter } from 'nodemailer';

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface IEmailAdapter {
  sendEmail(options: SendEmailOptions): Promise<{ success: boolean; messageId?: string; error?: string }>;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
  from: string;
}

export class SmtpEmailAdapter implements IEmailAdapter {
  private readonly transporter: Transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      // On port 587 insist on STARTTLS, so passwords never travel unencrypted
      requireTLS: !config.secure,
      auth: config.user ? { user: config.user, pass: config.password } : undefined,
      pool: true,
      maxConnections: 3,
    });
  }

  async sendEmail(options: SendEmailOptions): Promise<{ success: boolean; messageId?: string }> {
    const info = await this.transporter.sendMail({ from: this.config.from, ...options });
    return { success: true, messageId: info.messageId };
  }
}

/**
 * Console/Dev email adapter for environments without an external SMTP/email gateway configured.
 * Keeps messages in memory under test only. Nothing is actually delivered.
 */
export class ConsoleLogEmailAdapter implements IEmailAdapter {
  private sentMessages: SendEmailOptions[] = [];

  async sendEmail(options: SendEmailOptions): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (process.env.NODE_ENV === 'test') {
      this.sentMessages.push(options);
    } else {
      console.log(`[EmailAdapter] Not delivered (SMTP is not configured): ${options.subject}`);
      return { success: false, error: 'SMTP is not configured' };
    }
    return {
      success: true,
      messageId: `mock-${Date.now()}-${Math.random().toString(36).substring(7)}`,
    };
  }

  getSentMessages(): readonly SendEmailOptions[] {
    return this.sentMessages;
  }

  clear(): void {
    this.sentMessages = [];
  }
}
