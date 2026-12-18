# Yalla backup and recovery

The weekly workflow exports `public` and `auth` with PostgreSQL 16 `pg_dump`. It checks the dump footer, gzip stream and decrypted bytes before it uploads an encrypted artifact. Missing secrets or a failed step stop the job. A successful job verifies an artifact, not that Yalla can be recovered. The current workflow retention is 90 days; the owner must approve or change that setting before storing real customer data.

The export does not include Supabase Storage objects, bucket configuration and policies in the `storage` schema, platform-managed roles/grants, Auth provider settings, extensions outside the selected schemas, cron jobs outside those schemas, or external secrets. `supabase/backups/snapshot.sql` copies selected tables inside the source database; it is not a portable backup. Document separate recovery paths for these dependencies. Keep backup access restricted: the database export may contain Auth records, app settings, personal information and operational identifiers.

## Owner setup

- Keep `SUPABASE_DB_URL` and a strong, single-line `BACKUP_PASSPHRASE` in authorized GitHub Actions secrets. Use an approved database connection over TLS. Verify that PostgreSQL client 16 supports the project’s server version before enabling the workflow. Rotate or update the workflow client when the server is upgraded.
- Save the passphrase in a separate approved vault with a second authorized custodian. Keep old versions for retained artifacts. Restrict who can change the workflow and who can retrieve exported data. Do not share passphrases, connection strings or backup files with Claude or in a ticket.
- Choose retention, backup frequency, recovery point objective and recovery time objective. Track job failure notices, missing runs, last successful recovery and a named incident owner. Design a separate private object inventory and export process for provider documents before the marketplace pilot.

## Restore drill — isolated target only

1. Prepare a disposable staging environment. Disable mail, SMS, Auth redirects, real public routes, scheduled jobs and all notification egress. Use synthetic data where possible. For any approved production data drill, restrict access, audit access, and define deletion after the drill. Never test against a populated or live target.
2. In a private shell, retrieve the encrypted artifact and the matching passphrase. Decrypt and check gzip integrity. Inspect the dump's object manifest and dependencies without publishing contents. Use restricted temporary files and remove them afterward.
3. Have the database maintainer choose the restore method for the target. Managed Supabase environments create their own `auth` objects, roles and extensions. Do not blindly feed the plain dump into a new project; use an approved platform-aware restore or an isolated compatible PostgreSQL rehearsal. Fail on SQL errors. Restore required Storage objects, bucket definitions and platform settings separately.
4. Compare `public.schema_migrations`, required routines, RLS and grants with the expected ledger and staging tests. Check sample app records, Auth sign-in and redirects, team access, booking lifecycle and provider attachment access. Keep notifier providers replaced with a sandbox or mock. Do not enable SOS routing during recovery verification.
5. Record the backup's timestamp, key version, duration, checks, recovered ranges, gaps and named approver. Repeat after a server upgrade, security architecture change or new backup mechanism. Mark recovery ready only when the owner has accepted an actual restore drill.
