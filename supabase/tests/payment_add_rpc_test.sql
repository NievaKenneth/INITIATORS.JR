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

CREATE FUNCTION pg_temp.expect_sqlstate(
    p_test_name TEXT,
    p_statement TEXT,
    p_expected_sqlstate TEXT
)
RETURNS VOID
LANGUAGE plpgsql
AS $test$
DECLARE
    v_actual_sqlstate TEXT;
    v_message TEXT;
BEGIN
    BEGIN
        EXECUTE p_statement;
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS
            v_actual_sqlstate = RETURNED_SQLSTATE,
            v_message = MESSAGE_TEXT;
    END;

    IF v_actual_sqlstate IS DISTINCT FROM p_expected_sqlstate THEN
        RAISE EXCEPTION 'FAIL: % expected SQLSTATE %, got %: %',
            p_test_name,
            p_expected_sqlstate,
            COALESCE(v_actual_sqlstate, 'success'),
            COALESCE(v_message, 'statement did not raise an error');
    END IF;

    RAISE NOTICE 'PASS: % (SQLSTATE %)',
        p_test_name, p_expected_sqlstate;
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

DO $test$
DECLARE
    v_user_no_right UUID := pg_catalog.gen_random_uuid();
    v_user_view_only UUID := pg_catalog.gen_random_uuid();
    v_user_edit_no_view UUID := pg_catalog.gen_random_uuid();
    v_user_no_module UUID := pg_catalog.gen_random_uuid();
    v_user_allowed UUID := pg_catalog.gen_random_uuid();
    v_custno TEXT;
    v_empno TEXT;
    v_transno TEXT;
    v_deleted_transno TEXT;
    v_existing_highest INTEGER;
    v_soft_deleted_orno TEXT;
    v_orno_one TEXT;
    v_orno_two TEXT;
    v_actor TEXT;
    v_stamp TEXT;
    v_action_by TEXT;
    v_audit_start_id BIGINT;
    v_function_oid OID;
