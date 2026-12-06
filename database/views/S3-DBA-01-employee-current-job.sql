-- S3-DBA-01
-- Employee Current Job and Department
-- The current job is the latest job history record
-- with an effective date that is not in the future.

CREATE OR REPLACE VIEW v_employee_current_job AS
SELECT
    e.empno,
    e.firstname,
    e.lastname,
    e.hiredate,
    e.sepdate,
    current_history.jobcode,
    j.jobdesc,
    current_history.deptcode,
    d.deptname,
    current_history.salary,
    current_history.effdate AS effective_date
FROM employee AS e
LEFT JOIN LATERAL (
    SELECT
        h.jobcode,
        h.deptcode,
        h.salary,
        h.effdate
    FROM jobhistory AS h
    WHERE h.empno = e.empno
      AND h.effdate <= CURRENT_DATE
      AND h.is_deleted = FALSE
    ORDER BY h.effdate DESC, h.jobcode DESC
    LIMIT 1
) AS current_history ON TRUE
LEFT JOIN job AS j
    ON j.jobcode = current_history.jobcode
   AND j.is_deleted = FALSE
LEFT JOIN department AS d
    ON d.deptcode = current_history.deptcode
   AND d.is_deleted = FALSE
WHERE e.is_deleted = FALSE;

-- Verify the view
SELECT *
FROM v_employee_current_job
ORDER BY empno;
