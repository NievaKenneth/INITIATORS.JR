-- S3-DBA-04
-- Verify that active child records block soft-deletion of employee,
-- department, and job parent records.
--
-- This is a verification script only. The test updates run inside a
-- transaction that is rolled back at the end, so no test soft-deletes persist.

-- 1. Confirm the expected BEFORE UPDATE triggers are installed and enabled.
SELECT
    table_name = c.relname AS table_name,
    t.tgname AS trigger_name,
    CASE t.tgenabled
        WHEN 'O' THEN 'enabled'
        WHEN 'D' THEN 'disabled'
        WHEN 'R' THEN 'replica'
        WHEN 'A' THEN 'always'
    END AS trigger_status,
    pg_get_triggerdef(t.oid) AS trigger_definition
FROM pg_trigger AS t
JOIN pg_class AS c
    ON c.oid = t.tgrelid
JOIN pg_namespace AS n
    ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('employee', 'department', 'job')
  AND t.tgname IN (
      'employee_bu_check',
      'department_bu_check',
      'job_bu_check'
  )
  AND NOT t.tgisinternal
ORDER BY c.relname;

-- 2. Show whether each parent type currently has an active child record
--    available for a safe behavior test.
SELECT
    'employee' AS parent_table,
    count(*) AS eligible_parent_rows
FROM public.employee AS e
WHERE NOT e.is_deleted
  AND (
      EXISTS (
          SELECT 1 FROM public.jobhistory AS h
          WHERE h.empno = e.empno AND NOT h.is_deleted
      )
      OR EXISTS (
          SELECT 1 FROM public.sales AS s
          WHERE s.empno = e.empno AND NOT s.is_deleted
      )
  )
UNION ALL
SELECT
    'department',
    count(*)
FROM public.department AS d
WHERE NOT d.is_deleted
  AND EXISTS (
      SELECT 1 FROM public.jobhistory AS h
      WHERE h.deptcode = d.deptcode AND NOT h.is_deleted
  )
UNION ALL
SELECT
    'job',
    count(*)
FROM public.job AS j
WHERE NOT j.is_deleted
  AND EXISTS (
      SELECT 1 FROM public.jobhistory AS h
      WHERE h.jobcode = j.jobcode AND NOT h.is_deleted
  );

-- 3. Attempt one soft-delete per parent type when an active child exists.
--    Each expected trigger exception is caught and reported as PASS.
--    If an update is not blocked, the script raises a test failure.
BEGIN;

DO $$
DECLARE
    v_empno public.employee.empno%TYPE;
    v_deptcode public.department.deptcode%TYPE;
    v_jobcode public.job.jobcode%TYPE;
    v_error TEXT;
BEGIN
    -- Employee: an active jobhistory or sales row must block deletion.
    SELECT e.empno
      INTO v_empno
      FROM public.employee AS e
     WHERE NOT e.is_deleted
       AND (
           EXISTS (
               SELECT 1 FROM public.jobhistory AS h
               WHERE h.empno = e.empno AND NOT h.is_deleted
           )
           OR EXISTS (
               SELECT 1 FROM public.sales AS s
               WHERE s.empno = e.empno AND NOT s.is_deleted
           )
       )
     ORDER BY e.empno
     LIMIT 1;

    IF v_empno IS NULL THEN
        RAISE NOTICE 'SKIP employee test: no active employee with active child records was found.';
    ELSE
        BEGIN
            UPDATE public.employee
               SET is_deleted = TRUE
             WHERE empno = v_empno;

            RAISE EXCEPTION 'TEST FAILED: employee soft-delete was not blocked.';
        EXCEPTION WHEN raise_exception THEN
            GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
            IF v_error LIKE 'Cannot delete employee row:%' THEN
                RAISE NOTICE 'PASS employee test: active child record blocked soft-delete.';
            ELSE
                RAISE;
            END IF;
        END;
    END IF;

    -- Department: an active jobhistory row must block deletion.
    SELECT d.deptcode
      INTO v_deptcode
      FROM public.department AS d
     WHERE NOT d.is_deleted
       AND EXISTS (
           SELECT 1 FROM public.jobhistory AS h
           WHERE h.deptcode = d.deptcode AND NOT h.is_deleted
       )
     ORDER BY d.deptcode
     LIMIT 1;

    IF v_deptcode IS NULL THEN
        RAISE NOTICE 'SKIP department test: no active department with active jobhistory was found.';
    ELSE
        BEGIN
            UPDATE public.department
               SET is_deleted = TRUE
             WHERE deptcode = v_deptcode;

            RAISE EXCEPTION 'TEST FAILED: department soft-delete was not blocked.';
        EXCEPTION WHEN raise_exception THEN
            GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
            IF v_error LIKE 'Cannot delete department row:%' THEN
                RAISE NOTICE 'PASS department test: active child record blocked soft-delete.';
            ELSE
                RAISE;
            END IF;
        END;
    END IF;

    -- Job: an active jobhistory row must block deletion.
    SELECT j.jobcode
      INTO v_jobcode
      FROM public.job AS j
     WHERE NOT j.is_deleted
       AND EXISTS (
           SELECT 1 FROM public.jobhistory AS h
           WHERE h.jobcode = j.jobcode AND NOT h.is_deleted
       )
     ORDER BY j.jobcode
     LIMIT 1;

    IF v_jobcode IS NULL THEN
        RAISE NOTICE 'SKIP job test: no active job with active jobhistory was found.';
    ELSE
        BEGIN
            UPDATE public.job
               SET is_deleted = TRUE
             WHERE jobcode = v_jobcode;

            RAISE EXCEPTION 'TEST FAILED: job soft-delete was not blocked.';
        EXCEPTION WHEN raise_exception THEN
            GET STACKED DIAGNOSTICS v_error = MESSAGE_TEXT;
            IF v_error LIKE 'Cannot delete job row:%' THEN
                RAISE NOTICE 'PASS job test: active child record blocked soft-delete.';
            ELSE
                RAISE;
            END IF;
        END;
    END IF;
END;
$$;

-- Always discard the test updates.
ROLLBACK;
