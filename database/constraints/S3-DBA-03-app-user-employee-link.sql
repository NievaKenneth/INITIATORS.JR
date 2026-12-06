-- S3-DBA-03
-- Link application users to employee records.
--
-- app_user is created by the user-management migration and does not
-- originally contain empno. Keep the relationship optional so accounts
-- that are not tied to an employee can still exist.

BEGIN;

-- Add the employee reference column using the same type as employee.empno.
ALTER TABLE public.app_user
    ADD COLUMN IF NOT EXISTS empno VARCHAR(5);

-- Stop before adding the foreign key if existing values do not match
-- an employee record. NULL values are allowed.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.app_user AS app
        LEFT JOIN public.employee AS employee
          ON employee.empno = app.empno
        WHERE app.empno IS NOT NULL
          AND employee.empno IS NULL
    ) THEN
        RAISE EXCEPTION
            'Cannot link app_user.empno: one or more values do not match employee.empno. Review the orphan check query before retrying.';
    END IF;
END;
$$;

-- Add the foreign key only when it is not already present.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'app_user_empno_fkey'
          AND conrelid = 'public.app_user'::regclass
    ) THEN
        ALTER TABLE public.app_user
            ADD CONSTRAINT app_user_empno_fkey
            FOREIGN KEY (empno)
            REFERENCES public.employee(empno)
            ON UPDATE CASCADE
            ON DELETE RESTRICT
            NOT VALID;
    END IF;
END;
$$;

-- Validate existing rows after the constraint has been created.
ALTER TABLE public.app_user
    VALIDATE CONSTRAINT app_user_empno_fkey;

-- Support lookups and joins from an employee number to its app account(s).
CREATE INDEX IF NOT EXISTS idx_app_user_empno
    ON public.app_user (empno)
    WHERE empno IS NOT NULL;

COMMIT;

-- Verification: should return the foreign-key definition.
SELECT
    tc.constraint_name,
    tc.table_name,
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
   AND tc.constraint_schema = kcu.constraint_schema
JOIN information_schema.constraint_column_usage AS ccu
    ON tc.constraint_name = ccu.constraint_name
   AND tc.constraint_schema = ccu.constraint_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.constraint_schema = 'public'
  AND tc.table_name = 'app_user'
  AND tc.constraint_name = 'app_user_empno_fkey';

-- Verification: should return no rows.
SELECT
    app.user_id,
    app.empno
FROM public.app_user AS app
LEFT JOIN public.employee AS employee
  ON employee.empno = app.empno
WHERE app.empno IS NOT NULL
  AND employee.empno IS NULL;

-- Review which application accounts are currently linked to employees.
SELECT
    app.user_id,
    app.email,
    app.empno,
    employee.firstname,
    employee.lastname
FROM public.app_user AS app
LEFT JOIN public.employee AS employee
  ON employee.empno = app.empno
ORDER BY app.email;
