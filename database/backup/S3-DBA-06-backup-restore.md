# S3-DBA-06 — Index Review and PostgreSQL Backup/Restore

## Scope

This task provides a read-only index review for the ERP's main tables and a PostgreSQL custom-format backup/restore helper. The review intentionally does not add speculative indexes. Existing Sprint 2 findings showed that index changes should be based on actual query workload and table size, not assumptions.

## Index review

Run `database/verification/S3-DBA-06-index-review.sql` in the Supabase SQL Editor.

It returns:

1. Existing index definitions for the main ERP tables.
2. Index usage counters (`idx_scan`, `idx_tup_read`, and `idx_tup_fetch`) and index sizes.
3. Estimated live/dead row counts and table sizes.
4. The Sprint 3 indexes `uq_jobhistory_empno_effdate_active` and `idx_app_user_empno`, when present.
5. A non-executing query plan for the current employee-job view lookup.

### Index decision

- PostgreSQL primary keys already create unique indexes.
- Sprint 3 added a partial unique index on `jobhistory(empno, effdate)` for active rows to enforce the effective-date rule.
- Sprint 3 added a partial index on `app_user(empno)` for non-null employee links.
- Do not add more indexes unless the returned workload and query plan show a repeated lookup/filter/sort that benefits from one. Every extra index consumes storage and adds write overhead.
- Index usage counters are cumulative only since the last statistics reset. A zero scan count by itself is not a reason to drop an index.

Record the actual Supabase output in the PR before claiming that live index inventory or performance has been verified.

## Backup and restore helper

File: `database/backup/S3-DBA-06-backup-restore.sh`

### Requirements

- PostgreSQL client tools (`pg_dump` and `pg_restore`).
- A database connection URI from the Supabase project's database connection settings.
- Use a protected local machine or trusted environment for backup files. Do not commit backups, passwords, or connection URIs.
- For a hosted Supabase project, use the connection option recommended for your network (direct connection or session pooler). Ensure the URI includes the required SSL mode, commonly `sslmode=require`.

### Create a backup

In Bash, Git Bash, WSL, or macOS Terminal:

```bash
chmod +x database/backup/S3-DBA-06-backup-restore.sh
export DATABASE_URL='postgresql://...'
./database/backup/S3-DBA-06-backup-restore.sh backup
unset DATABASE_URL
```

Replace the example URI locally with the actual connection URI. Do not paste it into GitHub, chat, or the script. The script writes a timestamped custom-format dump under `./backups/`, applies restrictive file permissions, and checks that PostgreSQL can read the archive.

### Restore to a disposable database

Restore only to a new/empty local or staging PostgreSQL database—not directly over the production Supabase database.

```bash
export RESTORE_DATABASE_URL='postgresql://...'
./database/backup/S3-DBA-06-backup-restore.sh restore ./backups/hope_erp_YYYYMMDD_HHMMSS.dump
unset RESTORE_DATABASE_URL
```

The script asks for the word `RESTORE` before importing. It uses `pg_restore --exit-on-error --no-owner --no-acl` and does not use `--clean` or drop existing objects. A failed restore stops at the first reported error; inspect the target before retrying.

### Validate a backup or restore

Check the archive listing:

```bash
pg_restore --list ./backups/hope_erp_YYYYMMDD_HHMMSS.dump
```

After restoring to the disposable target, connect to it and compare important schema objects and row counts (for example, `employee`, `jobhistory`, `department`, and `job`) with the source.

### Supabase-specific notes

This helper backs up/restores PostgreSQL database contents. It does not back up Supabase project settings, Edge Functions, external files, or Storage object contents. Supabase-managed services may require their own export/backup procedures. Keep platform-managed backups enabled where available and follow Supabase's current guidance for production recovery. A successful local/staging restore is a rehearsal, not proof that a production disaster-recovery plan is complete.

## Safety

- The index review SQL is read-only.
- The backup action reads the source database and creates a local dump file.
- The restore action writes to the explicitly supplied target database; use an empty disposable target only.
- No credentials, database dumps, or real customer data belong in this repository.

## Verification status

- [ ] Run the index review SQL in Supabase and capture its output.
- [ ] Create a backup using the helper in a trusted environment.
- [ ] Verify the dump archive with `pg_restore --list`.
- [ ] Restore to an empty disposable/local PostgreSQL database and compare key table counts.
- [ ] Record the actual results before marking the task fully verified.