BEGIN
    INSERT INTO auth.users (
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at
    )
    SELECT test_user.user_id,
           'authenticated',
           'authenticated',
           'payment-rpc-' ||
               pg_catalog.replace(test_user.user_id::TEXT, '-', '') ||
               '@example.test',
           '',
           pg_catalog.now(),
           '{"provider":"email","providers":["email"]}'::JSONB,
           '{}'::JSONB,
           pg_catalog.now(),
           pg_catalog.now()
      FROM unnest(ARRAY[
          v_user_no_right,
          v_user_view_only,
          v_user_edit_no_view,
          v_user_no_module,
          v_user_allowed
      ]) AS test_user(user_id);

    INSERT INTO public.app_user (
        user_id,
        first_name,
        last_name,
        email,
        role_code,
        status,
        is_blocked
    )
    SELECT test_user.user_id,
           'RPC',
           'Payment',
           'payment-rpc-' ||
               pg_catalog.replace(test_user.user_id::TEXT, '-', '') ||
               '@example.test',
           'user',
           'Active',
           FALSE
      FROM unnest(ARRAY[
          v_user_no_right,
          v_user_view_only,
          v_user_edit_no_view,
          v_user_no_module,
          v_user_allowed
      ]) AS test_user(user_id);

    INSERT INTO public.user_module_permission (user_id, module_code)
    VALUES
        (v_user_no_right, 'sales'),
        (v_user_view_only, 'sales'),
        (v_user_edit_no_view, 'sales'),
        (v_user_allowed, 'sales');

    INSERT INTO public.user_permission (user_id, right_code)
    VALUES
        (v_user_view_only, 'sales.saleDetail.view'),
        (v_user_edit_no_view, 'sales.sale.edit'),
        (v_user_no_module, 'sales.sale.edit'),
        (v_user_no_module, 'sales.saleDetail.view'),
        (v_user_allowed, 'sales.sale.add'),
        (v_user_allowed, 'sales.sale.edit'),
        (v_user_allowed, 'sales.saleDetail.view');

    v_custno := pg_temp.next_test_custno();
    INSERT INTO public.customer (custno, custname, payterm)
    VALUES (v_custno, 'RPC Pay Customer', 'COD');

    v_empno := pg_temp.next_test_empno();
    INSERT INTO public.employee (
        empno,
        lastname,
        firstname,
        gender,
        birthdate,
        hiredate,
        sepdate
    )
    VALUES (
        v_empno, 'Payment', 'RPC', 'F',
        DATE '1980-01-01', DATE '2000-01-01', NULL
    );

    v_transno := public.sales_add(
        v_user_allowed, DATE '2010-06-27', v_custno, v_empno
    );
    v_deleted_transno := public.sales_add(
        v_user_allowed, DATE '2010-06-27', v_custno, v_empno
    );
    UPDATE public.sales
       SET is_deleted = TRUE
     WHERE transno = v_deleted_transno;

    v_function_oid :=
        pg_catalog.to_regprocedure(
            'public.payment_add(uuid,text,date,numeric)'
        )::OID;

    PERFORM pg_temp.assert_true(
        'payment_add exists and service_role can execute it',
        v_function_oid IS NOT NULL
        AND pg_catalog.has_function_privilege(
            'service_role'::NAME,
            v_function_oid,
            'EXECUTE'
        )
    );
    PERFORM pg_temp.assert_true(
        'payment_add cannot be executed by anon',
        NOT pg_catalog.has_function_privilege(
            'anon'::NAME,
            v_function_oid,
            'EXECUTE'
        )
    );
    PERFORM pg_temp.assert_true(
        'payment_add cannot be executed by authenticated',
        NOT pg_catalog.has_function_privilege(
            'authenticated'::NAME,
            v_function_oid,
            'EXECUTE'
        )
    );
    PERFORM pg_temp.assert_true(
        'payment_add has no PUBLIC execute grant',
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
    PERFORM pg_temp.assert_true(
        'payment_add is SECURITY DEFINER',
        (
            SELECT proc.prosecdef
              FROM pg_catalog.pg_proc AS proc
             WHERE proc.oid = v_function_oid
        )
    );

    PERFORM pg_temp.expect_sqlstate(
        'user without payment rights is denied',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,%L::date,1::numeric)',
            v_user_no_right::TEXT, v_transno, '2010-06-20'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'view-only user cannot record a payment',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,%L::date,1::numeric)',
            v_user_view_only::TEXT, v_transno, '2010-06-20'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'edit without View Sale Details is denied',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,%L::date,1::numeric)',
            v_user_edit_no_view::TEXT, v_transno, '2010-06-20'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'user with rights but no Sales module is denied',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,%L::date,1::numeric)',
            v_user_no_module::TEXT, v_transno, '2010-06-20'
        ),
        '42501'
    );

    PERFORM pg_temp.expect_sqlstate(
        'missing payment date is rejected',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,NULL::date,1::numeric)',
            v_user_allowed::TEXT, v_transno
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'missing payment amount is rejected',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,%L::date,NULL::numeric)',
            v_user_allowed::TEXT, v_transno, '2010-06-20'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'zero payment amount is rejected',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,%L::date,0::numeric)',
            v_user_allowed::TEXT, v_transno, '2010-06-20'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'negative payment amount is rejected',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,%L::date,-1::numeric)',
            v_user_allowed::TEXT, v_transno, '2010-06-20'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'payment amount with more than 2 decimals is rejected',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,%L::date,1.234::numeric)',
            v_user_allowed::TEXT, v_transno, '2010-06-20'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'payment amount exceeding DECIMAL(10,2) is rejected',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,%L::date,100000000::numeric)',
            v_user_allowed::TEXT, v_transno, '2010-06-20'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'soft-deleted sale cannot receive a payment',
        pg_catalog.format(
            'SELECT public.payment_add(%L::uuid,%L,%L::date,1::numeric)',
            v_user_allowed::TEXT, v_deleted_transno, '2010-06-20'
        ),
        'P0002'
    );

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('hope.payment.receipt.number'),
        0
    );
    SELECT COALESCE(
               MAX(pg_catalog.substr(payment.orno, 3)::INTEGER),
               0
           )
      INTO v_existing_highest
      FROM public.payment AS payment
     WHERE payment.orno ~ '^OR[0-9]{6}$';

    PERFORM pg_temp.assert_true(
        'existing receipt data includes OR000165 or a later number',
        v_existing_highest >= 165
    );

    IF NOT EXISTS (
        SELECT 1
          FROM public.payment AS payment
         WHERE payment.orno = 'ORABCDEF'
    ) THEN
        INSERT INTO public.payment (orno, paydate, amount, transno, is_deleted)
        VALUES ('ORABCDEF', DATE '2010-06-20', 1.00, v_transno, TRUE);
    END IF;

    v_soft_deleted_orno :=
        'OR' || pg_catalog.lpad((v_existing_highest + 1)::TEXT, 6, '0');
    v_actor := pg_catalog.replace(v_user_allowed::TEXT, '-', '');
    PERFORM pg_catalog.set_config('app.username', v_actor, TRUE);
    INSERT INTO public.payment (orno, paydate, amount, transno, is_deleted)
    VALUES (
        v_soft_deleted_orno,
        DATE '2010-06-20',
        1.00,
        v_transno,
        TRUE
    );

    SELECT COALESCE(pg_catalog.max(audit.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit;

    v_orno_one := public.payment_add(
        v_user_allowed, v_transno, DATE '2010-06-20', 25.75
    );
    PERFORM pg_temp.assert_true(
        'first generated OR number has the required format and continues after OR000165',
        v_orno_one ~ '^OR[0-9]{6}$'
        AND pg_catalog.substr(v_orno_one, 3)::INTEGER > 165
        AND pg_catalog.substr(v_orno_one, 3)::INTEGER >
            pg_catalog.substr(v_soft_deleted_orno, 3)::INTEGER
    );
    PERFORM pg_temp.assert_true(
        'payment dated before its sale is accepted',
        (
            SELECT payment.paydate = DATE '2010-06-20'
               AND payment.paydate < sale.salesdate
              FROM public.payment AS payment
              JOIN public.sales AS sale
                ON sale.transno = payment.transno
             WHERE payment.orno = v_orno_one
               AND NOT payment.is_deleted
        )
    );

    SELECT payment.stamp, audit.action_by
      INTO v_stamp, v_action_by
      FROM public.payment AS payment
      JOIN public.audit_log AS audit
        ON audit.audit_id = (
            SELECT pg_catalog.max(recent.audit_id)
              FROM public.audit_log AS recent
             WHERE recent.table_name = 'payment'
               AND recent.record_key = v_orno_one
               AND recent.action = 'ADD'
               AND recent.audit_id > v_audit_start_id
        )
     WHERE payment.orno = v_orno_one;

    PERFORM pg_temp.assert_true(
        'payment stamp and audit_log.action_by identify the verified user',
        v_stamp LIKE 'ADD ' || v_actor || ' %'
        AND v_action_by = v_actor
    );

    v_orno_two := public.payment_add(
        v_user_allowed, v_transno, DATE '2010-06-27', 10.00
    );
    PERFORM pg_temp.assert_true(
        'two payment calls return different sequential numbers',
        v_orno_two ~ '^OR[0-9]{6}$'
        AND v_orno_two <> v_orno_one
        AND pg_catalog.substr(v_orno_two, 3)::INTEGER =
            pg_catalog.substr(v_orno_one, 3)::INTEGER + 1
    );
END;
$test$;

ROLLBACK;
