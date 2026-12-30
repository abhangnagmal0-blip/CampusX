// env.ts - reads and VALIDATES environment variables once, at startup.
// If something important is missing the server refuses to start with a clear message,
// instead of failing later in a confusing way.
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// The single .env file lives in the repository root (three folders above this file).
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32).optional(),
  OTP_HMAC_SECRET: z.string().min(32).optional(),
  ACCESS_TOKEN_TTL_MIN: z.coerce.number().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(7),
  OTP_MAX_ATTEMPTS: z.coerce.number().default(5),
  OTP_RESEND_SECONDS: z.coerce.number().default(60),
  SMTP_PROVIDER: z.enum(['smtp', 'brevo', 'resend']).default('smtp'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('CampusX <no-reply@campusx.local>'),
  RESEND_API_KEY: z.string().optional(),
  SUPPORT_EMAIL: z.string().default('support@campusx.local'),
  DEFAULT_INSTITUTION_CODE: z.string().default('DEMO'),
  FILE_SIGNING_SECRET: z.string().min(32).optional(),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_DIR: z.string().default(path.resolve(__dirname, '../../../uploads')),
  REDIS_URL: z.string().optional(),
  REDIS_KEY_PREFIX: z.string().default('campusx:'),
  REDIS_DEFAULT_TTL_SEC: z.coerce.number().int().positive().default(120),
  S3_ENDPOINT: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  SEED_ADMIN_EMAIL: z.string().optional(),
  SEED_ADMIN_NAME: z.string().default('College Admin'),
  SEED_ADMIN_PASSWORD: z.string().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;

// Safety net: never run in production with the example secret from .env.example.
if (env.NODE_ENV === 'production' && env.JWT_ACCESS_SECRET.startsWith('dev-only')) {
  console.error('Refusing to start in production with the development JWT secret.');
  process.exit(1);
}
