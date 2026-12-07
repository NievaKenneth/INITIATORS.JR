-- S4-DBA-03: Report queries
-- Issue: #199
--
-- Prerequisites:
--   * Run the database schema and audit/soft-delete setup.
--   * Merge and run S4-DBA-01 to create v_sales_line_amounts and v_sales_totals.
--   * Run S4-DBA-02 to create v_sales_payment_balance (not directly required below).
--
-- The four views provide the non-parameterized reports. The three SQL
-- functions accept a date range and Top N value for the ranking reports.
-- All source tables are read through their *_active views.

-- 1. Product Master List
-- Shows each active product and its latest active price effective today.
CREATE OR REPLACE VIEW v_report_product_master_list AS
SELECT
    p.prodcode,
    p.description,
    p.unit,
    ph.unitprice AS current_price,
    ph.effdate AS price_effective_date
FROM product_active AS p
LEFT JOIN LATERAL (
    SELECT
        h.unitprice,
        h.effdate
    FROM pricehist_active AS h
    WHERE h.prodcode = p.prodcode
      AND h.effdate <= CURRENT_DATE
    ORDER BY h.effdate DESC
    LIMIT 1
) AS ph ON TRUE;

-- 2. Active Employees
-- "Active" means the employee has no separation date and is not soft-deleted.
CREATE OR REPLACE VIEW v_report_active_employees AS
SELECT
    e.empno,
    e.lastname,
    e.firstname,
    e.gender,
    e.birthdate,
    e.hiredate,
    e.sepdate
FROM employee_active AS e
WHERE e.sepdate IS NULL;

-- 3. All Employees
-- Includes separated employees, but excludes soft-deleted employee records.
CREATE OR REPLACE VIEW v_report_all_employees AS
SELECT
    e.empno,
    e.lastname,
    e.firstname,
    e.gender,
    e.birthdate,
    e.hiredate,
    e.sepdate
FROM employee_active AS e;

-- 4. Employee Job History
-- Returns each active job-history assignment with its job and department names.
CREATE OR REPLACE VIEW v_report_employee_job_history AS
SELECT
    jh.empno,
    e.lastname,
    e.firstname,
    jh.jobcode,
    j.jobdesc,
    jh.deptcode,
    d.deptname,
    jh.effdate,
    jh.salary
FROM jobhistory_active AS jh
JOIN employee_active AS e
    ON e.empno = jh.empno
JOIN job_active AS j
    ON j.jobcode = jh.jobcode
LEFT JOIN department_active AS d
    ON d.deptcode = jh.deptcode;

-- 5. Top Customers
-- Ranks customers by total sales within the inclusive date range.
CREATE OR REPLACE FUNCTION fn_report_top_customers(
    p_from_date DATE,
    p_to_date DATE,
    p_top_n INTEGER
)
RETURNS TABLE (
    custno VARCHAR(5),
    custname VARCHAR(20),
    transaction_count BIGINT,
    total_sales NUMERIC(14,2)
)
LANGUAGE SQL
STABLE
AS $$
    SELECT
        c.custno,
        c.custname,
        COUNT(st.transno) AS transaction_count,
        COALESCE(SUM(st.sales_total), 0)::NUMERIC(14,2) AS total_sales
    FROM v_sales_totals AS st
    JOIN customer_active AS c
        ON c.custno = st.custno
    WHERE p_from_date IS NOT NULL
      AND p_to_date IS NOT NULL
      AND p_from_date <= p_to_date
      AND p_top_n > 0
      AND st.salesdate BETWEEN p_from_date AND p_to_date
    GROUP BY c.custno, c.custname
    ORDER BY total_sales DESC, c.custno
    LIMIT p_top_n;
$$;

-- 6. Top Products
-- Ranks products by sales amount and also reports total quantity sold.
CREATE OR REPLACE FUNCTION fn_report_top_products(
    p_from_date DATE,
    p_to_date DATE,
    p_top_n INTEGER
)
RETURNS TABLE (
    prodcode VARCHAR(6),
    description VARCHAR(30),
    transaction_count BIGINT,
    total_quantity NUMERIC(14,2),
    total_sales NUMERIC(14,2)
)
LANGUAGE SQL
STABLE
AS $$
    SELECT
        p.prodcode,
        p.description,
        COUNT(DISTINCT l.transno) AS transaction_count,
        COALESCE(SUM(l.quantity), 0)::NUMERIC(14,2) AS total_quantity,
        COALESCE(SUM(l.line_amount), 0)::NUMERIC(14,2) AS total_sales
    FROM v_sales_line_amounts AS l
    JOIN sales_active AS s
        ON s.transno = l.transno
    JOIN product_active AS p
        ON p.prodcode = l.prodcode
    WHERE p_from_date IS NOT NULL
      AND p_to_date IS NOT NULL
      AND p_from_date <= p_to_date
      AND p_top_n > 0
      AND s.salesdate BETWEEN p_from_date AND p_to_date
    GROUP BY p.prodcode, p.description
    ORDER BY total_sales DESC, p.prodcode
    LIMIT p_top_n;
$$;

-- 7. Top Sales
-- Ranks individual sales transactions by their computed sales total.
CREATE OR REPLACE FUNCTION fn_report_top_sales(
    p_from_date DATE,
    p_to_date DATE,
    p_top_n INTEGER
)
RETURNS TABLE (
    transno VARCHAR(8),
    salesdate DATE,
    custno VARCHAR(5),
    custname VARCHAR(20),
    empno VARCHAR(5),
    employee_name TEXT,
    sales_total NUMERIC(14,2)
)
LANGUAGE SQL
STABLE
AS $$
    SELECT
        st.transno,
        st.salesdate,
        st.custno,
        c.custname,
        st.empno,
        concat_ws(' ', e.firstname, e.lastname) AS employee_name,
        st.sales_total
    FROM v_sales_totals AS st
    JOIN customer_active AS c
        ON c.custno = st.custno
    JOIN employee_active AS e
        ON e.empno = st.empno
    WHERE p_from_date IS NOT NULL
      AND p_to_date IS NOT NULL
      AND p_from_date <= p_to_date
      AND p_top_n > 0
      AND st.salesdate BETWEEN p_from_date AND p_to_date
    ORDER BY st.sales_total DESC, st.transno
    LIMIT p_top_n;
$$;

-- ============================================================
-- VERIFICATION QUERIES
-- ============================================================

-- Verify 1: Product Master List
SELECT *
FROM v_report_product_master_list
ORDER BY prodcode;

-- Verify 2: Active Employees
SELECT *
FROM v_report_active_employees
ORDER BY empno;

-- Verify 3: All Employees (includes separated employees)
SELECT *
FROM v_report_all_employees
ORDER BY empno;

-- Verify 4: Employee Job History
SELECT *
FROM v_report_employee_job_history
ORDER BY empno, effdate, jobcode;

-- Verify 5: Top Customers (sample date range and Top 10)
SELECT *
FROM fn_report_top_customers(DATE '2010-01-01', DATE '2012-12-31', 10);

-- Verify 6: Top Products (sample date range and Top 10)
SELECT *
FROM fn_report_top_products(DATE '2010-01-01', DATE '2012-12-31', 10);

-- Verify 7: Top Sales (sample date range and Top 10)
SELECT *
FROM fn_report_top_sales(DATE '2010-01-01', DATE '2012-12-31', 10);

-- Optional: Retrieve one employee's job history by employee number.
-- Replace '00055' with the employee number selected in the report screen.
SELECT *
FROM v_report_employee_job_history
WHERE empno = '00055'
ORDER BY effdate;
