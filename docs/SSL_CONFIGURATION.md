# SSL / TLS Configuration

1. **PostgreSQL (Supabase):**
   - Always append `?sslmode=require` (or `verify-full` with Supabase CA cert) to `DATABASE_URL`.
   - Enforce SSL in Supabase **Database → Network & SSL** settings.
2. **SMTP (Brevo / Resend):**
   - Brevo SMTP: `SMTP_PORT=587`, `SMTP_SECURE=false` (upgrades via STARTTLS).
   - Resend SMTP: `SMTP_PORT=465`, `SMTP_SECURE=true` (implicit TLS), or use `SMTP_PROVIDER=resend` (HTTPS API).
3. **HTTP / Cookies (Render):**
   - Serve both Frontend and Backend over HTTPS.
   - `auth.controller.ts` sets `secure: env.NODE_ENV === 'production'` on `cx_refresh`.
   - `app.ts` enables `app.set('trust proxy', 1)` in production so `req.ip` and rate limiters work behind Render's TLS proxy.
