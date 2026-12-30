# Backup & Restore Procedure

## Daily Backups
- **Managed (Supabase):** Enable automated daily backups + Point-in-Time Recovery (PITR) on production tier.
- **Self-managed / Off-site (`database/scripts/backup_pg.ps1`):** Uses `pg_dump --format=custom` with 14-day retention. Point `$env:DATABASE_URL` to the direct connection (`?sslmode=require`).

## Restore Verification (Required Before Production)
A backup file alone does not prove recoverability. Test quarterly in a **non-production** staging database:
1. Create a fresh staging database (`campusx_restore_test`).
2. Restore the dump:
   ```powershell
   pg_restore --clean --if-exists --no-owner -d "<STAGING_DATABASE_URL>" campusx_backup.dump
   ```
3. Re-run `database/scripts/setup_app_role.sql` if needed and verify row counts on `institutions`, `users`, `institution_memberships`, `audit_logs`, and `file_assets`.
4. Run `database/tests/smoke_test.sql` against the restored staging DB to confirm RLS policies and triggers work as expected.
