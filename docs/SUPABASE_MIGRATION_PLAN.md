# CampusX Supabase PostgreSQL Migration Plan

## Goal
Use **Supabase Managed PostgreSQL** as the database layer while keeping the existing **Express 5 + TypeScript** backend as the primary API (preserving Argon2id, custom JWT + refresh cookies, `campusx_app` role, and institution-based RLS).

## Compatibility Analysis
1. **Extensions (`001_identity.sql`):** Uses `pgcrypto` and `citext` — both are supported on Supabase PostgreSQL 15/16+.
2. **Locked Migrations (`001`–`012`):** Checksum-locked by `database/scripts/run.mjs` (`schema_migrations` table). **Never modify `001`–`012`.** Add new changes as `013_...sql`, `014_...sql`, etc.
3. **RLS & `current_app_institution_id()`:** Uses `NULLIF(current_setting('app.current_institution_id', true), '')::uuid`. `withTenantTransaction()` uses transaction-local `set_config(..., true)`, which is compatible with Supabase **Session mode** and **Transaction mode** poolers (when kept inside `BEGIN...COMMIT`).
4. **Least-Privilege Role (`campusx_app`):** Supabase's default `postgres` role has `BYPASSRLS` / superuser-like privileges. In production, run `database/scripts/setup_app_role.sql` to enable `LOGIN` on `campusx_app` and point `DATABASE_URL` to `campusx_app` with `?sslmode=require`.
5. **Views:** `v_attendance_summary` and `v_events` use `security_invoker = true` (set in `012_rls_complete.sql`), ensuring RLS applies when queried by `campusx_app`.

## Safe Migration & Synchronization Strategy
- **Do not** blindly run `supabase db reset` on an existing/production database.
- **Directory structure:** Initialize `supabase/config.toml` and `supabase/migrations/` synced with `database/migrations/` (preserving exact SQL order and checksums for `001`–`012`, plus new `013+`).
- **Connection split:**
  - **Migrations / Admin setup:** Direct connection (`db.<ref>.supabase.co:5432`) as `postgres` with `?sslmode=require`.
  - **Runtime API:** Connection pooler (`pooler.supabase.com`) as `campusx_app` with `?sslmode=require`.
- **CI/CD Guardrails:** Run `database/tests/smoke_test.sql` and `backend` integration tests against a staging Supabase/Postgres branch before promoting PRs to `main`.
