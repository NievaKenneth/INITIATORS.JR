-- S3-DBA-02
-- Job History Validation: prevent duplicate active effective dates
--
-- The original primary key (empno, jobcode, effdate) still allows
-- one employee to have different job codes with the same effective date.
-- This partial unique index enforces one active history row per employee/date.
--
-- Soft-deleted rows are excluded. Restoring a row will fail if another
-- active row already exists for the same employee and effective date.

-- Pre-check existing active data so any conflicts are reported clearly.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM jobhistory
        WHERE is_deleted = FALSE
        GROUP BY empno, effdate
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Cannot add job history validation: duplicate active effective dates already exist for an employee.';
    END IF;
END;
$$;

-- Enforce one active job history record per employee and effective date.
CREATE UNIQUE INDEX IF NOT EXISTS uq_jobhistory_empno_effdate_active
    ON jobhistory (empno, effdate)
    WHERE is_deleted = FALSE;

-- Verification: this query should return no rows.
SELECT
    empno,
    effdate,
    COUNT(*) AS active_record_count
FROM jobhistory
WHERE is_deleted = FALSE
GROUP BY empno, effdate
HAVING COUNT(*) > 1
ORDER BY empno, effdate;

-- Confirm that the validation index exists.
SELECT
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'jobhistory'
  AND indexname = 'uq_jobhistory_empno_effdate_active';
