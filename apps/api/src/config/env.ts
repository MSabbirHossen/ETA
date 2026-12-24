import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env from apps/api/.env or current working directory
const possibleEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'apps/api/.env'),
  path.resolve(import.meta.dirname ?? '', '../../.env'),
];

for (const envPath of possibleEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

/** Parses "true"/"false" style flags. `z.coerce.boolean()` treats "false" as true. */
const envFlag = (defaultValue: boolean) =>
  z
    .preprocess(
      (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
      z.union([
        z.boolean(),
        z.enum(['true', '1', 'yes', 'on']).transform(() => true),
        z.enum(['false', '0', 'no', 'off', '']).transform(() => false),
      ]),
    )
    .default(defaultValue);

/** Unset variables often arrive as empty strings from hosting dashboards. */
const optionalString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().optional(),
);

function parseOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function isHttpOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === value;
  } catch {
    return false;
  }
}

/**
 * Backend environment configuration — PRD §74, §103
 *
 * Validates that all required environment variables are present at startup.
 * Uses Zod for runtime validation to fail fast on misconfiguration.
 */
const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().default(5000),

    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),

    // Firebase Admin SDK credentials
    FIREBASE_PROJECT_ID: z.string().min(1, 'FIREBASE_PROJECT_ID is required'),
    FIREBASE_CLIENT_EMAIL: z.string().min(1, 'FIREBASE_CLIENT_EMAIL is required'),
    FIREBASE_PRIVATE_KEY: z.string().min(1, 'FIREBASE_PRIVATE_KEY is required'),

    // Origins allowed to call the API from a browser, comma separated.
    // The first one is the public site used in emails and certificates.
    FRONTEND_URL: z
      .string()
      .default('http://localhost:3000')
      .refine(
        (value) => parseOrigins(value).length > 0 && parseOrigins(value).every(isHttpOrigin),
        'FRONTEND_URL must be one or more comma-separated origins, e.g. https://example.com',
      ),

    // Number of reverse proxies in front of the API. Needed for correct client IPs.
    TRUST_PROXY: z.coerce.number().int().min(0).default(1),

    // Runs scheduled publishing, quiz expiry and similar jobs inside this process.
    ENABLE_SCHEDULER: envFlag(true),

    // Outgoing email. Leave SMTP_HOST empty to only log emails (development).
    SMTP_HOST: optionalString,
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_SECURE: envFlag(false),
    SMTP_USER: optionalString,
    SMTP_PASSWORD: optionalString,
    EMAIL_FROM: optionalString,

    // Names printed on certificates: "Name|Title;Name|Title". Empty prints none.
    CERTIFICATE_SIGNATORIES: optionalString,

    // AI Provider Configuration — PRD §93, §94, §103
    AI_PROVIDER: z.enum(['mock', 'openai', 'disabled']).default('mock'),
    AI_API_KEY: optionalString,
    AI_CHAT_MODEL: z.string().default('gpt-4o-mini'),
    AI_EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
    AI_EMBEDDING_DIM: z.coerce.number().default(1536),
    AI_EMBEDDING_VERSION: z.string().default('v1'),
    FEATURE_AI_STUDY_ASSISTANT: envFlag(true),

    // Initial Super Admin Bootstrap — PRD §103, §104
    SUPER_ADMIN_BOOTSTRAP_EMAIL: z.preprocess((value) => (value === '' ? undefined : value), z.string().email().optional()),

    // Background Cron Secret — PRD §103
    CRON_SECRET: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().min(16, 'CRON_SECRET must be at least 16 characters for entropy').optional(),
    ),

    // Used for a fee record that names no currency of its own
    DEFAULT_CURRENCY: z.string().regex(/^[A-Z]{3}$/).default('BDT'),

    // Private Document & File Upload Policy — PRD §103, §104
    FEATURE_PRIVATE_FILE_UPLOADS: envFlag(false),
  })
  .superRefine((data, ctx) => {
    if (data.FEATURE_PRIVATE_FILE_UPLOADS === true) {
      ctx.addIssue({
        code: 'custom',
        path: ['FEATURE_PRIVATE_FILE_UPLOADS'],
        message: 'FEATURE_PRIVATE_FILE_UPLOADS cannot be true: private storage provider (S3/R2) is not yet configured. Keep false.',
      });
    }

    if (data.SMTP_HOST && !data.EMAIL_FROM) {
      ctx.addIssue({
        code: 'custom',
        path: ['EMAIL_FROM'],
        message: 'EMAIL_FROM is required when SMTP_HOST is set',
      });
    }

    if (data.NODE_ENV === 'production') {
      if (parseOrigins(data.FRONTEND_URL).some((origin) => !origin.startsWith('https://'))) {
        ctx.addIssue({
          code: 'custom',
          path: ['FRONTEND_URL'],
          message: 'FRONTEND_URL must use https:// origins in production',
        });
      }
      if (data.AI_PROVIDER === 'mock') {
        ctx.addIssue({
          code: 'custom',
          path: ['AI_PROVIDER'],
          message: 'MockAIProvider is not permitted in production. Configure openai or disabled.',
        });
      }
      if (data.AI_PROVIDER === 'openai' && !data.AI_API_KEY) {
        ctx.addIssue({
          code: 'custom',
          path: ['AI_API_KEY'],
          message: 'AI_API_KEY is required in production when AI_PROVIDER is openai',
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

let _env: Env | undefined;

export function getEnv(): Env {
  if (!_env) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      console.error('❌ Invalid environment variables:');
      for (const issue of result.error.issues) {
        console.error(`   ${issue.path.join('.') || 'env'}: ${issue.message}`);
      }
      process.exit(1);
    }
    _env = result.data;
  }
  return _env;
}

/** Browser origins allowed by CORS. Local origins are only allowed outside production. */
export function isAllowedOrigin(origin: string): boolean {
  const { FRONTEND_URL, NODE_ENV } = getEnv();
  const normalized = origin.replace(/\/+$/, '');
  if (parseOrigins(FRONTEND_URL).includes(normalized)) return true;
  return NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized);
}

/** Public website address, without a trailing slash. */
export function getSiteUrl(): string {
  return parseOrigins(getEnv().FRONTEND_URL)[0] ?? 'http://localhost:3000';
}

export function getCertificateSignatories(): Array<{ name: string; title: string }> {
  return (getEnv().CERTIFICATE_SIGNATORIES ?? '')
    .split(';')
    .map((entry) => entry.split('|').map((part) => part.trim()))
    .filter((parts) => Boolean(parts[0]))
    .slice(0, 2)
    .map(([name, title]) => ({ name: name!, title: title ?? '' }));
}
