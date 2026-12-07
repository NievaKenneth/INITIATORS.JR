BEGIN;

CREATE OR REPLACE VIEW public.v_sales_payment_balance AS
WITH payment_totals AS (
    SELECT
        payment.transno,
        COUNT(*)::INTEGER AS payment_count,
        COALESCE(SUM(payment.amount), 0)::NUMERIC(14,2) AS total_paid
    FROM public.payment_active AS payment
    GROUP BY payment.transno
)
SELECT
    sale.transno,
    sale.salesdate,
    sale.custno,
    customer.custname,
    sale.empno,
    totals.sales_total,
    COALESCE(payment_totals.payment_count, 0)::INTEGER AS payment_count,
    COALESCE(payment_totals.total_paid, 0)::NUMERIC(14,2) AS total_paid,
    (
        totals.sales_total - COALESCE(payment_totals.total_paid, 0)
    )::NUMERIC(14,2) AS balance,
    CASE
        WHEN COALESCE(payment_totals.total_paid, 0) = 0 THEN 'Unpaid'
        WHEN COALESCE(payment_totals.total_paid, 0) < totals.sales_total
            THEN 'Partially Paid'
        WHEN COALESCE(payment_totals.total_paid, 0) = totals.sales_total
            THEN 'Paid'
        ELSE 'Overpaid'
    END AS payment_status
FROM public.sales_active AS sale
JOIN public.customer_active AS customer
    ON customer.custno = sale.custno
JOIN public.v_sales_totals AS totals
    ON totals.transno = sale.transno
LEFT JOIN payment_totals
    ON payment_totals.transno = sale.transno;

CREATE OR REPLACE VIEW public.v_customer_sales_payment_balance AS
SELECT
    customer.custno,
    customer.custname,
    COALESCE(SUM(sale_balance.sales_total), 0)::NUMERIC(14,2) AS total_sales,
    COALESCE(SUM(sale_balance.total_paid), 0)::NUMERIC(14,2) AS total_paid,
    COALESCE(SUM(sale_balance.balance), 0)::NUMERIC(14,2) AS balance
FROM public.customer_active AS customer
LEFT JOIN public.v_sales_payment_balance AS sale_balance
    ON sale_balance.custno = customer.custno
GROUP BY customer.custno, customer.custname;

REVOKE ALL ON TABLE
    public.v_sales_payment_balance,
    public.v_customer_sales_payment_balance
FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE
    public.v_sales_payment_balance,
    public.v_customer_sales_payment_balance
TO service_role;

COMMIT;
