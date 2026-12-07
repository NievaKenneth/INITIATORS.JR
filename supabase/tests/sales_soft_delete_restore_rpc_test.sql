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

CREATE FUNCTION pg_temp.insert_test_sale(
    p_custno TEXT,
    p_empno TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
AS $test$
DECLARE
    v_transno TEXT := pg_temp.next_test_transno();
BEGIN
    INSERT INTO public.sales (transno, salesdate, custno, empno)
    VALUES (v_transno, CURRENT_DATE, p_custno, p_empno);

    RETURN v_transno;
END;
$test$;

CREATE FUNCTION pg_temp.assert_sales_audit(
    p_test_name TEXT,
    p_transno TEXT,
    p_action TEXT,
    p_actor_user_id UUID,
    p_audit_start_id BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
AS $test$
DECLARE
    v_expected_actor TEXT;
    v_stamp TEXT;
    v_action_by TEXT;
BEGIN
    v_expected_actor :=
        pg_catalog.replace(p_actor_user_id::TEXT, '-', '');

    SELECT sale.stamp
      INTO v_stamp
      FROM public.sales AS sale
     WHERE sale.transno = p_transno;

    SELECT audit_log.action_by
      INTO v_action_by
      FROM public.audit_log AS audit_log
     WHERE audit_log.table_name = 'sales'
       AND audit_log.action = p_action
       AND audit_log.record_key = p_transno
       AND audit_log.audit_id > p_audit_start_id
     ORDER BY audit_log.audit_id DESC
     LIMIT 1;

    PERFORM pg_temp.assert_true(
        p_test_name,
        v_stamp LIKE p_action || ' ' || v_expected_actor || ' %'
        AND v_action_by = v_expected_actor
    );
END;
$test$;

DO $test$
DECLARE
    v_admin_id UUID := pg_catalog.gen_random_uuid();
    v_superadmin_id UUID := pg_catalog.gen_random_uuid();
    v_user_no_module_id UUID := pg_catalog.gen_random_uuid();
    v_user_no_right_id UUID := pg_catalog.gen_random_uuid();
    v_user_wrong_right_id UUID := pg_catalog.gen_random_uuid();
    v_user_allowed_id UUID := pg_catalog.gen_random_uuid();
    v_custno TEXT;
    v_empno TEXT;
    v_prodcode TEXT;
    v_clean_transno TEXT;
    v_admin_transno TEXT;
    v_superadmin_transno TEXT;
    v_line_transno TEXT;
    v_payment_transno TEXT;
    v_missing_transno TEXT;
    v_orno TEXT;
    v_actor TEXT;
    v_actual_custno TEXT;
    v_actual_empno TEXT;
    v_is_deleted BOOLEAN;
    v_audit_start_id BIGINT;
    v_function RECORD;
    v_function_count INTEGER := 0;
    v_service_role_oid OID;
    v_public_grants BIGINT;
    v_unexpected_grants BIGINT;
    v_role TEXT;
    v_expected_security_definer BOOLEAN;
    v_expected_search_path TEXT;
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
           'sales-status-rpc-' ||
               pg_catalog.replace(test_user.user_id::TEXT, '-', '') ||
               '@example.test',
           '',
           pg_catalog.now(),
           '{"provider":"email","providers":["email"]}'::JSONB,
           '{}'::JSONB,
           pg_catalog.now(),
           pg_catalog.now()
      FROM unnest(ARRAY[
          v_admin_id,
          v_superadmin_id,
          v_user_no_module_id,
          v_user_no_right_id,
          v_user_wrong_right_id,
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
            v_admin_id, 'RPC', 'Admin',
            'sales-status-rpc-' || pg_catalog.replace(v_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', FALSE
        ),
        (
            v_superadmin_id, 'RPC', 'Superadmin',
            'sales-status-rpc-' || pg_catalog.replace(v_superadmin_id::TEXT, '-', '') || '@example.test',
            'superadmin', 'Active', FALSE
        ),
        (
            v_user_no_module_id, 'RPC', 'NoModule',
            'sales-status-rpc-' || pg_catalog.replace(v_user_no_module_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_no_right_id, 'RPC', 'NoRight',
            'sales-status-rpc-' || pg_catalog.replace(v_user_no_right_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_wrong_right_id, 'RPC', 'WrongRight',
            'sales-status-rpc-' || pg_catalog.replace(v_user_wrong_right_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_allowed_id, 'RPC', 'Allowed',
            'sales-status-rpc-' || pg_catalog.replace(v_user_allowed_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        );

    INSERT INTO public.user_module_permission (user_id, module_code)
    VALUES
        (v_user_no_right_id, 'sales'),
        (v_user_wrong_right_id, 'sales'),
        (v_user_allowed_id, 'sales');

    INSERT INTO public.user_permission (user_id, right_code)
    VALUES
        (v_user_no_module_id, 'sales.sale.delete'),
        (v_user_wrong_right_id, 'sales.sale.add'),
        (v_user_allowed_id, 'sales.sale.delete');

    SELECT roles.oid
      INTO v_service_role_oid
      FROM pg_catalog.pg_roles AS roles
     WHERE roles.rolname = 'service_role';

    PERFORM pg_temp.assert_true(
        'service_role exists',
        v_service_role_oid IS NOT NULL
    );

    FOR v_function IN
        SELECT proc.oid,
               proc.proname,
               proc.prosecdef,
               proc.proconfig,
               proc.proowner,
               proc.proacl,
               pg_catalog.pg_get_userbyid(proc.proowner) AS owner_name
          FROM pg_catalog.pg_proc AS proc
          JOIN pg_catalog.pg_namespace AS namespace
            ON namespace.oid = proc.pronamespace
         WHERE namespace.nspname = 'public'
           AND proc.proname = ANY (ARRAY[
               'sales_status_actor_context',
               'sales_delete',
               'sales_restore'
           ])
    LOOP
        v_function_count := v_function_count + 1;
        v_expected_security_definer :=
            v_function.proname <> 'sales_status_actor_context';
        v_expected_search_path :=
            CASE
                WHEN v_function.proname = 'sales_status_actor_context'
                    THEN 'search_path=pg_catalog, pg_temp'
                ELSE 'search_path=pg_catalog, public, pg_temp'
            END;

        PERFORM pg_temp.assert_true(
            v_function.proname::TEXT || ' owner is postgres',
            v_function.owner_name = 'postgres'
        );
        PERFORM pg_temp.assert_true(
            v_function.proname::TEXT || ' has expected SECURITY mode',
            v_function.prosecdef = v_expected_security_definer
        );
        PERFORM pg_temp.assert_true(
            v_function.proname::TEXT || ' has the restricted search_path',
            COALESCE(
                v_function.proconfig @> ARRAY[v_expected_search_path]::TEXT[],
                FALSE
            )
        );
        PERFORM pg_temp.assert_true(
            v_function.proname::TEXT || ' is executable by service_role',
            pg_catalog.has_function_privilege(
                'service_role'::NAME,
                v_function.oid,
                'EXECUTE'
            )
        );

        FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            PERFORM pg_temp.assert_true(
                v_role || ' cannot execute ' || v_function.proname::TEXT,
                NOT pg_catalog.has_function_privilege(
                    v_role::NAME,
                    v_function.oid,
                    'EXECUTE'
                )
            );
        END LOOP;

        SELECT count(*)
          INTO v_public_grants
          FROM pg_catalog.aclexplode(
              COALESCE(
                  v_function.proacl,
                  pg_catalog.acldefault('f', v_function.proowner)
              )
          ) AS acl_entry
         WHERE acl_entry.grantee = 0
           AND acl_entry.privilege_type = 'EXECUTE';

        PERFORM pg_temp.assert_true(
            'PUBLIC cannot execute ' || v_function.proname::TEXT,
            v_public_grants = 0
        );

        SELECT count(*)
          INTO v_unexpected_grants
          FROM pg_catalog.aclexplode(
              COALESCE(
                  v_function.proacl,
                  pg_catalog.acldefault('f', v_function.proowner)
              )
          ) AS acl_entry
         WHERE acl_entry.privilege_type = 'EXECUTE'
           AND acl_entry.grantee NOT IN (
               v_function.proowner,
               v_service_role_oid
           );

        PERFORM pg_temp.assert_true(
            v_function.proname::TEXT || ' has no other EXECUTE grantees',
            v_unexpected_grants = 0
        );
    END LOOP;

    PERFORM pg_temp.assert_true(
        'all three sales status functions exist',
        v_function_count = 3
    );

    v_custno := pg_temp.next_test_custno();
    INSERT INTO public.customer (custno, custname, payterm)
    VALUES (v_custno, 'Sales status test', 'COD');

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
        v_empno,
        'Status',
        'RPC',
        'F',
        DATE '1980-01-01',
        DATE '2000-01-01',
        NULL
    );

    SELECT product.prodcode
      INTO v_prodcode
      FROM public.product_active AS product
     ORDER BY product.prodcode
     LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'A seeded active product is required for the sales delete test.';
    END IF;

    PERFORM pg_catalog.set_config(
        'app.username',
        pg_catalog.replace(v_admin_id::TEXT, '-', ''),
        TRUE
    );
    v_clean_transno := pg_temp.insert_test_sale(v_custno, v_empno);
    v_admin_transno := pg_temp.insert_test_sale(v_custno, v_empno);
    v_superadmin_transno := pg_temp.insert_test_sale(v_custno, v_empno);
    v_line_transno := pg_temp.insert_test_sale(v_custno, v_empno);
    v_payment_transno := pg_temp.insert_test_sale(v_custno, v_empno);

    INSERT INTO public.salesdetail (transno, prodcode, quantity)
    VALUES (v_line_transno, v_prodcode, 1.00);

    v_orno := pg_temp.next_test_orno();
    INSERT INTO public.payment (orno, paydate, amount, transno)
    VALUES (v_orno, CURRENT_DATE, 1.00, v_payment_transno);

    SELECT COALESCE(MAX(audit_log.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit_log;

    PERFORM pg_temp.expect_sqlstate(
        'user without the delete right is rejected',
        pg_catalog.format(
            'SELECT public.sales_delete(%L::uuid, %L)',
            v_user_no_right_id::TEXT, v_clean_transno
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'user with the wrong Sales right is rejected',
        pg_catalog.format(
            'SELECT public.sales_delete(%L::uuid, %L)',
            v_user_wrong_right_id::TEXT, v_clean_transno
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'user with delete right but no Sales module is rejected',
        pg_catalog.format(
            'SELECT public.sales_delete(%L::uuid, %L)',
            v_user_no_module_id::TEXT, v_clean_transno
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'invalid transaction number is rejected',
        pg_catalog.format(
            'SELECT public.sales_delete(%L::uuid, %L)',
            v_admin_id::TEXT, 'TR12345'
        ),
        '22023'
    );

    PERFORM public.sales_delete(v_user_allowed_id, v_clean_transno);
    PERFORM pg_temp.assert_sales_audit(
        'User delete records verified actor and DELETE action',
        v_clean_transno,
        'DELETE',
        v_user_allowed_id,
        v_audit_start_id
    );
    PERFORM pg_temp.expect_sqlstate(
        'already deleted sale cannot be deleted again',
        pg_catalog.format(
            'SELECT public.sales_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_clean_transno
        ),
        'P0002'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User cannot restore a sale',
        pg_catalog.format(
            'SELECT public.sales_restore(%L::uuid, %L)',
            v_user_allowed_id::TEXT, v_clean_transno
        ),
        '42501'
    );

    PERFORM public.sales_restore(v_admin_id, v_clean_transno);
    PERFORM pg_temp.assert_sales_audit(
        'Admin restore records verified actor and RESTORE action',
        v_clean_transno,
        'RESTORE',
        v_admin_id,
        v_audit_start_id
    );

    SELECT sale.custno, sale.empno, sale.is_deleted
      INTO v_actual_custno, v_actual_empno, v_is_deleted
      FROM public.sales AS sale
     WHERE sale.transno = v_clean_transno;
    PERFORM pg_temp.assert_true(
        'restore preserves the sale links and active status',
        v_actual_custno = v_custno
        AND v_actual_empno = v_empno
        AND NOT v_is_deleted
    );
    PERFORM pg_temp.expect_sqlstate(
        'active sale cannot be restored',
        pg_catalog.format(
            'SELECT public.sales_restore(%L::uuid, %L)',
            v_admin_id::TEXT, v_clean_transno
        ),
        'P0002'
    );

    PERFORM public.sales_delete(v_admin_id, v_admin_transno);
    PERFORM pg_temp.assert_sales_audit(
        'Admin bypass can delete without a Sales right',
        v_admin_transno,
        'DELETE',
        v_admin_id,
        v_audit_start_id
    );
    PERFORM public.sales_delete(v_superadmin_id, v_superadmin_transno);
    PERFORM public.sales_restore(v_superadmin_id, v_superadmin_transno);
    PERFORM pg_temp.assert_sales_audit(
        'Superadmin can restore a sale',
        v_superadmin_transno,
        'RESTORE',
        v_superadmin_id,
        v_audit_start_id
    );

    PERFORM pg_temp.expect_sqlstate(
        'active sale detail blocks sale deletion',
        pg_catalog.format(
            'SELECT public.sales_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_line_transno
        ),
        'P0001'
    );
    PERFORM pg_temp.expect_sqlstate(
        'active payment blocks sale deletion',
        pg_catalog.format(
            'SELECT public.sales_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_payment_transno
        ),
        'P0001'
    );
    PERFORM pg_temp.assert_true(
        'sales with active children remain active',
        EXISTS (
            SELECT 1
              FROM public.sales AS sale
             WHERE sale.transno IN (v_line_transno, v_payment_transno)
               AND NOT sale.is_deleted
        )
    );

    v_missing_transno := pg_temp.next_test_transno();
    PERFORM pg_temp.expect_sqlstate(
        'missing sale is rejected',
        pg_catalog.format(
            'SELECT public.sales_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_missing_transno
        ),
        'P0002'
    );
END;
$test$;

ROLLBACK;
