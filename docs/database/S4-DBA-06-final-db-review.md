# S4-DBA-06 — Final Database Review

## Scope

This review records the database migration inventory, the safe migration verification workflow, and the existing backup/restore procedure for the HOPE Inc. ERP Supabase database.

## Migration inventory

The repository contains the following SQL migrations under `supabase/migrations/`:

1. `20261124061800_hope_base_schema_and_seed.sql`
2. `20261124061900_user_management_permissions.sql`
3. `20261124062000_password_reset_tokens.sql`
4. `20261124062100_seed_roles_modules_rights.sql`
5. `20261125111000_add_must_change_password_to_app_user.sql`
6. `20261125120000_rights_dialog_and_audit.sql`
7. `20261201171000_customer_mutation_audit_rpc.sql`
8. `20261204095700_product_mutation_audit_rpc.sql`
9. `20261205110000_product_soft_delete_restore_rpc.sql`
10. `20261205110100_product_price_mutation_audit_rpc.sql`
11. `20261206140000_department_mutation_audit_rpc.sql`
12. `20261206142000_job_mutation_audit_rpc.sql`
13. `20261206144000_employee_mutation_audit_rpc.sql`
14. `20261206150000_employee_lifecycle_rpc.sql`
15. `20261206151000_job_history_mutation_audit_rpc.sql`
16. `20261207174000_sales_add_rpc.sql`
17. `20261207180000_sales_detail_rpc.sql`

The migration directory also contains a `.gitkeep` placeholder. The SQL files are the version-controlled migration history; their presence alone does not prove that a clean rebuild or the current hosted database has been verified.

## Safe migration review

The repository's `supabase/README.md` documents the Supabase CLI workflow. From the project root, after installing dependencies and authenticating/linking the intended Supabase project:

```bash
npm install
npm run db:status
npm run db:dry-run
```

Review the migration status and dry-run output before applying anything. If migrations are pending, obtain team approval before running:

```bash
npm run db:push
```

Do not run `supabase db reset` against the shared/production project. A clean rebuild should be rehearsed only against a disposable local or staging database, using the project's complete migration history.

## Backup and restore

The existing Sprint 3 backup helper is retained and reused:

- `database/backup/S3-DBA-06-backup-restore.md`
- `database/backup/S3-DBA-06-backup-restore.sh`

It uses PostgreSQL custom-format `pg_dump` backups and validates the archive with `pg_restore --list`. Restore is intended only for an empty disposable/local/staging database. Never commit backup files, connection strings, passwords, or service-role keys.

Follow the existing backup guide for the exact commands and prerequisites. A successful archive check and a successful restore rehearsal must be recorded as separate pieces of evidence. The helper does not back up Supabase project settings, Edge Functions, or Storage objects.

## Existing database verification artifacts

- `database/verification/S3-DBA-06-index-review.sql` — read-only index and table-statistics review.
- `database/queries/S4-DBA-01-sales-totals-line-amounts.sql` — sales line amounts and totals.
- `database/queries/S4-DBA-02-payment-balance-view.sql` — sales payment balance.
- `database/queries/S4-DBA-03-report-queries.sql` — report views and functions.
- `database/queries/S4-DBA-04-audit-log-filters.sql` — filtered audit log query.
- `database/queries/S4-DBA-05-verify-sales-delete-rules.sql` — sales delete-protection checks.

Sprint 4 verification recorded by the DB Admin:
- Sales totals: all returned transactions had priced lines and calculated totals.
- Payment balance: the view correctly reported the supplied overpayment example.
- Report queries: all seven report objects were exercised and their returned results reviewed.
- Audit log filters: default and filtered results were reviewed.
- Sales delete protection: both soft-delete child checks and the hard-delete check returned PASS.

## Final execution checklist

The following environment-dependent steps must be completed and their actual output recorded before claiming a full operational rebuild/backup rehearsal:

- [ ] Run `npm run db:status` against the intended Supabase project and save the output.
- [ ] Run `npm run db:dry-run`; review the output and confirm whether migrations are pending.
- [ ] Rehearse a clean migration rebuild on a disposable local/staging database (not production).
- [ ] Create a timestamped backup using the existing helper in a trusted environment.
- [ ] Confirm the backup archive with `pg_restore --list`.
- [ ] Restore the backup to an empty disposable/local/staging database.
- [ ] Compare key schema objects and row counts between source and restored target.
- [ ] Record dates, environment (without secrets), command outcomes, and any issues here or in the PR.

## Verification status

This document inventories the checked-in migration and backup assets and describes the safe execution procedure. It does not claim that a live migration rebuild, production backup, or restore rehearsal has been executed. Those actions require access to the team's Supabase environment and a trusted machine with the PostgreSQL client tools.