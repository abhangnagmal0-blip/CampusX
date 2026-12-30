# CampusX Authentication System Audit

**Scope:** `backend/src/modules/auth/`, `backend/src/middleware/`, `backend/src/lib/crypto.ts`, `backend/src/modules/notifications/`, `frontend/src/components/AuthPages.tsx`, `frontend/src/lib/api.ts`, `database/migrations/001_identity.sql`, `008_auth_tokens.sql`.

## Feature Classification

| Component | Classification | Notes |
| :--- | :--- | :--- |
| Email + password login (`POST /api/v1/auth/login`) | Implemented but not fully integrated | Argon2id (`@node-rs/argon2`) + timing-safe `dummyPasswordHash()`. Needs local/Supabase DB running to verify end-to-end here. |
| JWT access tokens (`token.service.ts`) | Already implemented and verified | HS256, 15-min TTL, carries only `{ sub, mid }`. Roles are never read from JWT claims. |
| Refresh token rotation (`POST /api/v1/auth/refresh`) | Implemented but not fully integrated | SHA-256 hashed in `refresh_sessions`, `httpOnly`, `sameSite: 'lax'`, revokes all sessions on reuse. `logout` `clearCookie` should match `sameSite`/`secure` flags. |
| Live DB RBAC (`authenticate` + `requireRole`) | Already implemented and verified | `authenticate` queries `getActor(pool, mid, sub)` on every request; `requireRole()` checks `STUDENT`, `TEACHER`, `HOD`, `ADMIN`. |
| Email OTP (`LOGIN`, `PASSWORD_RESET`, `EMAIL_VERIFY`, `INVITE`) | Implemented but not fully integrated | HMAC-SHA256 hashed, 10-min TTL (72h for invite), 5 attempts max, constant-time compare, `OTP_RESEND_SECONDS` cooldown. |
| `SIGNUP` OTP purpose | Missing | `008_auth_tokens.sql` `CHECK (purpose IN (...))` and `email.templates.ts` do not include `SIGNUP` yet. |
| Real Email Provider (Brevo / Resend abstraction) | Partially implemented | `mail.ts` supports Nodemailer SMTP (Brevo/Resend SMTP), but lacks a provider abstraction (`brevo.provider.ts` / `resend.provider.ts` via HTTP API). |
| Frontend Auth Screens (`AuthPages.tsx`) | Partially implemented | Login, Email OTP, Forgot/Reset, and Accept Invite are wired. Missing: Student self-registration screen, 6-digit segmented OTP input with paste/auto-focus, resend countdown, and prod-safe copy (currently mentions `localhost:8025` / `localhost:4000`). |
| Admin User Onboarding / Bulk CSV (`INVITED`) | Missing | `acceptInvite` endpoint exists, but Admin route/UI to create `INVITED` users or parse CSV (`import_batches`) is not implemented yet. |
| Student Self-Registration (`PENDING` approval) | Missing | `001_identity.sql` `institution_memberships.status` does not allow `'PENDING'` yet; public signup & admin approval routes do not exist. |
| Separate `JWT_REFRESH_SECRET` & `OTP_HMAC_SECRET` | Missing | Refresh tokens are random opaque tokens (SHA-256 hashed); OTP HMAC currently derives key from `JWT_ACCESS_SECRET` instead of dedicated `OTP_HMAC_SECRET`. |

## Security Observations
1. **No account enumeration:** `/otp/request`, `/forgot-password`, and `/login` return uniform responses and constant-time dummy Argon2id checks on unknown emails.
2. **DB-authoritative roles:** Suspended users or revoked roles take effect immediately on the next request.
3. **Rate limiting (`rateLimit.ts`):** Uses in-memory `express-rate-limit` (resets on restart; not shared across multiple instances without a Redis store).
4. **Cross-origin cookies:** `sameSite: 'lax'` requires either same-origin `/api/*` rewrite (e.g., on Render) or `sameSite: 'none'; secure: true` if frontend and backend are on separate origins.
