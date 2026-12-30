# Production Database Setup (Supabase PostgreSQL)

1. **Create Supabase Project:** Choose PostgreSQL 16 in the nearest region.
2. **Apply Migrations (Direct Connection as `postgres`):**
   - Point `DATABASE_URL` temporarily to the Supabase Direct Connection (`db.<ref>.supabase.co:5432`, `?sslmode=require`).
   - Run `cd database && npm install && npm run setup && npm run test:db`.
   - Confirm `smoke_test.sql` passes all RLS and constraint checks.
3. **Enable Least-Privilege `campusx_app` Role:**
   - Run `database/scripts/setup_app_role.sql` with a strong generated password (never committed to Git).
   - Verify `campusx_app` has `NOSUPERUSER NOBYPASSRLS`.
4. **Configure Runtime `DATABASE_URL` (Pooler):**
   - Point backend `DATABASE_URL` to Supabase Pooler using `campusx_app` and `?sslmode=require`.
5. **Health Check:** Verify `GET /api/health` returns `{ "status": "ok" }`.
