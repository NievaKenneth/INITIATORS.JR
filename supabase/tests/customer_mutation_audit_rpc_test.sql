BEGIN;

CREATE TEMP TABLE customer_rpc_test_temp_schema (marker BOOLEAN);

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

CREATE FUNCTION pg_temp.expect_success(
    p_test_name TEXT,
    p_statement TEXT
)
RETURNS VOID
LANGUAGE plpgsql
AS $test$
DECLARE
    v_sqlstate TEXT;
    v_message TEXT;
BEGIN
    BEGIN
        EXECUTE p_statement;
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS
            v_sqlstate = RETURNED_SQLSTATE,
            v_message = MESSAGE_TEXT;
    END;

    IF v_sqlstate IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: % raised SQLSTATE %: %',
            p_test_name, v_sqlstate, v_message;
    END IF;

    RAISE NOTICE 'PASS: %', p_test_name;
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

CREATE FUNCTION pg_temp.next_test_transno()
RETURNS TEXT
LANGUAGE plpgsql
AS $test$
DECLARE
    v_transno TEXT;
BEGIN
    LOOP
        v_transno :=
            'T' || pg_catalog.upper(
                pg_catalog.substr(
                    pg_catalog.replace(pg_catalog.gen_random_uuid()::TEXT, '-', ''),
                    1,
                    7
                )
            );
        EXIT WHEN NOT EXISTS (
            SELECT 1
              FROM public.sales
             WHERE transno = v_transno
        );
    END LOOP;

    RETURN v_transno;
END;
$test$;

