#!/usr/bin/env bash
# S3-DBA-06: PostgreSQL backup and restore helper.
# Requires PostgreSQL client tools: pg_dump and pg_restore.
# Never place database passwords in this file or commit connection strings.

set -Eeuo pipefail
umask 077

usage() {
  cat <<'USAGE'
Usage:
  ./S3-DBA-06-backup-restore.sh backup
  ./S3-DBA-06-backup-restore.sh restore <backup-file>

Backup:
  Set DATABASE_URL to the source PostgreSQL connection URI.

Restore:
  Set RESTORE_DATABASE_URL to an EMPTY local/staging PostgreSQL database.
  The script does not drop objects or use pg_restore --clean.
USAGE
}

command -v pg_dump >/dev/null 2>&1 || {
  echo "ERROR: pg_dump was not found. Install PostgreSQL client tools." >&2
  exit 1
}
command -v pg_restore >/dev/null 2>&1 || {
  echo "ERROR: pg_restore was not found. Install PostgreSQL client tools." >&2
  exit 1
}

action="${1:-}"
case "$action" in
  backup)
    : "${DATABASE_URL:?Set DATABASE_URL to the source database connection URI}"
    backup_dir="${BACKUP_DIR:-./backups}"
    mkdir -p "$backup_dir"
    backup_file="$backup_dir/hope_erp_$(date +%Y%m%d_%H%M%S).dump"

    echo "Creating PostgreSQL custom-format backup..."
    pg_dump --format=custom --no-owner --no-acl \
      --file "$backup_file" "$DATABASE_URL"

    echo "Checking backup archive..."
    pg_restore --list "$backup_file" >/dev/null
    echo "Backup created and archive check passed: $backup_file"
    ;;

  restore)
    : "${RESTORE_DATABASE_URL:?Set RESTORE_DATABASE_URL to an EMPTY restore target}"
    backup_file="${2:-}"
    if [[ -z "$backup_file" || ! -f "$backup_file" ]]; then
      echo "ERROR: Provide an existing backup file." >&2
      usage
      exit 2
    fi

    echo "Target must be an EMPTY disposable/local/staging database."
    echo "This operation imports objects and data from: $backup_file"
    read -r -p 'Type RESTORE to continue: ' confirmation
    if [[ "$confirmation" != "RESTORE" ]]; then
      echo "Restore cancelled."
      exit 1
    fi

    pg_restore --exit-on-error --no-owner --no-acl \
      --dbname "$RESTORE_DATABASE_URL" "$backup_file"
    echo "Restore command completed. Validate the restored database before use."
    ;;

  *)
    usage
    exit 2
    ;;
esac
