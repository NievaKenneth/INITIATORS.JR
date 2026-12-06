-- S3-DBA-05: HR demo data
-- Adds clearly synthetic employee and job-history examples for HR screens.
-- Uses existing department/job lookup rows from the base HopeDB seed.
-- Safe to re-run: existing employee and job-history keys are left unchanged.

BEGIN;

-- Demo employees (D9001-D9004 are reserved for this seed).
INSERT INTO public.employee
    (empno, lastname, firstname, gender, birthdate, hiredate, sepdate)
VALUES
    ('D9001', 'Cruz',  'Elena',  'F', DATE '1992-04-18', DATE '2024-01-15', NULL),
    ('D9002', 'Reyes', 'Marco',  'M', DATE '1990-09-07', DATE '2024-03-04', NULL),
    ('D9003', 'Lim',   'Sofia',  'F', DATE '1988-12-22', DATE '2023-06-12', DATE '2025-12-31'),
    ('D9004', 'Tan',   'Daniel', 'M', DATE '1995-02-11', DATE '2025-02-10', NULL)
ON CONFLICT (empno) DO NOTHING;

-- Job history examples: current roles, promotions, and one separated employee.
-- Department and job codes reference lookup rows already present in HopeDB.
INSERT INTO public.jobhistory
    (empno, jobcode, effdate, salary, deptcode)
VALUES
    ('D9001', 'HRS', DATE '2024-01-15', 42000.00, 'HRD'),
    ('D9001', 'MGR', DATE '2025-07-01', 56000.00, 'HRD'),
    ('D9002', 'PR1', DATE '2024-03-04', 48000.00, 'IT'),
    ('D9002', 'PR2', DATE '2025-05-01', 54000.00, 'IT'),
    ('D9003', 'ACCT', DATE '2023-06-12', 50000.00, 'ACT'),
    ('D9004', 'CLK1', DATE '2025-02-10', 34000.00, 'PAY')
ON CONFLICT DO NOTHING;

COMMIT;

-- Verification: expect 4 demo employees and 6 demo job-history rows.
SELECT
    e.empno,
    e.firstname,
    e.lastname,
    e.hiredate,
    e.sepdate,
    COUNT(h.effdate) AS job_history_rows
FROM public.employee AS e
LEFT JOIN public.jobhistory AS h
    ON h.empno = e.empno
   AND NOT h.is_deleted
WHERE e.empno IN ('D9001', 'D9002', 'D9003', 'D9004')
  AND NOT e.is_deleted
GROUP BY e.empno, e.firstname, e.lastname, e.hiredate, e.sepdate
ORDER BY e.empno;

SELECT
    h.empno,
    h.effdate,
    j.jobdesc,
    d.deptname,
    h.salary
FROM public.jobhistory AS h
JOIN public.job AS j
    ON j.jobcode = h.jobcode
   AND NOT j.is_deleted
JOIN public.department AS d
    ON d.deptcode = h.deptcode
   AND NOT d.is_deleted
WHERE h.empno IN ('D9001', 'D9002', 'D9003', 'D9004')
  AND NOT h.is_deleted
ORDER BY h.empno, h.effdate;
