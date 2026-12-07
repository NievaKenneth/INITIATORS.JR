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
              FROM public.customer
             WHERE custno = v_custno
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
              FROM public.employee
             WHERE empno = v_empno
        );
    END LOOP;

    RETURN v_empno;
END;
$test$;

DO $test$
DECLARE
    v_user_no_module_id UUID := pg_catalog.gen_random_uuid();
    v_user_no_right_id UUID := pg_catalog.gen_random_uuid();
    v_user_allowed_id UUID := pg_catalog.gen_random_uuid();
    v_active_custno TEXT;
    v_inactive_custno TEXT;
    v_active_empno TEXT;
    v_separated_empno TEXT;
    v_transno_one TEXT;
    v_transno_two TEXT;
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
           'sales-rpc-' ||
               pg_catalog.replace(test_user.user_id::TEXT, '-', '') ||
               '@example.test',
           '',
           pg_catalog.now(),
           '{"provider":"email","providers":["email"]}'::JSONB,
           '{}'::JSONB,
           pg_catalog.now(),
           pg_catalog.now()
      FROM unnest(ARRAY[
          v_user_no_module_id,
          v_user_no_right_id,
          v_user_allowed_id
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
    VALUES
        (
            v_user_no_module_id, 'RPC', 'NoModule',
            'sales-rpc-' ||
                pg_catalog.replace(v_user_no_module_id::TEXT, '-', '') ||
                '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_no_right_id, 'RPC', 'NoRight',
            'sales-rpc-' ||
                pg_catalog.replace(v_user_no_right_id::TEXT, '-', '') ||
                '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_allowed_id, 'RPC', 'Allowed',
            'sales-rpc-' ||
                pg_catalog.replace(v_user_allowed_id::TEXT, '-', '') ||
                '@example.test',
            'user', 'Active', FALSE
        );

    INSERT INTO public.user_module_permission (user_id, module_code)
    VALUES
        (v_user_no_right_id, 'sales'),
        (v_user_allowed_id, 'sales');

    INSERT INTO public.user_permission (user_id, right_code)
    VALUES
        (v_user_no_module_id, 'sales.sale.add'),
        (v_user_allowed_id, 'sales.sale.add');

    v_active_custno := pg_temp.next_test_custno();
    INSERT INTO public.customer (custno, custname, payterm)
    VALUES (v_active_custno, 'Active RPC Customer', 'COD');
    v_inactive_custno := pg_temp.next_test_custno();
    INSERT INTO public.customer (custno, custname, payterm)
    VALUES (v_inactive_custno, 'Inactive RPC Cust', 'COD');
    UPDATE public.customer
       SET is_deleted = TRUE
     WHERE custno = v_inactive_custno;

    v_active_empno := pg_temp.next_test_empno();
    INSERT INTO public.employee (
        empno,
        lastname,
        firstname,
        gender,
        birthdate,
        hiredate,
        sepdate
    )
    VALUES
        (
            v_active_empno, 'RPC', 'Active', 'F',
            DATE '1980-01-01', DATE '2000-01-01', NULL
        );
    v_separated_empno := pg_temp.next_test_empno();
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
        v_separated_empno, 'RPC', 'Separated', 'F',
        DATE '1980-01-01', DATE '2000-01-01', DATE '2020-01-01'
    );

    SELECT proc.oid
      INTO v_function_oid
      FROM pg_catalog.pg_proc AS proc
      JOIN pg_catalog.pg_namespace AS ns
        ON ns.oid = proc.pronamespace
     WHERE ns.nspname = 'public'
       AND proc.proname = 'sales_add'
       AND proc.pronargs = 4;

    PERFORM pg_temp.assert_true(
        'sales_add exists and is executable by service_role',
        v_function_oid IS NOT NULL
        AND pg_catalog.has_function_privilege(
            'service_role'::NAME,
            v_function_oid,
            'EXECUTE'
        )
    );
    PERFORM pg_temp.assert_true(
        'anon cannot execute sales_add',
        NOT pg_catalog.has_function_privilege(
            'anon'::NAME,
            v_function_oid,
            'EXECUTE'
        )
    );
    PERFORM pg_temp.assert_true(
        'authenticated cannot execute sales_add',
        NOT pg_catalog.has_function_privilege(
            'authenticated'::NAME,
            v_function_oid,
            'EXECUTE'
        )
    );

    SELECT COALESCE(MAX(audit_log.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit_log;

    PERFORM pg_temp.expect_sqlstate(
        'user without sales.sale.add is rejected',
        pg_catalog.format(
            'SELECT public.sales_add(%L::uuid, %L::date, %L, %L)',
            v_user_no_right_id::TEXT,
            CURRENT_DATE::TEXT,
            v_active_custno,
            v_active_empno
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'user with sales.sale.add but no Sales module is rejected',
        pg_catalog.format(
            'SELECT public.sales_add(%L::uuid, %L::date, %L, %L)',
            v_user_no_module_id::TEXT,
            CURRENT_DATE::TEXT,
            v_active_custno,
            v_active_empno
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'missing sales date is rejected',
        pg_catalog.format(
            'SELECT public.sales_add(%L::uuid, NULL::date, %L, %L)',
            v_user_allowed_id::TEXT,
            v_active_custno,
            v_active_empno
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'missing customer is rejected',
        pg_catalog.format(
            'SELECT public.sales_add(%L::uuid, CURRENT_DATE, %L, %L)',
            v_user_allowed_id::TEXT,
            '',
            v_active_empno
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'unknown customer is rejected',
        pg_catalog.format(
            'SELECT public.sales_add(%L::uuid, CURRENT_DATE, %L, %L)',
            v_user_allowed_id::TEXT,
            'XXXXX',
            v_active_empno
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'inactive customer is rejected',
        pg_catalog.format(
            'SELECT public.sales_add(%L::uuid, CURRENT_DATE, %L, %L)',
            v_user_allowed_id::TEXT,
            v_inactive_custno,
            v_active_empno
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'separated employee is rejected',
        pg_catalog.format(
            'SELECT public.sales_add(%L::uuid, CURRENT_DATE, %L, %L)',
            v_user_allowed_id::TEXT,
            v_active_custno,
            v_separated_empno
        ),
        '22023'
    );

    v_transno_one := public.sales_add(
        v_user_allowed_id,
        CURRENT_DATE,
        v_active_custno,
        v_active_empno
    );
    v_transno_two := public.sales_add(
        v_user_allowed_id,
        CURRENT_DATE,
        v_active_custno,
        v_active_empno
    );

    PERFORM pg_temp.assert_true(
        'successful calls return TR plus six digits',
        v_transno_one ~ '^TR[0-9]{6}$'
        AND v_transno_two ~ '^TR[0-9]{6}$'
    );
    PERFORM pg_temp.assert_true(
        'two calls return different transaction numbers',
        v_transno_one <> v_transno_two
    );

    v_actor := pg_catalog.replace(v_user_allowed_id::TEXT, '-', '');
    SELECT sales.stamp
      INTO v_stamp
      FROM public.sales AS sales
     WHERE sales.transno = v_transno_one;

    SELECT audit_log.action_by
      INTO v_action_by
      FROM public.audit_log AS audit_log
     WHERE audit_log.table_name = 'sales'
       AND audit_log.action = 'ADD'
       AND audit_log.record_key = v_transno_one
       AND audit_log.audit_id > v_audit_start_id
     ORDER BY audit_log.audit_id DESC
     LIMIT 1;

    PERFORM pg_temp.assert_true(
        'stamp and audit_log.action_by contain the verified app user',
        v_stamp LIKE ('ADD ' || v_actor || ' %')
        AND v_action_by = v_actor
    );
END;
$test$;

ROLLBACK;
