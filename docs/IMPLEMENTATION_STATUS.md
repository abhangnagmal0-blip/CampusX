# CampusX Implementation Status (Baseline Audit)

| Feature / Area | Status | Evidence |
| :--- | :--- | :--- |
| PostgreSQL Schema (`001`–`012`) & RLS | Implemented (needs live DB run here) | `database/migrations/001`–`012`, `database/tests/smoke_test.sql` |
| Argon2id Password Hashing | Already implemented and verified | `backend/src/lib/crypto.ts` |
| JWT + Refresh Token Rotation | Already implemented and verified | `backend/src/modules/auth/token.service.ts`, `auth.service.ts` |
| RBAC (`authenticate`, `requireRole`) | Already implemented and verified | `backend/src/middleware/authenticate.ts`, `authorize.ts` |
| Tenant RLS (`withTenantTransaction`) | Already implemented and verified | `backend/src/config/db.ts` |
| Redis Config (`config/redis.ts`) | Already implemented and verified (unit) | `backend/src/config/redis.ts`, `backend/tests/redis.test.ts` |
| Email Outbox + Retry Worker | Implemented but not fully integrated | `backend/src/modules/notifications/email.service.ts`, `emailWorker.ts` |
| Brevo / Resend Provider Abstraction | Missing | Only raw Nodemailer SMTP in `config/mail.ts` |
| Student Self-Registration (`PENDING`) | Missing | Needs `013_...sql` migration + routes + UI |
| Admin Onboarding + Bulk CSV (`INVITED`) | Missing | Needs routes + `import_batches` + UI |
| HOD Correction Approval Data Apply | Partially implemented | `corrections.routes.ts` updates request status + audit; does not yet mutate locked target rows |
| Private Cloud Storage (`STORAGE_DRIVER=s3`) | Partially implemented | Local disk + signed URLs work; `s3` driver throws placeholder error |
| Supabase CLI / GitHub Config (`supabase/`) | Missing | No `supabase/config.toml` or workflow yet |
