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

CREATE FUNCTION pg_temp.next_test_orno()
RETURNS TEXT
LANGUAGE plpgsql
AS $test$
DECLARE
    v_orno TEXT;
BEGIN
    LOOP
        v_orno := 'OR' || pg_catalog.lpad(
            pg_catalog.floor(pg_catalog.random() * 1000000)::INTEGER::TEXT,
            6,
            '0'
        );
        EXIT WHEN NOT EXISTS (
            SELECT 1
            FROM public.payment AS payment
            WHERE payment.orno = v_orno
        );
    END LOOP;

    RETURN v_orno;
END;
$test$;

DO $test$
DECLARE
    v_custno_a TEXT := pg_temp.next_test_custno();
    v_custno_b TEXT := pg_temp.next_test_custno();
    v_empno TEXT := pg_temp.next_test_empno();
    v_prodcode_a TEXT := pg_temp.next_test_prodcode();
    v_prodcode_b TEXT := pg_temp.next_test_prodcode();
    v_sale_paid TEXT := pg_temp.next_test_transno();
    v_sale_overpaid TEXT := pg_temp.next_test_transno();
    v_sale_unpaid TEXT := pg_temp.next_test_transno();
    v_sale_no_lines TEXT := pg_temp.next_test_transno();
    v_sale_deleted TEXT := pg_temp.next_test_transno();
    v_payment_paid TEXT := pg_temp.next_test_orno();
    v_payment_deleted TEXT := pg_temp.next_test_orno();
    v_payment_overpaid TEXT := pg_temp.next_test_orno();
    v_payment_sale_deleted TEXT := pg_temp.next_test_orno();
    v_view_name TEXT;
    v_view_oid OID;
    v_sales_total NUMERIC;
    v_total_paid NUMERIC;
    v_balance NUMERIC;
    v_payment_count INTEGER;
    v_payment_status TEXT;
    v_customer_sales_total NUMERIC;
    v_customer_total_paid NUMERIC;
    v_customer_balance NUMERIC;
    v_row_count BIGINT;
