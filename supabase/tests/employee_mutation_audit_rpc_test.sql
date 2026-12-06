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

CREATE FUNCTION pg_temp.assert_employee_audit(
    p_test_name TEXT,
    p_empno TEXT,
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

    SELECT employee.stamp
      INTO v_stamp
      FROM public.employee AS employee
     WHERE employee.empno = p_empno;

    SELECT audit_log.action_by
      INTO v_action_by
      FROM public.audit_log AS audit_log
     WHERE audit_log.table_name = 'employee'
       AND audit_log.action = p_action
       AND audit_log.record_key = p_empno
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
    v_empno TEXT;
    v_expected_empno TEXT;
    v_expected_number INTEGER;
    v_saved_empno TEXT;
    v_saved_sepdate DATE;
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
           'employee-rpc-' ||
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
            'employee-rpc-' || pg_catalog.replace(v_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', FALSE
        ),
        (
            v_superadmin_id, 'RPC', 'Superadmin',
            'employee-rpc-' || pg_catalog.replace(v_superadmin_id::TEXT, '-', '') || '@example.test',
            'superadmin', 'Active', FALSE
        ),
        (
            v_user_no_module_id, 'RPC', 'NoModule',
            'employee-rpc-' || pg_catalog.replace(v_user_no_module_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_no_right_id, 'RPC', 'NoRight',
            'employee-rpc-' || pg_catalog.replace(v_user_no_right_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_allowed_id, 'RPC', 'Allowed',
            'employee-rpc-' || pg_catalog.replace(v_user_allowed_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_inactive_admin_id, 'RPC', 'Inactive',
            'employee-rpc-' || pg_catalog.replace(v_inactive_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Inactive', FALSE
        ),
        (
            v_blocked_admin_id, 'RPC', 'Blocked',
            'employee-rpc-' || pg_catalog.replace(v_blocked_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', TRUE
        );

    INSERT INTO public.user_permission (user_id, right_code)
    VALUES
        (v_user_no_module_id, 'humanResources.employee.add'),
        (v_user_no_module_id, 'humanResources.employee.edit'),
        (v_user_allowed_id, 'humanResources.employee.add'),
        (v_user_allowed_id, 'humanResources.employee.edit');

    INSERT INTO public.user_module_permission (user_id, module_code)
    VALUES
        (v_user_no_right_id, 'hr'),
        (v_user_allowed_id, 'hr');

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
               'employee_actor_context',
               'employee_add',
               'employee_edit'
           ])
    LOOP
        v_function_count := v_function_count + 1;
        v_expected_security_definer :=
            v_function.proname <> 'employee_actor_context';
        v_expected_search_path :=
            CASE
                WHEN v_function.proname = 'employee_actor_context'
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
        'all three employee functions exist',
        v_function_count = 3
    );

    SELECT COALESCE(MAX(audit_log.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit_log;

    PERFORM pg_temp.expect_sqlstate(
        'unknown actor is rejected',
        pg_catalog.format(
            'SELECT public.employee_add(%L::uuid, %L, %L, %L, %L::date, %L::date)',
            v_unknown_id::TEXT, 'Test', 'Actor', 'M', '1980-01-01', '2000-01-01'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'inactive actor is rejected',
        pg_catalog.format(
            'SELECT public.employee_add(%L::uuid, %L, %L, %L, %L::date, %L::date)',
            v_inactive_admin_id::TEXT, 'Test', 'Actor', 'M', '1980-01-01', '2000-01-01'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'blocked actor is rejected',
        pg_catalog.format(
            'SELECT public.employee_edit(%L::uuid, %L, %L, %L, %L, %L::date, %L::date)',
            v_blocked_admin_id::TEXT, '00001', 'Test', 'Actor', 'M', '1980-01-01', '2000-01-01'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with right but no module access is rejected',
        pg_catalog.format(
            'SELECT public.employee_add(%L::uuid, %L, %L, %L, %L::date, %L::date)',
            v_user_no_module_id::TEXT, 'Test', 'Actor', 'M', '1980-01-01', '2000-01-01'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with module access but no right is rejected',
        pg_catalog.format(
            'SELECT public.employee_add(%L::uuid, %L, %L, %L, %L::date, %L::date)',
            v_user_no_right_id::TEXT, 'Test', 'Actor', 'M', '1980-01-01', '2000-01-01'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'invalid gender is rejected',
        pg_catalog.format(
            'SELECT public.employee_add(%L::uuid, %L, %L, %L, %L::date, %L::date)',
            v_admin_id::TEXT, 'Test', 'Actor', 'X', '1980-01-01', '2000-01-01'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'hire date before birth date is rejected',
        pg_catalog.format(
            'SELECT public.employee_add(%L::uuid, %L, %L, %L, %L::date, %L::date)',
            v_admin_id::TEXT, 'Test', 'Actor', 'M', '2000-01-01', '1999-12-31'
        ),
        '22023'
    );

    SELECT pg_catalog.lpad(
               (COALESCE(MAX(employee.empno::INTEGER), 0) + 1)::TEXT,
               5,
               '0'
           )
      INTO v_expected_empno
      FROM public.employee AS employee
     WHERE employee.empno ~ '^[0-9]{5}$';

    v_empno := public.employee_add(
        v_admin_id,
        'Test Last',
        'Test First',
        'F',
        DATE '1980-01-01',
        DATE '2000-01-01'
    );

    PERFORM pg_temp.assert_true(
        'next employee number is assigned and zero padded',
        v_empno = v_expected_empno
    );
    PERFORM pg_temp.assert_employee_audit(
        'Admin add',
        v_empno,
        'ADD',
        v_admin_id,
        v_audit_start_id
    );

    PERFORM pg_catalog.set_config(
        'app.username',
        pg_catalog.replace(v_admin_id::TEXT, '-', ''),
        TRUE
    );
    UPDATE public.employee
       SET sepdate = DATE '2015-01-02'
     WHERE empno = v_empno;

    PERFORM public.employee_edit(
        v_admin_id,
        v_empno,
        'Updated Last',
        'Updated First',
        'M',
        DATE '1981-02-03',
        DATE '2001-04-05'
    );

    SELECT employee.empno, employee.sepdate
      INTO v_saved_empno, v_saved_sepdate
      FROM public.employee AS employee
     WHERE employee.empno = v_empno;

    PERFORM pg_temp.assert_true(
        'edit preserves employee number and separation date',
        v_saved_empno = v_empno
        AND v_saved_sepdate = DATE '2015-01-02'
    );
    PERFORM pg_temp.assert_employee_audit(
        'Admin edit',
        v_empno,
        'EDIT',
        v_admin_id,
        v_audit_start_id
    );

    RAISE NOTICE 'PASS: all employee mutation RPC tests completed.';
END;
$test$;

ROLLBACK;