CREATE FUNCTION pg_temp.assert_customer_audit(
    p_test_name TEXT,
    p_custno TEXT,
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

    SELECT customer.stamp
      INTO v_stamp
      FROM public.customer AS customer
     WHERE customer.custno = p_custno;

    SELECT audit_log.action_by
      INTO v_action_by
      FROM public.audit_log AS audit_log
     WHERE audit_log.table_name = 'customer'
       AND audit_log.action = p_action
       AND audit_log.record_key = p_custno
       AND audit_log.audit_id > p_audit_start_id
     ORDER BY audit_log.audit_id DESC
     LIMIT 1;

    IF v_stamp IS NULL
       OR v_stamp NOT LIKE (
           p_action || ' ' || v_expected_actor || ' %'
       )
       OR v_action_by IS DISTINCT FROM v_expected_actor THEN
        RAISE EXCEPTION 'FAIL: % stamp/action_by mismatch.', p_test_name;
    END IF;

    RAISE NOTICE 'PASS: % stamp and audit_log.action_by', p_test_name;
END;
$test$;

DO $test$
DECLARE
    v_admin_id UUID := pg_catalog.gen_random_uuid();
    v_superadmin_id UUID := pg_catalog.gen_random_uuid();
    v_user_no_module_id UUID := pg_catalog.gen_random_uuid();
    v_user_no_right_id UUID := pg_catalog.gen_random_uuid();
    v_user_allowed_id UUID := pg_catalog.gen_random_uuid();
    v_inactive_admin_id UUID := pg_catalog.gen_random_uuid();
    v_blocked_admin_id UUID := pg_catalog.gen_random_uuid();
    v_unknown_id UUID := pg_catalog.gen_random_uuid();
    v_admin_custno TEXT;
    v_user_custno TEXT;
    v_missing_custno TEXT;
    v_deleted_custno TEXT;
    v_user_restore_custno TEXT;
    v_admin_restore_custno TEXT;
    v_superadmin_restore_custno TEXT;
    v_sales_custno TEXT;
    v_transno TEXT;
    v_audit_start_id BIGINT;
    v_function RECORD;
    v_function_count INTEGER := 0;
    v_service_role_oid OID;
    v_public_schema_oid OID;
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
           'customer-rpc-' ||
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
          v_user_allowed_id,
          v_inactive_admin_id,
          v_blocked_admin_id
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
            'customer-rpc-' || pg_catalog.replace(v_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', FALSE
        ),
        (
            v_superadmin_id, 'RPC', 'Superadmin',
            'customer-rpc-' || pg_catalog.replace(v_superadmin_id::TEXT, '-', '') || '@example.test',
            'superadmin', 'Active', FALSE
        ),
        (
            v_user_no_module_id, 'RPC', 'NoModule',
            'customer-rpc-' || pg_catalog.replace(v_user_no_module_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_no_right_id, 'RPC', 'NoRight',
            'customer-rpc-' || pg_catalog.replace(v_user_no_right_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_allowed_id, 'RPC', 'Allowed',
            'customer-rpc-' || pg_catalog.replace(v_user_allowed_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_inactive_admin_id, 'RPC', 'Inactive',
            'customer-rpc-' || pg_catalog.replace(v_inactive_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Inactive', FALSE
        ),
        (
            v_blocked_admin_id, 'RPC', 'Blocked',
            'customer-rpc-' || pg_catalog.replace(v_blocked_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', TRUE
        );

    INSERT INTO public.user_permission (user_id, right_code)
    VALUES
        (v_user_no_module_id, 'customer.add'),
        (v_user_no_module_id, 'customer.edit'),
        (v_user_allowed_id, 'customer.add'),
        (v_user_allowed_id, 'customer.edit');

    INSERT INTO public.user_module_permission (user_id, module_code)
    VALUES
        (v_user_no_right_id, 'customers'),
        (v_user_allowed_id, 'customers');

    SELECT r.oid
      INTO v_service_role_oid
      FROM pg_catalog.pg_roles AS r
     WHERE r.rolname = 'service_role';

    PERFORM pg_temp.assert_true(
        'service_role exists',
        v_service_role_oid IS NOT NULL
    );

    SELECT ns.oid
      INTO v_public_schema_oid
      FROM pg_catalog.pg_namespace AS ns
     WHERE ns.nspname = 'public';

    PERFORM pg_temp.assert_true(
        'public schema exists',
        v_public_schema_oid IS NOT NULL
    );
    PERFORM pg_temp.assert_true(
        'PUBLIC cannot CREATE in schema public',
        NOT EXISTS (
            SELECT 1
              FROM pg_catalog.pg_namespace AS ns
              CROSS JOIN LATERAL pg_catalog.aclexplode(
                  COALESCE(
                      ns.nspacl,
                      pg_catalog.acldefault('n', ns.nspowner)
                  )
              ) AS acl_entry
             WHERE ns.oid = v_public_schema_oid
               AND acl_entry.grantee = 0
               AND acl_entry.privilege_type = 'CREATE'
        )
    );
    FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        PERFORM pg_temp.assert_true(
            v_role || ' cannot CREATE in schema public',
            NOT pg_catalog.has_schema_privilege(
                v_role::NAME,
                v_public_schema_oid,
                'CREATE'
            )
        );
    END LOOP;

    FOR v_function IN
        SELECT proc.oid,
               proc.proname,
               proc.prosecdef,
               proc.proconfig,
               proc.proowner,
               proc.proacl,
               pg_catalog.pg_get_userbyid(proc.proowner) AS owner_name
          FROM pg_catalog.pg_proc AS proc
          JOIN pg_catalog.pg_namespace AS ns
            ON ns.oid = proc.pronamespace
         WHERE ns.nspname = 'public'
           AND proc.proname = ANY (ARRAY[
               'customer_actor_context',
               'customer_add',
               'customer_edit',
               'customer_soft_delete',
               'customer_restore'
           ])
    LOOP
        v_function_count := v_function_count + 1;
        v_expected_security_definer :=
            v_function.proname <> 'customer_actor_context';
        v_expected_search_path :=
            CASE
                WHEN v_function.proname = 'customer_actor_context'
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
        'all five customer functions exist',
        v_function_count = 5
    );

    SELECT COALESCE(MAX(audit_log.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit_log;

    PERFORM pg_temp.expect_sqlstate(
        'unknown actor is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_unknown_id::TEXT, 'TUN01', 'Valid Name', 'COD'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'inactive actor is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_inactive_admin_id::TEXT, 'TIN01', 'Valid Name', 'COD'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'blocked actor is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_blocked_admin_id::TEXT, 'TBL01', 'Valid Name', 'COD'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with right but no module access is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_user_no_module_id::TEXT, 'TNM01', 'Valid Name', 'COD'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with module access but no right is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_user_no_right_id::TEXT, 'TNR01', 'Valid Name', 'COD'
        ),
        '42501'
    );

    PERFORM pg_temp.expect_sqlstate(
        'empty Cust No is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, '', 'Valid Name', 'COD'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'too-long Cust No is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, 'TOOLONG', 'Valid Name', 'COD'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'empty Customer Name is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, 'TENN1', '', 'COD'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'too-long Customer Name is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT,
            'TENN2',
            pg_catalog.repeat('N', 21),
            'COD'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'too-long Address is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, %L, %L)',
            v_admin_id::TEXT,
            'TADR1',
            'Valid Name',
            pg_catalog.repeat('A', 51),
            'COD'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'invalid Pay Terms are rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, 'TPAY1', 'Valid Name', '7D'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'missing Pay Terms are rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, NULL)',
            v_admin_id::TEXT, 'TPAY2', 'Valid Name'
        ),
        '22023'
    );

    v_admin_custno := pg_temp.next_test_custno();
    PERFORM pg_temp.expect_success(
        'Admin can add a customer',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, %L, %L)',
            v_admin_id::TEXT, v_admin_custno, 'RPC Admin Test',
            'Test address', 'COD'
        )
    );
    PERFORM pg_temp.assert_customer_audit(
        'Admin add',
        v_admin_custno,
        'ADD',
        v_admin_id,
        v_audit_start_id
    );
    PERFORM pg_temp.expect_sqlstate(
        'duplicate Cust No is rejected',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, v_admin_custno, 'Duplicate Name', 'COD'
        ),
        '23505'
    );

    PERFORM pg_temp.expect_success(
        'Admin can edit an active customer',
        pg_catalog.format(
            'SELECT public.customer_edit(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, v_admin_custno, 'RPC Admin Edited', '30D'
        )
    );
    PERFORM pg_temp.assert_customer_audit(
        'Admin edit',
        v_admin_custno,
        'EDIT',
        v_admin_id,
        v_audit_start_id
    );
    PERFORM pg_temp.expect_success(
        'Admin can soft-delete a customer',
        pg_catalog.format(
            'SELECT public.customer_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_admin_custno
        )
    );
    PERFORM pg_temp.assert_customer_audit(
        'Admin soft delete',
        v_admin_custno,
        'DELETE',
        v_admin_id,
        v_audit_start_id
    );
    PERFORM pg_temp.expect_success(
        'Admin can restore a customer',
        pg_catalog.format(
            'SELECT public.customer_restore(%L::uuid, %L)',
            v_admin_id::TEXT, v_admin_custno
        )
    );
    PERFORM pg_temp.assert_customer_audit(
        'Admin restore',
        v_admin_custno,
        'RESTORE',
        v_admin_id,
        v_audit_start_id
    );

    v_user_custno := pg_temp.next_test_custno();
    PERFORM pg_temp.expect_success(
        'User with module access and right can add a customer',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_user_allowed_id::TEXT, v_user_custno, 'RPC User Test', 'COD'
        )
    );
    PERFORM pg_temp.assert_customer_audit(
        'User add',
        v_user_custno,
        'ADD',
        v_user_allowed_id,
        v_audit_start_id
    );
    PERFORM pg_temp.expect_success(
        'User with module access and right can edit a customer',
        pg_catalog.format(
            'SELECT public.customer_edit(%L::uuid, %L, %L, NULL, %L)',
            v_user_allowed_id::TEXT, v_user_custno, 'RPC User Edited', '45D'
        )
    );
    PERFORM pg_temp.assert_customer_audit(
        'User edit',
        v_user_custno,
        'EDIT',
        v_user_allowed_id,
        v_audit_start_id
    );

    v_missing_custno := pg_temp.next_test_custno();
    PERFORM pg_temp.expect_sqlstate(
        'missing customer is reported',
        pg_catalog.format(
            'SELECT public.customer_edit(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, v_missing_custno, 'Missing Name', 'COD'
        ),
        'P0002'
    );

    v_deleted_custno := pg_temp.next_test_custno();
    PERFORM pg_temp.expect_success(
        'create customer for deleted-edit test',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, v_deleted_custno, 'Deleted Test', 'COD'
        )
    );
    PERFORM pg_temp.expect_success(
        'soft-delete customer for deleted-edit test',
        pg_catalog.format(
            'SELECT public.customer_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_deleted_custno
        )
    );
    PERFORM pg_temp.expect_sqlstate(
        'edit of a deleted customer is rejected',
        pg_catalog.format(
            'SELECT public.customer_edit(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, v_deleted_custno, 'Should Not Save', 'COD'
        ),
        'P0002'
    );
    PERFORM pg_temp.assert_true(
        'deleted customer remains deleted after rejected edit',
        EXISTS (
            SELECT 1
              FROM public.customer AS customer
             WHERE customer.custno = v_deleted_custno
               AND customer.is_deleted
        )
    );

    v_user_restore_custno := pg_temp.next_test_custno();
    PERFORM pg_temp.expect_success(
        'create customer for User restore test',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, v_user_restore_custno, 'User Restore Test', 'COD'
        )
    );
    PERFORM pg_temp.expect_success(
        'soft-delete customer for User restore test',
        pg_catalog.format(
            'SELECT public.customer_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_user_restore_custno
        )
    );
    PERFORM pg_temp.expect_sqlstate(
        'restore is refused for User',
        pg_catalog.format(
            'SELECT public.customer_restore(%L::uuid, %L)',
            v_user_allowed_id::TEXT, v_user_restore_custno
        ),
        '42501'
    );
    PERFORM pg_temp.assert_true(
        'customer remains deleted after User restore is refused',
        EXISTS (
            SELECT 1
              FROM public.customer AS customer
             WHERE customer.custno = v_user_restore_custno
               AND customer.is_deleted
        )
    );

    v_admin_restore_custno := pg_temp.next_test_custno();
    PERFORM pg_temp.expect_success(
        'create customer for Admin restore test',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, v_admin_restore_custno, 'Admin Restore Test', 'COD'
        )
    );
    PERFORM pg_temp.expect_success(
        'soft-delete customer for Admin restore test',
        pg_catalog.format(
            'SELECT public.customer_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_admin_restore_custno
        )
    );
    PERFORM pg_temp.expect_success(
        'Admin restore succeeds',
        pg_catalog.format(
            'SELECT public.customer_restore(%L::uuid, %L)',
            v_admin_id::TEXT, v_admin_restore_custno
        )
    );
    PERFORM pg_temp.assert_customer_audit(
        'Admin restore permission',
        v_admin_restore_custno,
        'RESTORE',
        v_admin_id,
        v_audit_start_id
    );

    v_superadmin_restore_custno := pg_temp.next_test_custno();
    PERFORM pg_temp.expect_success(
        'create customer for Superadmin restore test',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT,
            v_superadmin_restore_custno,
            'Superadmin Restore',
            'COD'
        )
    );
    PERFORM pg_temp.expect_success(
        'soft-delete customer for Superadmin restore test',
        pg_catalog.format(
            'SELECT public.customer_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_superadmin_restore_custno
        )
    );
    PERFORM pg_temp.expect_success(
        'Superadmin restore succeeds',
        pg_catalog.format(
            'SELECT public.customer_restore(%L::uuid, %L)',
            v_superadmin_id::TEXT, v_superadmin_restore_custno
        )
    );
    PERFORM pg_temp.assert_customer_audit(
        'Superadmin restore permission',
        v_superadmin_restore_custno,
        'RESTORE',
        v_superadmin_id,
        v_audit_start_id
    );

    v_sales_custno := pg_temp.next_test_custno();
    PERFORM pg_temp.expect_success(
        'create customer for active-sales delete test',
        pg_catalog.format(
            'SELECT public.customer_add(%L::uuid, %L, %L, NULL, %L)',
            v_admin_id::TEXT, v_sales_custno, 'Active Sale Test', 'COD'
        )
    );
    v_transno := pg_temp.next_test_transno();
    PERFORM pg_temp.expect_success(
        'create test active sale',
        pg_catalog.format(
            'INSERT INTO public.sales (transno, salesdate, custno) VALUES (%L, CURRENT_DATE, %L)',
            v_transno, v_sales_custno
        )
    );
    PERFORM pg_temp.expect_sqlstate(
        'soft-delete is blocked by an active sale',
        pg_catalog.format(
            'SELECT public.customer_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_sales_custno
        ),
        'P0001'
    );
    PERFORM pg_temp.assert_true(
        'customer remains active after delete is blocked',
        EXISTS (
            SELECT 1
              FROM public.customer AS customer
             WHERE customer.custno = v_sales_custno
               AND NOT customer.is_deleted
        )
    );

    RAISE NOTICE 'PASS: all customer mutation RPC tests completed.';
END;
$test$;

ROLLBACK;
