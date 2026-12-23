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
  DATABASE_APP_URL: z.string().min(1).optional(), // optional least-privilege campusx_app role URL
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL_MIN: z.coerce.number().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(7),
  OTP_MAX_ATTEMPTS: z.coerce.number().default(5),
  OTP_RESEND_SECONDS: z.coerce.number().default(60),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('CampusX <no-reply@campusx.local>'),
  DEFAULT_INSTITUTION_CODE: z.string().default('DEMO'),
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

// Safety nets for production deployments.
if (env.NODE_ENV === 'production') {
  if (env.JWT_ACCESS_SECRET.startsWith('dev-only')) {
    console.error('Refusing to start in production with the development JWT secret.');
    process.exit(1);
  }
  if (/localhost|127\.0\.0\.1/i.test(env.CLIENT_ORIGIN)) {
    console.error('Refusing to start in production with a localhost CLIENT_ORIGIN.');
    process.exit(1);
  }
  if (env.SEED_ADMIN_PASSWORD === 'ChangeMe!12345') {
    console.error('Refusing to start in production with the example SEED_ADMIN_PASSWORD.');
    process.exit(1);
  }
}
