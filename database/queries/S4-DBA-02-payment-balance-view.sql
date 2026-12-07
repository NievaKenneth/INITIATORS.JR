-- S4-DBA-02: Payment balance view
-- Run after S4-DBA-01 has been merged and its v_sales_totals view
-- has been created in Supabase, and after the audit/soft-delete setup.
--
-- PAYMENT columns from the source schema:
-- orNo, payDate, amount, transno.
-- The active views exclude soft-deleted records.

CREATE OR REPLACE VIEW v_sales_payment_balance AS
WITH payment_totals AS (
    SELECT
        p.transno,
        COUNT(*)::INTEGER AS payment_count,
        COALESCE(SUM(p.amount), 0)::NUMERIC(14,2) AS total_paid
    FROM payment_active AS p
    GROUP BY p.transno
)
SELECT
    s.transno,
    s.salesdate,
    s.custno,
    c.custname,
    s.empno,
    st.sales_total,
    COALESCE(pt.payment_count, 0)::INTEGER AS payment_count,
    COALESCE(pt.total_paid, 0)::NUMERIC(14,2) AS total_paid,
    (st.sales_total - COALESCE(pt.total_paid, 0))::NUMERIC(14,2) AS balance,
    CASE
        WHEN COALESCE(pt.total_paid, 0) = 0 THEN 'Unpaid'
        WHEN COALESCE(pt.total_paid, 0) < st.sales_total THEN 'Partially Paid'
        WHEN COALESCE(pt.total_paid, 0) = st.sales_total THEN 'Paid'
        ELSE 'Overpaid'
    END AS payment_status
FROM sales_active AS s
JOIN customer_active AS c
    ON c.custno = s.custno
JOIN v_sales_totals AS st
    ON st.transno = s.transno
LEFT JOIN payment_totals AS pt
    ON pt.transno = s.transno;

-- Verification 1: transaction balance summary.
SELECT *
FROM v_sales_payment_balance
ORDER BY transno;

-- Verification 2: payment records included in the calculation.
SELECT
    transno,
    COUNT(*)::INTEGER AS payment_count,
    COALESCE(SUM(amount), 0)::NUMERIC(14,2) AS total_paid
FROM payment_active
GROUP BY transno
ORDER BY transno;

-- Verification 3: review any overpaid transactions.
SELECT *
FROM v_sales_payment_balance
WHERE payment_status = 'Overpaid'
ORDER BY transno;
