-- 012_rls_complete.sql
-- Completes PostgreSQL Row-Level Security (RLS) across remaining tenant-owned tables,
-- enforces security_invoker on views, and creates a non-superuser app role (campusx_app)
-- that cannot bypass RLS.

-- 1. Enable RLS on the remaining tenant-owned tables with NOT NULL institution_id.
-- (Global/pre-login tables — users, roles, institutions, membership_roles, otp_codes,
--  refresh_sessions, email_outbox, schema_migrations — remain backend-managed.)
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['institution_memberships', 'institution_settings']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%1$I ON %1$I
       USING (current_app_institution_id() IS NULL OR institution_id = current_app_institution_id())
       WITH CHECK (current_app_institution_id() IS NULL OR institution_id = current_app_institution_id())',
      tbl
    );
  END LOOP;
END $$;

-- 2. Ensure views execute with the caller's permissions so RLS applies through views too.
ALTER VIEW v_attendance_summary SET (security_invoker = true);
ALTER VIEW v_events SET (security_invoker = true);

-- 3. Create a dedicated non-superuser, non-bypassrls role for application connections.
-- Kept NOLOGIN in migrations so no password is ever hardcoded in Git.
-- In local/prod setup:
--   ALTER ROLE campusx_app LOGIN PASSWORD '<strong-random-password>';
-- and point DATABASE_URL at campusx_app.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'campusx_app') THEN
    CREATE ROLE campusx_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  ELSE
    ALTER ROLE campusx_app NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO campusx_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO campusx_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO campusx_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO campusx_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO campusx_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO campusx_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO campusx_app;
