-- setup_app_role.sql (MANUAL DBA / OPS SCRIPT — DO NOT put passwords in migrations)
-- Creates a dedicated least-privilege, non-owner runtime role (campusx_app) so that
-- PostgreSQL Row-Level Security (RLS) is actively enforced on backend queries.
--
-- Usage (replace <STRONG_PASSWORD> locally; never commit real passwords):
--   psql "$DATABASE_URL" -v app_password='<STRONG_PASSWORD>' -f database/scripts/setup_app_role.sql
--
-- Then set DATABASE_APP_URL=postgres://campusx_app:<STRONG_PASSWORD>@127.0.0.1:5432/campusx in .env

\if :{?app_password}
\else
  \echo 'ERROR: Pass -v app_password=<STRONG_PASSWORD>'
  \quit 1
\endif

SELECT CASE
  WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'campusx_app')
    THEN format('ALTER ROLE campusx_app LOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L', :'app_password')
  ELSE format('CREATE ROLE campusx_app LOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD %L', :'app_password')
END \gexec

GRANT USAGE ON SCHEMA public TO campusx_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO campusx_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO campusx_app;

-- audit_logs is append-only for the runtime role
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE audit_logs FROM campusx_app;
-- schema_migrations is managed only by the migration owner role
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE schema_migrations FROM campusx_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO campusx_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON ALL SEQUENCES TO campusx_app;
