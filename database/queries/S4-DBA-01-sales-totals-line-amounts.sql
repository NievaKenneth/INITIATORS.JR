-- S4-DBA-01: Sales totals and line amounts
-- Run after the database schema and audit/soft-delete setup.
-- Uses the existing active views so deleted sales, details, and price history
-- are excluded from the calculations.
--
-- Unit price is taken from the latest price-history row effective on or
-- before the sale date. salesDetail does not store the unit price.

CREATE OR REPLACE VIEW v_sales_line_amounts AS
SELECT
    s.transno,
    s.salesdate,
    sd.prodcode,
    sd.quantity,
    ph.unitprice,
    (sd.quantity * ph.unitprice)::NUMERIC(14,2) AS line_amount
FROM sales_active AS s
JOIN salesdetail_active AS sd
    ON sd.transno = s.transno
LEFT JOIN LATERAL (
    SELECT p.unitprice
    FROM pricehist_active AS p
    WHERE p.prodcode = sd.prodcode
      AND p.effdate <= s.salesdate
    ORDER BY p.effdate DESC
    LIMIT 1
) AS ph ON TRUE;

CREATE OR REPLACE VIEW v_sales_totals AS
SELECT
    s.transno,
    s.salesdate,
    s.custno,
    s.empno,
    COUNT(l.prodcode)::INTEGER AS line_count,
    COUNT(l.line_amount)::INTEGER AS priced_line_count,
    (COUNT(l.prodcode) - COUNT(l.line_amount))::INTEGER AS unpriced_line_count,
    COALESCE(SUM(l.line_amount), 0)::NUMERIC(14,2) AS sales_total
FROM sales_active AS s
LEFT JOIN v_sales_line_amounts AS l
    ON l.transno = s.transno
GROUP BY
    s.transno,
    s.salesdate,
    s.custno,
    s.empno;

-- Verification: inspect calculated line amounts.
SELECT *
FROM v_sales_line_amounts
ORDER BY transno, prodcode;

-- Verification: inspect totals for every active transaction.
SELECT *
FROM v_sales_totals
ORDER BY transno;

-- Verification: any rows returned here need a price-history review.
SELECT *
FROM v_sales_line_amounts
WHERE unitprice IS NULL
ORDER BY transno, prodcode;
