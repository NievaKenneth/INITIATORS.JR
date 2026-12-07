-- S4-DBA-01: Sales totals and line amounts
-- Run this after the database schema and audit/soft-delete script have been applied.
-- Uses the existing *_active views so soft-deleted records are excluded.
--
-- salesDetail has quantity and prodCode, but no stored unit price.
-- Unit price is taken from the latest priceHist row effective on or before
-- the sale date.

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


-- Verification 1: inspect calculated line amounts.
SELECT
    transno,
    salesdate,
    prodcode,
    quantity,
    unitprice,
    line_amount
FROM v_sales_line_amounts
ORDER BY transno, prodcode;


-- Verification 2: inspect the total for each sale.
-- unpriced_line_count should be 0 for every transaction.
SELECT
    transno,
    salesdate,
    custno,
    empno,
    line_count,
    priced_line_count,
    unpriced_line_count,
    sales_total
FROM v_sales_totals
ORDER BY transno;


-- Verification 3: show only transactions with a product line
-- that has no price effective on the sale date.
SELECT *
FROM v_sales_totals
WHERE unpriced_line_count > 0
ORDER BY transno;
