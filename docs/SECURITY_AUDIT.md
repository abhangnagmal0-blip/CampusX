# CampusX Security Audit

## Summary of Controls & Gaps

| Area | Classification | Findings |
| :--- | :--- | :--- |
| Password Storage (`crypto.ts`) | Already implemented and verified | `@node-rs/argon2` (`memoryCost: 19456, timeCost: 2, parallelism: 1`), malformed-hash catch, dummy hash timing guard. |
| SQL Injection Prevention | Already implemented and verified | Parameterized queries (`$1, $2 ...`) across `auth.repository.ts`, `corrections.routes.ts`, `storage.routes.ts`, `audit.routes.ts`. |
| Row-Level Security (RLS) | Implemented but not fully integrated | `011_schema_hardening.sql` + `012_rls_complete.sql` protect 32/40 tenant tables + `security_invoker = true` views + `campusx_app` non-superuser role. Requires `DATABASE_URL` to connect as `campusx_app` (not `postgres`). |
| `withTenantTransaction` (`db.ts`) | Already implemented and verified | Runs `SELECT set_config('app.current_institution_id', $1, true)` inside `BEGIN...COMMIT`, safe with connection pooling. |
| File Upload & Signed URLs (`storage.routes.ts`) | Partially implemented | MIME allowlist (PDF/PNG/JPEG/DOCX), 10 MB limit, path traversal check, 5-min HMAC signed URL, `nosniff`. Missing: cloud S3/R2/Supabase Storage driver (`STORAGE_DRIVER=s3` throws placeholder error), file delete endpoint, magic-byte/malware hook. |
| Corrections & Audit (`corrections.routes.ts`) | Partially implemented | Creates `PENDING` requests and writes `audit_logs`, **but** `POST /:id/decision` does not yet apply `proposed_data` to locked `marks`/`attendance_records`, and `RoleViews.tsx` still sends a placeholder UUID (`00000000-...-0001`). |
| Redis Caching (`config/redis.ts`) | Implemented but not fully integrated | Added tenant-namespaced helpers (`tenantCacheKey`); not yet wired to read endpoints or rate limiter. |
| CORS & Headers (`app.ts`) | Already implemented and verified | `helmet()`, `x-powered-by` disabled, `cors({ origin: env.CLIENT_ORIGIN, credentials: true })`, `trust proxy` in production, 100kb JSON limit (15mb scoped to `/api/v1/files`). |
| Secrets Hygiene | Security issue (to monitor) | `env.ts` blocks `dev-only` `JWT_ACCESS_SECRET` in production; `OTP_HMAC_SECRET` should be separated from `JWT_ACCESS_SECRET` with safe fallback for backward compatibility. |
| Rate Limiting (`rateLimit.ts`) | Security issue (multi-instance) | In-memory store; needs Redis store option for multi-instance production deployments. |
