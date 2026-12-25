-- setup_app_role.sql
-- Run ONCE as a PostgreSQL superuser/owner in production to enable LOGIN on campusx_app.
-- Never commit a real password to Git — replace <STRONG_RANDOM_PASSWORD> before running.

ALTER ROLE campusx_app LOGIN PASSWORD '<STRONG_RANDOM_PASSWORD>';

-- Verify RLS cannot be bypassed by campusx_app (both must be false):
SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'campusx_app';
