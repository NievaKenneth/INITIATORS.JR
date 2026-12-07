CREATE OR REPLACE VIEW public.v_sales_line_amounts AS
SELECT
    sale.transno,
    sale.salesdate,
    detail.prodcode,
    detail.quantity,
    price.unitprice,
    (detail.quantity * price.unitprice)::NUMERIC(14,2) AS line_amount
FROM public.sales_active AS sale
JOIN public.salesdetail_active AS detail
    ON detail.transno = sale.transno
LEFT JOIN LATERAL (
    SELECT history.unitprice
    FROM public.pricehist_active AS history
    WHERE history.prodcode = detail.prodcode
      AND history.effdate <= sale.salesdate
    ORDER BY history.effdate DESC
    LIMIT 1
) AS price ON TRUE;

CREATE OR REPLACE VIEW public.v_sales_totals AS
SELECT
    sale.transno,
    sale.salesdate,
    sale.custno,
    sale.empno,
    COUNT(line.prodcode)::INTEGER AS line_count,
    COUNT(line.line_amount)::INTEGER AS priced_line_count,
    (COUNT(line.prodcode) - COUNT(line.line_amount))::INTEGER
        AS unpriced_line_count,
    COALESCE(SUM(line.line_amount), 0)::NUMERIC(14,2) AS sales_total
FROM public.sales_active AS sale
LEFT JOIN public.v_sales_line_amounts AS line
    ON line.transno = sale.transno
GROUP BY sale.transno, sale.salesdate, sale.custno, sale.empno;

CREATE OR REPLACE FUNCTION public.fn_report_top_customers(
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
AS $function$
    SELECT
        customer.custno,
        customer.custname,
        COUNT(totals.transno) AS transaction_count,
        COALESCE(SUM(totals.sales_total), 0)::NUMERIC(14,2) AS total_sales
    FROM public.v_sales_totals AS totals
    JOIN public.customer_active AS customer
        ON customer.custno = totals.custno
    WHERE p_top_n BETWEEN 1 AND 100
      AND (p_from_date IS NULL OR p_to_date IS NULL OR p_from_date <= p_to_date)
      AND (p_from_date IS NULL OR totals.salesdate >= p_from_date)
      AND (p_to_date IS NULL OR totals.salesdate <= p_to_date)
    GROUP BY customer.custno, customer.custname
    ORDER BY total_sales DESC, customer.custno
    LIMIT p_top_n;
$function$;

CREATE OR REPLACE FUNCTION public.fn_report_top_products(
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
AS $function$
    SELECT
        product.prodcode,
        product.description,
        COUNT(DISTINCT line.transno) AS transaction_count,
        COALESCE(SUM(line.quantity), 0)::NUMERIC(14,2) AS total_quantity,
        COALESCE(SUM(line.line_amount), 0)::NUMERIC(14,2) AS total_sales
    FROM public.v_sales_line_amounts AS line
    JOIN public.sales_active AS sale
        ON sale.transno = line.transno
    JOIN public.product_active AS product
        ON product.prodcode = line.prodcode
    WHERE p_top_n BETWEEN 1 AND 100
      AND (p_from_date IS NULL OR p_to_date IS NULL OR p_from_date <= p_to_date)
      AND (p_from_date IS NULL OR sale.salesdate >= p_from_date)
      AND (p_to_date IS NULL OR sale.salesdate <= p_to_date)
    GROUP BY product.prodcode, product.description
    ORDER BY total_sales DESC, product.prodcode
    LIMIT p_top_n;
$function$;

CREATE OR REPLACE FUNCTION public.fn_report_top_sales(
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
AS $function$
    SELECT
        totals.transno,
        totals.salesdate,
        totals.custno,
        customer.custname,
        totals.empno,
        concat_ws(' ', employee.firstname, employee.lastname) AS employee_name,
        totals.sales_total
    FROM public.v_sales_totals AS totals
    JOIN public.customer_active AS customer
        ON customer.custno = totals.custno
    JOIN public.employee_active AS employee
        ON employee.empno = totals.empno
    WHERE p_top_n BETWEEN 1 AND 100
      AND (p_from_date IS NULL OR p_to_date IS NULL OR p_from_date <= p_to_date)
      AND (p_from_date IS NULL OR totals.salesdate >= p_from_date)
      AND (p_to_date IS NULL OR totals.salesdate <= p_to_date)
    ORDER BY totals.sales_total DESC, totals.transno
    LIMIT p_top_n;
$function$;

REVOKE ALL ON TABLE
    public.v_sales_line_amounts,
    public.v_sales_totals
FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE
    public.v_sales_line_amounts,
    public.v_sales_totals
TO service_role;

REVOKE ALL ON FUNCTION
    public.fn_report_top_customers(DATE, DATE, INTEGER)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION
    public.fn_report_top_products(DATE, DATE, INTEGER)
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION
    public.fn_report_top_sales(DATE, DATE, INTEGER)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.fn_report_top_customers(DATE, DATE, INTEGER)
TO service_role;
GRANT EXECUTE ON FUNCTION
    public.fn_report_top_products(DATE, DATE, INTEGER)
TO service_role;
GRANT EXECUTE ON FUNCTION
    public.fn_report_top_sales(DATE, DATE, INTEGER)
TO service_role;
