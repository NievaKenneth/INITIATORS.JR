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

CREATE FUNCTION pg_temp.expect_employee_delete_block(
    p_test_name TEXT,
    p_actor_user_id UUID,
    p_empno TEXT
)
RETURNS VOID
LANGUAGE plpgsql
AS $test$
DECLARE
    v_actual_sqlstate TEXT;
    v_message TEXT;
BEGIN
    BEGIN
        PERFORM public.employee_soft_delete(p_actor_user_id, p_empno);
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS
            v_actual_sqlstate = RETURNED_SQLSTATE,
            v_message = MESSAGE_TEXT;
    END;

    IF v_actual_sqlstate IS DISTINCT FROM 'P0001'
       OR v_message !~ '^Cannot delete employee row: [0-9]+ active related record\(s\) still exist\.$' THEN
        RAISE EXCEPTION 'FAIL: % expected the active-related-record block, got %: %',
            p_test_name,
            COALESCE(v_actual_sqlstate, 'success'),
            COALESCE(v_message, 'statement did not raise an error');
    END IF;

    RAISE NOTICE 'PASS: % (%).', p_test_name, v_message;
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
    v_protected_empno TEXT;
    v_saved_sepdate DATE;
    v_saved_lastname TEXT;
    v_saved_firstname TEXT;
    v_saved_gender CHAR(1);
    v_saved_birthdate DATE;
    v_saved_hiredate DATE;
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
           'employee-lifecycle-' ||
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
            'employee-lifecycle-' || pg_catalog.replace(v_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', FALSE
        ),
        (
            v_superadmin_id, 'RPC', 'Superadmin',
            'employee-lifecycle-' || pg_catalog.replace(v_superadmin_id::TEXT, '-', '') || '@example.test',
            'superadmin', 'Active', FALSE
        ),
        (
            v_user_no_module_id, 'RPC', 'NoModule',
            'employee-lifecycle-' || pg_catalog.replace(v_user_no_module_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_no_right_id, 'RPC', 'NoRight',
            'employee-lifecycle-' || pg_catalog.replace(v_user_no_right_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_allowed_id, 'RPC', 'Allowed',
            'employee-lifecycle-' || pg_catalog.replace(v_user_allowed_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_inactive_admin_id, 'RPC', 'Inactive',
            'employee-lifecycle-' || pg_catalog.replace(v_inactive_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Inactive', FALSE
        ),
        (
            v_blocked_admin_id, 'RPC', 'Blocked',
            'employee-lifecycle-' || pg_catalog.replace(v_blocked_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', TRUE
        );

    INSERT INTO public.user_permission (user_id, right_code)
    VALUES
        (v_user_no_module_id, 'humanResources.employee.delete'),
        (v_user_no_module_id, 'humanResources.employee.edit'),
        (v_user_allowed_id, 'humanResources.employee.delete'),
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
               'employee_lifecycle_actor_context',
               'employee_soft_delete',
               'employee_restore',
               'employee_set_separation'
           ])
    LOOP
        v_function_count := v_function_count + 1;
        v_expected_security_definer :=
            v_function.proname <> 'employee_lifecycle_actor_context';
        v_expected_search_path :=
            CASE
                WHEN v_function.proname = 'employee_lifecycle_actor_context'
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
        'all four employee lifecycle functions exist',
        v_function_count = 4
    );

    SELECT COALESCE(MAX(audit_log.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit_log;

    PERFORM pg_temp.expect_sqlstate(
        'unknown actor is rejected',
        pg_catalog.format(
            'SELECT public.employee_soft_delete(%L::uuid, %L)',
            v_unknown_id::TEXT, '00001'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'inactive actor is rejected',
        pg_catalog.format(
            'SELECT public.employee_soft_delete(%L::uuid, %L)',
            v_inactive_admin_id::TEXT, '00001'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'blocked actor is rejected',
        pg_catalog.format(
            'SELECT public.employee_soft_delete(%L::uuid, %L)',
            v_blocked_admin_id::TEXT, '00001'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with delete right but no module access is rejected',
        pg_catalog.format(
            'SELECT public.employee_soft_delete(%L::uuid, %L)',
            v_user_no_module_id::TEXT, '00001'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with module access but no delete right is rejected',
        pg_catalog.format(
            'SELECT public.employee_soft_delete(%L::uuid, %L)',
            v_user_no_right_id::TEXT, '00001'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with module access but no edit right cannot set separation',
        pg_catalog.format(
            'SELECT public.employee_set_separation(%L::uuid, %L, %L::date)',
            v_user_no_right_id::TEXT, '00001', '2010-01-01'
        ),
        '42501'
    );

    SELECT employee.empno
      INTO v_protected_empno
      FROM public.employee AS employee
     WHERE NOT employee.is_deleted
       AND EXISTS (
           SELECT 1
             FROM public.jobhistory AS history
            WHERE history.empno = employee.empno
              AND NOT history.is_deleted
       )
     ORDER BY employee.empno
     LIMIT 1;

    PERFORM pg_temp.assert_true(
        'an active employee with active job history exists for the delete-block test',
        v_protected_empno IS NOT NULL
    );
    PERFORM pg_temp.expect_employee_delete_block(
        'active job history blocks employee soft delete',
        v_admin_id,
        v_protected_empno
    );

    v_empno := public.employee_add(
        v_admin_id,
        'Lifecycle Test',
        'Employee',
        'F',
        DATE '1980-01-01',
        DATE '2000-01-01'
    );

    SELECT employee.lastname,
           employee.firstname,
           employee.gender,
           employee.birthdate,
           employee.hiredate
      INTO v_saved_lastname,
           v_saved_firstname,
           v_saved_gender,
           v_saved_birthdate,
           v_saved_hiredate
      FROM public.employee AS employee
     WHERE employee.empno = v_empno;

    PERFORM pg_temp.expect_sqlstate(
        'separation before hire date is rejected',
        pg_catalog.format(
            'SELECT public.employee_set_separation(%L::uuid, %L, %L::date)',
            v_user_allowed_id::TEXT, v_empno, '1999-12-31'
        ),
        '22023'
    );

    PERFORM public.employee_set_separation(
        v_user_allowed_id,
        v_empno,
        DATE '2010-05-06'
    );

    PERFORM pg_temp.assert_true(
        'setting separation changes only sepdate',
        EXISTS (
            SELECT 1
              FROM public.employee AS employee
             WHERE employee.empno = v_empno
               AND employee.lastname = v_saved_lastname
               AND employee.firstname = v_saved_firstname
               AND employee.gender = v_saved_gender
               AND employee.birthdate = v_saved_birthdate
               AND employee.hiredate = v_saved_hiredate
               AND employee.sepdate = DATE '2010-05-06'
        )
    );
    PERFORM pg_temp.assert_employee_audit(
        'User separation edit',
        v_empno,
        'EDIT',
        v_user_allowed_id,
        v_audit_start_id
    );

    PERFORM public.employee_set_separation(
        v_user_allowed_id,
        v_empno,
        NULL
    );
    SELECT employee.sepdate
      INTO v_saved_sepdate
      FROM public.employee AS employee
     WHERE employee.empno = v_empno;
    PERFORM pg_temp.assert_true(
        'clearing separation date works',
        v_saved_sepdate IS NULL
    );

    PERFORM public.employee_set_separation(
        v_user_allowed_id,
        v_empno,
        DATE '2010-05-06'
    );
    PERFORM public.employee_soft_delete(v_user_allowed_id, v_empno);
    PERFORM pg_temp.assert_employee_audit(
        'User soft delete',
        v_empno,
        'DELETE',
        v_user_allowed_id,
        v_audit_start_id
    );

    PERFORM pg_temp.expect_sqlstate(
        'User cannot restore an employee',
        pg_catalog.format(
            'SELECT public.employee_restore(%L::uuid, %L)',
            v_user_allowed_id::TEXT, v_empno
        ),
        '42501'
    );

    PERFORM public.employee_restore(v_admin_id, v_empno);
    PERFORM pg_temp.assert_employee_audit(
        'Admin restore',
        v_empno,
        'RESTORE',
        v_admin_id,
        v_audit_start_id
    );

    PERFORM public.employee_soft_delete(v_admin_id, v_empno);
    PERFORM public.employee_restore(v_superadmin_id, v_empno);
    PERFORM pg_temp.assert_employee_audit(
        'Superadmin restore',
        v_empno,
        'RESTORE',
        v_superadmin_id,
        v_audit_start_id
    );

    SELECT employee.sepdate
      INTO v_saved_sepdate
      FROM public.employee AS employee
     WHERE employee.empno = v_empno;
    PERFORM pg_temp.assert_true(
        'restore preserves separation date',
        v_saved_sepdate = DATE '2010-05-06'
    );

    RAISE NOTICE 'PASS: all employee lifecycle RPC tests completed.';
END;
$test$;

ROLLBACK;
