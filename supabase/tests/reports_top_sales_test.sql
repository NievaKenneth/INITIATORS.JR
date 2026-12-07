BEGIN;

CREATE FUNCTION pg_temp.assert_true(
    p_test_name TEXT,
    p_condition BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
AS $test$
BEGIN
    IF COALESCE(p_condition, FALSE) THEN
        RAISE NOTICE 'PASS: %', p_test_name;
    ELSE
        RAISE EXCEPTION 'FAIL: %', p_test_name;
    END IF;
END;
$test$;

CREATE FUNCTION pg_temp.next_test_custno()
RETURNS TEXT
LANGUAGE plpgsql
AS $test$
DECLARE
    v_custno TEXT;
BEGIN
    LOOP
        v_custno :=
            'T' || pg_catalog.upper(
                pg_catalog.substr(
                    pg_catalog.replace(pg_catalog.gen_random_uuid()::TEXT, '-', ''),
                    1,
                    4
                )
            );
        EXIT WHEN NOT EXISTS (
            SELECT 1
            FROM public.customer AS customer
            WHERE customer.custno = v_custno
        );
    END LOOP;

    RETURN v_custno;
END;
$test$;

CREATE FUNCTION pg_temp.next_test_empno()
RETURNS TEXT
LANGUAGE plpgsql
AS $test$
DECLARE
    v_empno TEXT;
BEGIN
    LOOP
        v_empno := pg_catalog.lpad(
            pg_catalog.floor(pg_catalog.random() * 100000)::INTEGER::TEXT,
            5,
            '0'
        );
        EXIT WHEN NOT EXISTS (
            SELECT 1
            FROM public.employee AS employee
            WHERE employee.empno = v_empno
        );
    END LOOP;

    RETURN v_empno;
END;
$test$;

CREATE FUNCTION pg_temp.next_test_prodcode()
RETURNS TEXT
LANGUAGE plpgsql
AS $test$
DECLARE
    v_prodcode TEXT;
BEGIN
    LOOP
        v_prodcode := pg_catalog.upper(
            pg_catalog.substr(
                pg_catalog.replace(pg_catalog.gen_random_uuid()::TEXT, '-', ''),
                1,
                6
            )
        );
        EXIT WHEN NOT EXISTS (
            SELECT 1
            FROM public.product AS product
            WHERE product.prodcode = v_prodcode
        );
    END LOOP;

    RETURN v_prodcode;
END;
$test$;

CREATE FUNCTION pg_temp.next_test_transno()
RETURNS TEXT
LANGUAGE plpgsql
AS $test$
DECLARE
    v_transno TEXT;
BEGIN
    LOOP
        v_transno := 'TR' || pg_catalog.lpad(
            pg_catalog.floor(pg_catalog.random() * 1000000)::INTEGER::TEXT,
            6,
            '0'
        );
        EXIT WHEN NOT EXISTS (
            SELECT 1
            FROM public.sales AS sale
            WHERE sale.transno = v_transno
        );
    END LOOP;

    RETURN v_transno;
END;
$test$;

DO $test$
DECLARE
    v_custno_a TEXT := pg_temp.next_test_custno();
    v_custno_b TEXT := pg_temp.next_test_custno();
    v_empno TEXT := pg_temp.next_test_empno();
    v_prodcode_a TEXT := pg_temp.next_test_prodcode();
    v_prodcode_b TEXT := pg_temp.next_test_prodcode();
    v_sale_old TEXT := pg_temp.next_test_transno();
    v_sale_a_one TEXT := pg_temp.next_test_transno();
    v_sale_a_two TEXT := pg_temp.next_test_transno();
    v_sale_b TEXT := pg_temp.next_test_transno();
    v_sale_deleted TEXT := pg_temp.next_test_transno();
    v_function_name TEXT;
    v_function_oid OID;
    v_customer_order TEXT[];
    v_customer_totals NUMERIC[];
    v_customer_counts BIGINT[];
    v_product_order TEXT[];
    v_product_quantities NUMERIC[];
    v_product_totals NUMERIC[];
    v_sales_order TEXT[];
    v_sales_totals NUMERIC[];
    v_row_count BIGINT;
    v_total NUMERIC;
BEGIN
    PERFORM pg_catalog.set_config('app.username', 'Reports Test', TRUE);

    INSERT INTO public.customer (custno, custname, payterm)
    VALUES
        (v_custno_a, 'Report Customer A', 'COD'),
        (v_custno_b, 'Report Customer B', 'COD');

    INSERT INTO public.employee (
        empno,
        lastname,
        firstname,
        gender,
        hiredate
    )
    VALUES (v_empno, 'Report', 'Sales', 'F', DATE '2000-01-01');

    INSERT INTO public.product (prodcode, description, unit)
    VALUES
        (v_prodcode_a, 'Report Product A', 'ea'),
        (v_prodcode_b, 'Report Product B', 'ea');

    INSERT INTO public.pricehist (effdate, prodcode, unitprice)
    VALUES
        (DATE '2022-01-01', v_prodcode_a, 10.00),
        (DATE '2022-01-12', v_prodcode_a, 20.00),
        (DATE '2022-01-01', v_prodcode_b, 5.00);

    INSERT INTO public.sales (transno, salesdate, custno, empno)
    VALUES
        (v_sale_old, DATE '2022-01-09', v_custno_a, v_empno),
        (v_sale_a_one, DATE '2022-01-10', v_custno_a, v_empno),
        (v_sale_a_two, DATE '2022-01-15', v_custno_a, v_empno),
        (v_sale_b, DATE '2022-01-12', v_custno_b, v_empno),
        (v_sale_deleted, DATE '2022-01-12', v_custno_b, v_empno);

    INSERT INTO public.salesdetail (transno, prodcode, quantity)
    VALUES
        (v_sale_old, v_prodcode_b, 20),
        (v_sale_a_one, v_prodcode_a, 2),
        (v_sale_a_one, v_prodcode_b, 100),
        (v_sale_a_two, v_prodcode_a, 1),
        (v_sale_b, v_prodcode_b, 3),
        (v_sale_deleted, v_prodcode_a, 100);

    UPDATE public.salesdetail
       SET is_deleted = TRUE
     WHERE transno = v_sale_a_one
       AND prodcode = v_prodcode_b;

    UPDATE public.salesdetail
       SET is_deleted = TRUE
     WHERE transno = v_sale_deleted;

    UPDATE public.sales
       SET is_deleted = TRUE
     WHERE transno = v_sale_deleted;

    FOREACH v_function_name IN ARRAY ARRAY[
        'public.fn_report_top_customers(date,date,integer)',
        'public.fn_report_top_products(date,date,integer)',
        'public.fn_report_top_sales(date,date,integer)'
    ]
    LOOP
        v_function_oid := pg_catalog.to_regprocedure(v_function_name)::OID;
        PERFORM pg_temp.assert_true(
            v_function_name || ' exists and service_role can execute it',
            v_function_oid IS NOT NULL
            AND pg_catalog.has_function_privilege(
                'service_role'::NAME,
                v_function_oid,
                'EXECUTE'
            )
        );
        PERFORM pg_temp.assert_true(
            v_function_name || ' cannot be executed by anon',
            NOT pg_catalog.has_function_privilege(
                'anon'::NAME,
                v_function_oid,
                'EXECUTE'
            )
        );
        PERFORM pg_temp.assert_true(
            v_function_name || ' cannot be executed by authenticated',
            NOT pg_catalog.has_function_privilege(
                'authenticated'::NAME,
                v_function_oid,
                'EXECUTE'
            )
        );
        PERFORM pg_temp.assert_true(
            v_function_name || ' has no PUBLIC execute grant',
            NOT EXISTS (
                SELECT 1
                FROM pg_catalog.pg_proc AS proc
                CROSS JOIN LATERAL pg_catalog.aclexplode(
                    COALESCE(
                        proc.proacl,
                        pg_catalog.acldefault('f', proc.proowner)
                    )
                ) AS acl
                WHERE proc.oid = v_function_oid
                  AND acl.grantee = 0
                  AND acl.privilege_type = 'EXECUTE'
            )
        );
    END LOOP;

    SELECT
        pg_catalog.array_agg(result.custno ORDER BY result.ordinality),
        pg_catalog.array_agg(result.total_sales ORDER BY result.ordinality),
        pg_catalog.array_agg(result.transaction_count ORDER BY result.ordinality)
    INTO v_customer_order, v_customer_totals, v_customer_counts
    FROM public.fn_report_top_customers(
        DATE '2022-01-10',
        DATE '2022-01-15',
        10
    ) WITH ORDINALITY AS result(
        custno,
        custname,
        transaction_count,
        total_sales,
        ordinality
    );

    PERFORM pg_temp.assert_true(
        'Top Customers applies the inclusive date range, excludes deleted sales, and orders by total',
        v_customer_order = ARRAY[v_custno_a, v_custno_b]
        AND v_customer_totals = ARRAY[40.00, 15.00]::NUMERIC[]
        AND v_customer_counts = ARRAY[2, 1]::BIGINT[]
    );

    SELECT
        pg_catalog.array_agg(result.prodcode ORDER BY result.ordinality),
        pg_catalog.array_agg(result.total_quantity ORDER BY result.ordinality),
        pg_catalog.array_agg(result.total_sales ORDER BY result.ordinality)
    INTO v_product_order, v_product_quantities, v_product_totals
    FROM public.fn_report_top_products(
        DATE '2022-01-10',
        DATE '2022-01-15',
        10
    ) WITH ORDINALITY AS result(
        prodcode,
        description,
        transaction_count,
        total_quantity,
        total_sales,
        ordinality
    );

    PERFORM pg_temp.assert_true(
        'Top Products uses sale-date prices, active lines and sales, date range, and amount ordering',
        v_product_order = ARRAY[v_prodcode_a, v_prodcode_b]
        AND v_product_quantities = ARRAY[3.00, 3.00]::NUMERIC[]
        AND v_product_totals = ARRAY[40.00, 15.00]::NUMERIC[]
    );

    SELECT
        pg_catalog.array_agg(result.transno ORDER BY result.ordinality),
        pg_catalog.array_agg(result.sales_total ORDER BY result.ordinality)
    INTO v_sales_order, v_sales_totals
    FROM public.fn_report_top_sales(
        DATE '2022-01-10',
        DATE '2022-01-15',
        10
    ) WITH ORDINALITY AS result(
        transno,
        salesdate,
        custno,
        custname,
        empno,
        employee_name,
        sales_total,
        ordinality
    );

    PERFORM pg_temp.assert_true(
        'Top Sales applies the inclusive date range, excludes deleted sales, and orders by total then transaction number',
        v_sales_order = ARRAY[
            LEAST(v_sale_a_one, v_sale_a_two),
            GREATEST(v_sale_a_one, v_sale_a_two),
            v_sale_b
        ]
        AND v_sales_totals = ARRAY[20.00, 20.00, 15.00]::NUMERIC[]
    );

    SELECT pg_catalog.count(*)
    INTO v_row_count
    FROM public.fn_report_top_customers(
        DATE '2022-01-10',
        DATE '2022-01-15',
        1
    );
    PERFORM pg_temp.assert_true(
        'Top Customers limits results to Top N',
        v_row_count = 1
    );

    SELECT pg_catalog.count(*)
    INTO v_row_count
    FROM public.fn_report_top_products(
        DATE '2022-01-10',
        DATE '2022-01-15',
        1
    );
    PERFORM pg_temp.assert_true(
        'Top Products limits results to Top N',
        v_row_count = 1
    );

    SELECT pg_catalog.count(*)
    INTO v_row_count
    FROM public.fn_report_top_sales(
        DATE '2022-01-10',
        DATE '2022-01-15',
        2
    );
    PERFORM pg_temp.assert_true(
        'Top Sales limits results to Top N',
        v_row_count = 2
    );

    SELECT pg_catalog.sum(result.total_sales)
    INTO v_total
    FROM public.fn_report_top_customers(
        NULL,
        DATE '2022-01-15',
        100
    ) AS result
    WHERE result.custno IN (v_custno_a, v_custno_b);
    PERFORM pg_temp.assert_true(
        'Blank From date leaves the range unbounded',
        v_total = 155.00
    );

    SELECT pg_catalog.count(*)
    INTO v_row_count
    FROM public.fn_report_top_customers(
        DATE '2099-01-01',
        DATE '2099-12-31',
        10
    );
    PERFORM pg_temp.assert_true(
        'Top Customers returns no rows for an empty period',
        v_row_count = 0
    );

    SELECT pg_catalog.count(*)
    INTO v_row_count
    FROM public.fn_report_top_products(
        DATE '2099-01-01',
        DATE '2099-12-31',
        10
    );
    PERFORM pg_temp.assert_true(
        'Top Products returns no rows for an empty period',
        v_row_count = 0
    );

    SELECT pg_catalog.count(*)
    INTO v_row_count
    FROM public.fn_report_top_sales(
        DATE '2099-01-01',
        DATE '2099-12-31',
        10
    );
    PERFORM pg_temp.assert_true(
        'Top Sales returns no rows for an empty period',
        v_row_count = 0
    );

    SELECT pg_catalog.count(*)
    INTO v_row_count
    FROM public.fn_report_top_sales(
        DATE '2022-01-15',
        DATE '2022-01-10',
        10
    );
    PERFORM pg_temp.assert_true(
        'Top Sales returns no rows for an inverted date range',
        v_row_count = 0
    );

    SELECT pg_catalog.count(*)
    INTO v_row_count
    FROM public.fn_report_top_sales(
        DATE '2022-01-10',
        DATE '2022-01-15',
        101
    );
    PERFORM pg_temp.assert_true(
        'Top Sales rejects a Top N value above 100',
        v_row_count = 0
    );
END;
$test$;

ROLLBACK;
