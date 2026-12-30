# Supabase Integration Directory

- `database/migrations/001_identity.sql` through `012_rls_complete.sql` are **checksum-locked** by `database/scripts/run.mjs`.
- Do **not** blindly run `supabase db reset` against an existing database.
- When adopting an existing PostgreSQL database into Supabase:
  1. Run `supabase db pull` (or dump schema baseline) into `supabase/migrations/` and reconcile `supabase_migrations.schema_migrations` before pushing new migrations (`013+`).
  2. Run `database/scripts/setup_app_role.sql` so the Express backend connects as the non-superuser `campusx_app` role (`?sslmode=require`), preserving RLS enforcement.