BEGIN
    PERFORM pg_catalog.set_config('app.username', 'Balance Test', TRUE);

    INSERT INTO public.customer (custno, custname, payterm)
    VALUES
        (v_custno_a, 'Balance Customer A', 'COD'),
        (v_custno_b, 'Balance Customer B', 'COD');

    INSERT INTO public.employee (
        empno,
        lastname,
        firstname,
        gender,
        hiredate
    )
    VALUES (v_empno, 'Balance', 'Sales', 'F', DATE '2000-01-01');

    INSERT INTO public.product (prodcode, description, unit)
    VALUES
        (v_prodcode_a, 'Balance Product A', 'ea'),
        (v_prodcode_b, 'Balance Product B', 'ea');

    INSERT INTO public.pricehist (effdate, prodcode, unitprice)
    VALUES
        (DATE '2023-01-01', v_prodcode_a, 10.00),
        (DATE '2023-02-03', v_prodcode_a, 20.00),
        (DATE '2023-01-01', v_prodcode_b, 5.00);

    INSERT INTO public.sales (transno, salesdate, custno, empno)
    VALUES
        (v_sale_paid, DATE '2023-02-01', v_custno_a, v_empno),
        (v_sale_overpaid, DATE '2023-02-05', v_custno_a, v_empno),
        (v_sale_unpaid, DATE '2023-02-06', v_custno_a, v_empno),
        (v_sale_no_lines, DATE '2023-02-07', v_custno_a, v_empno),
        (v_sale_deleted, DATE '2023-02-08', v_custno_b, v_empno);

    INSERT INTO public.salesdetail (transno, prodcode, quantity)
    VALUES
        (v_sale_paid, v_prodcode_a, 2),
        (v_sale_paid, v_prodcode_b, 20),
        (v_sale_overpaid, v_prodcode_a, 1),
        (v_sale_unpaid, v_prodcode_b, 2),
        (v_sale_deleted, v_prodcode_a, 100);

    INSERT INTO public.payment (orno, paydate, amount, transno)
    VALUES
        (v_payment_paid, DATE '2023-01-31', 5.00, v_sale_paid),
        (v_payment_deleted, DATE '2023-02-01', 500.00, v_sale_paid),
        (v_payment_overpaid, DATE '2023-02-04', 30.00, v_sale_overpaid),
        (v_payment_sale_deleted, DATE '2023-02-07', 1000.00, v_sale_deleted);

    UPDATE public.salesdetail
       SET is_deleted = TRUE
     WHERE transno = v_sale_paid
       AND prodcode = v_prodcode_b;

    UPDATE public.payment
       SET is_deleted = TRUE
     WHERE orno IN (v_payment_deleted, v_payment_sale_deleted);

    UPDATE public.salesdetail
       SET is_deleted = TRUE
     WHERE transno = v_sale_deleted;

    UPDATE public.sales
       SET is_deleted = TRUE
     WHERE transno = v_sale_deleted;

    FOREACH v_view_name IN ARRAY ARRAY[
        'public.v_sales_payment_balance',
        'public.v_customer_sales_payment_balance'
    ]
    LOOP
        v_view_oid := pg_catalog.to_regclass(v_view_name)::OID;
        PERFORM pg_temp.assert_true(
            v_view_name || ' exists and service_role can select it',
            v_view_oid IS NOT NULL
            AND pg_catalog.has_table_privilege(
                'service_role'::NAME,
                v_view_oid,
                'SELECT'
            )
        );
        PERFORM pg_temp.assert_true(
            v_view_name || ' cannot be selected by anon',
            NOT pg_catalog.has_table_privilege(
                'anon'::NAME,
                v_view_oid,
                'SELECT'
            )
        );
        PERFORM pg_temp.assert_true(
            v_view_name || ' cannot be selected by authenticated',
            NOT pg_catalog.has_table_privilege(
                'authenticated'::NAME,
                v_view_oid,
                'SELECT'
            )
        );
        PERFORM pg_temp.assert_true(
            v_view_name || ' has no PUBLIC select grant',
            NOT EXISTS (
                SELECT 1
                FROM pg_catalog.pg_class AS relation
                CROSS JOIN LATERAL pg_catalog.aclexplode(
                    COALESCE(
                        relation.relacl,
                        pg_catalog.acldefault('r', relation.relowner)
                    )
                ) AS acl
                WHERE relation.oid = v_view_oid
                  AND acl.grantee = 0
                  AND acl.privilege_type = 'SELECT'
            )
        );
    END LOOP;

    SELECT
        balance.sales_total,
        balance.total_paid,
        balance.balance,
        balance.payment_count,
        balance.payment_status
    INTO
        v_sales_total,
        v_total_paid,
        v_balance,
        v_payment_count,
        v_payment_status
    FROM public.v_sales_payment_balance AS balance
    WHERE balance.transno = v_sale_paid;
    PERFORM pg_temp.assert_true(
        'transaction balance counts active lines and payments only',
        v_sales_total = 20.00
        AND v_total_paid = 5.00
        AND v_balance = 15.00
        AND v_payment_count = 1
    );

    SELECT
        balance.total_paid,
        balance.balance,
        balance.payment_status
    INTO v_total_paid, v_balance, v_payment_status
    FROM public.v_sales_payment_balance AS balance
    WHERE balance.transno = v_sale_overpaid;
    PERFORM pg_temp.assert_true(
        'payment dated before the sale is counted and overpayment is negative',
        v_total_paid = 30.00
        AND v_balance = -10.00
        AND v_payment_status = 'Overpaid'
    );

    SELECT
        balance.sales_total,
        balance.total_paid,
        balance.balance,
        balance.payment_count,
        balance.payment_status
    INTO
        v_sales_total,
        v_total_paid,
        v_balance,
        v_payment_count,
        v_payment_status
    FROM public.v_sales_payment_balance AS balance
    WHERE balance.transno = v_sale_unpaid;
    PERFORM pg_temp.assert_true(
        'sale with no payments has the full amount due',
        v_sales_total = 10.00
        AND v_total_paid = 0.00
        AND v_balance = 10.00
        AND v_payment_count = 0
        AND v_payment_status = 'Unpaid'
    );

    SELECT
        balance.sales_total,
        balance.total_paid,
        balance.balance,
        balance.payment_count
    INTO v_sales_total, v_total_paid, v_balance, v_payment_count
    FROM public.v_sales_payment_balance AS balance
    WHERE balance.transno = v_sale_no_lines;
    PERFORM pg_temp.assert_true(
        'sale with no lines or payments has a zero balance',
        v_sales_total = 0.00
        AND v_total_paid = 0.00
        AND v_balance = 0.00
        AND v_payment_count = 0
    );

    SELECT pg_catalog.count(*)
    INTO v_row_count
    FROM public.v_sales_payment_balance AS balance
    WHERE balance.transno = v_sale_deleted;
    PERFORM pg_temp.assert_true(
        'soft-deleted sale is excluded from transaction balances',
        v_row_count = 0
    );

    SELECT
        balance.total_sales,
        balance.total_paid,
        balance.balance
    INTO
        v_customer_sales_total,
        v_customer_total_paid,
        v_customer_balance
    FROM public.v_customer_sales_payment_balance AS balance
    WHERE balance.custno = v_custno_a;
    PERFORM pg_temp.assert_true(
        'customer balance totals all active transactions',
        v_customer_sales_total = 50.00
        AND v_customer_total_paid = 35.00
        AND v_customer_balance = 15.00
    );

    SELECT
        balance.total_sales,
        balance.total_paid,
        balance.balance
    INTO
        v_customer_sales_total,
        v_customer_total_paid,
        v_customer_balance
    FROM public.v_customer_sales_payment_balance AS balance
    WHERE balance.custno = v_custno_b;
    PERFORM pg_temp.assert_true(
        'customer balance excludes soft-deleted sale and is zero without active sales',
        v_customer_sales_total = 0.00
        AND v_customer_total_paid = 0.00
        AND v_customer_balance = 0.00
    );
END;
$test$;

ROLLBACK;
