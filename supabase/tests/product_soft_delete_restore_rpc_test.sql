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

CREATE FUNCTION pg_temp.assert_product_audit(
    p_test_name TEXT,
    p_prodcode TEXT,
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

    SELECT product.stamp
      INTO v_stamp
      FROM public.product AS product
     WHERE product.prodcode = p_prodcode;

    SELECT audit_log.action_by
      INTO v_action_by
      FROM public.audit_log AS audit_log
     WHERE audit_log.table_name = 'product'
       AND audit_log.action = p_action
       AND audit_log.record_key = p_prodcode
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
    v_admin_prodcode TEXT;
    v_user_prodcode TEXT;
    v_superadmin_prodcode TEXT;
    v_price_blocked_prodcode TEXT;
    v_sales_blocked_prodcode TEXT;
    v_audit_start_id BIGINT;
    v_function RECORD;
    v_function_count INTEGER := 0;
    v_service_role_oid OID;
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
           'product-status-rpc-' ||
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
            'product-status-rpc-' || pg_catalog.replace(v_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', FALSE
        ),
        (
            v_superadmin_id, 'RPC', 'Superadmin',
            'product-status-rpc-' || pg_catalog.replace(v_superadmin_id::TEXT, '-', '') || '@example.test',
            'superadmin', 'Active', FALSE
        ),
        (
            v_user_no_module_id, 'RPC', 'NoModule',
            'product-status-rpc-' || pg_catalog.replace(v_user_no_module_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_no_right_id, 'RPC', 'NoRight',
            'product-status-rpc-' || pg_catalog.replace(v_user_no_right_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_allowed_id, 'RPC', 'Allowed',
            'product-status-rpc-' || pg_catalog.replace(v_user_allowed_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_inactive_admin_id, 'RPC', 'Inactive',
            'product-status-rpc-' || pg_catalog.replace(v_inactive_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Inactive', FALSE
        ),
        (
            v_blocked_admin_id, 'RPC', 'Blocked',
            'product-status-rpc-' || pg_catalog.replace(v_blocked_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', TRUE
        );

    INSERT INTO public.user_permission (user_id, right_code)
    VALUES
        (v_user_no_module_id, 'product.delete'),
        (v_user_allowed_id, 'product.delete');

    INSERT INTO public.user_module_permission (user_id, module_code)
    VALUES
        (v_user_no_right_id, 'products'),
        (v_user_allowed_id, 'products');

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
               'product_status_actor_context',
               'product_soft_delete',
               'product_restore'
           ])
    LOOP
        v_function_count := v_function_count + 1;
        v_expected_security_definer :=
            v_function.proname <> 'product_status_actor_context';
        v_expected_search_path :=
            CASE
                WHEN v_function.proname = 'product_status_actor_context'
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
        'all three product status functions exist',
        v_function_count = 3
    );

    SELECT COALESCE(MAX(audit_log.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit_log;

    PERFORM pg_temp.expect_sqlstate(
        'unknown actor is rejected',
        pg_catalog.format(
            'SELECT public.product_soft_delete(%L::uuid, %L)',
            v_unknown_id::TEXT, 'ZZ0001'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'inactive actor is rejected',
        pg_catalog.format(
            'SELECT public.product_soft_delete(%L::uuid, %L)',
            v_inactive_admin_id::TEXT, 'ZZ0001'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'blocked actor is rejected',
        pg_catalog.format(
            'SELECT public.product_restore(%L::uuid, %L)',
            v_blocked_admin_id::TEXT, 'ZZ0001'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'invalid product code is rejected',
        pg_catalog.format(
            'SELECT public.product_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, 'bad-code'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with delete right but no module access is rejected',
        pg_catalog.format(
            'SELECT public.product_soft_delete(%L::uuid, %L)',
            v_user_no_module_id::TEXT, 'ZZ0001'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with module access but no delete right is rejected',
        pg_catalog.format(
            'SELECT public.product_soft_delete(%L::uuid, %L)',
            v_user_no_right_id::TEXT, 'ZZ0001'
        ),
        '42501'
    );

    v_admin_prodcode := public.product_add(
        v_admin_id, 'RPC Status Admin Product', 'ea'
    );
    v_user_prodcode := public.product_add(
        v_admin_id, 'RPC Status User Product', 'pc'
    );
    v_superadmin_prodcode := public.product_add(
        v_admin_id, 'RPC Status Superadmin Product', 'pkg'
    );
    v_price_blocked_prodcode := public.product_add(
        v_admin_id, 'RPC Price Blocked Product', 'mtr'
    );
    v_sales_blocked_prodcode := public.product_add(
        v_admin_id, 'RPC Sales Blocked Product', 'ltr'
    );

    PERFORM public.product_soft_delete(v_admin_id, v_admin_prodcode);
    PERFORM pg_temp.assert_product_audit(
        'Admin delete',
        v_admin_prodcode,
        'DELETE',
        v_admin_id,
        v_audit_start_id
    );
    PERFORM pg_temp.expect_sqlstate(
        'already inactive product cannot be deleted',
        pg_catalog.format(
            'SELECT public.product_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_admin_prodcode
        ),
        'P0002'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User cannot restore a product even with delete right',
        pg_catalog.format(
            'SELECT public.product_restore(%L::uuid, %L)',
            v_user_allowed_id::TEXT, v_admin_prodcode
        ),
        '42501'
    );
    PERFORM public.product_restore(v_admin_id, v_admin_prodcode);
    PERFORM pg_temp.assert_product_audit(
        'Admin restore',
        v_admin_prodcode,
        'RESTORE',
        v_admin_id,
        v_audit_start_id
    );
    PERFORM pg_temp.expect_sqlstate(
        'already active product cannot be restored',
        pg_catalog.format(
            'SELECT public.product_restore(%L::uuid, %L)',
            v_admin_id::TEXT, v_admin_prodcode
        ),
        'P0002'
    );

    PERFORM public.product_soft_delete(v_user_allowed_id, v_user_prodcode);
    PERFORM pg_temp.assert_product_audit(
        'Authorized User delete',
        v_user_prodcode,
        'DELETE',
        v_user_allowed_id,
        v_audit_start_id
    );
    PERFORM public.product_soft_delete(v_superadmin_id, v_superadmin_prodcode);
    PERFORM pg_temp.assert_product_audit(
        'Superadmin delete',
        v_superadmin_prodcode,
        'DELETE',
        v_superadmin_id,
        v_audit_start_id
    );
    PERFORM public.product_restore(v_superadmin_id, v_superadmin_prodcode);
    PERFORM pg_temp.assert_product_audit(
        'Superadmin restore',
        v_superadmin_prodcode,
        'RESTORE',
        v_superadmin_id,
        v_audit_start_id
    );

    INSERT INTO public.pricehist (effdate, prodcode, unitprice)
    VALUES (DATE '2026-12-05', v_price_blocked_prodcode, 1.00);
    PERFORM pg_temp.expect_sqlstate(
        'active price blocks product deletion',
        pg_catalog.format(
            'SELECT public.product_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_price_blocked_prodcode
        ),
        'P0001'
    );
    UPDATE public.pricehist
       SET is_deleted = TRUE
     WHERE prodcode = v_price_blocked_prodcode
       AND effdate = DATE '2026-12-05';

    INSERT INTO public.salesdetail (transno, prodcode, quantity)
    VALUES ('TR000001', v_sales_blocked_prodcode, 1);
    PERFORM pg_temp.expect_sqlstate(
        'active sales line blocks product deletion',
        pg_catalog.format(
            'SELECT public.product_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_sales_blocked_prodcode
        ),
        'P0001'
    );

    PERFORM pg_temp.assert_true(
        'blocked products remain active',
        EXISTS (
            SELECT 1
              FROM public.product AS product
             WHERE product.prodcode IN (
                 v_price_blocked_prodcode,
                 v_sales_blocked_prodcode
             )
               AND NOT product.is_deleted
        )
    );

    RAISE NOTICE 'PASS: all product soft-delete and restore RPC tests completed.';
END;
$test$;

ROLLBACK;
