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

CREATE FUNCTION pg_temp.next_test_deptcode()
RETURNS TEXT
LANGUAGE plpgsql
AS $test$
DECLARE
    v_deptcode TEXT;
BEGIN
    LOOP
        v_deptcode :=
            'T' || pg_catalog.upper(
                pg_catalog.substr(
                    pg_catalog.replace(pg_catalog.gen_random_uuid()::TEXT, '-', ''),
                    1,
                    2
                )
            );
        EXIT WHEN NOT EXISTS (
            SELECT 1
              FROM public.department
             WHERE deptcode = v_deptcode
        );
    END LOOP;

    RETURN v_deptcode;
END;
$test$;

CREATE FUNCTION pg_temp.assert_department_audit(
    p_test_name TEXT,
    p_deptcode TEXT,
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

    SELECT department.stamp
      INTO v_stamp
      FROM public.department AS department
     WHERE department.deptcode = p_deptcode;

    SELECT audit_log.action_by
      INTO v_action_by
      FROM public.audit_log AS audit_log
     WHERE audit_log.table_name = 'department'
       AND audit_log.action = p_action
       AND audit_log.record_key = p_deptcode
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
    v_admin_deptcode TEXT;
    v_user_deptcode TEXT;
    v_superadmin_deptcode TEXT;
    v_blocked_deptcode TEXT;
    v_effdate DATE;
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
           'department-rpc-' ||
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
            'department-rpc-' || pg_catalog.replace(v_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', FALSE
        ),
        (
            v_superadmin_id, 'RPC', 'Superadmin',
            'department-rpc-' || pg_catalog.replace(v_superadmin_id::TEXT, '-', '') || '@example.test',
            'superadmin', 'Active', FALSE
        ),
        (
            v_user_no_module_id, 'RPC', 'NoModule',
            'department-rpc-' || pg_catalog.replace(v_user_no_module_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_no_right_id, 'RPC', 'NoRight',
            'department-rpc-' || pg_catalog.replace(v_user_no_right_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_allowed_id, 'RPC', 'Allowed',
            'department-rpc-' || pg_catalog.replace(v_user_allowed_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_inactive_admin_id, 'RPC', 'Inactive',
            'department-rpc-' || pg_catalog.replace(v_inactive_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Inactive', FALSE
        ),
        (
            v_blocked_admin_id, 'RPC', 'Blocked',
            'department-rpc-' || pg_catalog.replace(v_blocked_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', TRUE
        );

    INSERT INTO public.user_permission (user_id, right_code)
    VALUES
        (v_user_no_module_id, 'humanResources.department.add'),
        (v_user_no_module_id, 'humanResources.department.edit'),
        (v_user_no_module_id, 'humanResources.department.delete'),
        (v_user_allowed_id, 'humanResources.department.add'),
        (v_user_allowed_id, 'humanResources.department.edit'),
        (v_user_allowed_id, 'humanResources.department.delete');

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
               'department_actor_context',
               'department_add',
               'department_edit',
               'department_soft_delete',
               'department_restore'
           ])
    LOOP
        v_function_count := v_function_count + 1;
        v_expected_security_definer :=
            v_function.proname <> 'department_actor_context';
        v_expected_search_path :=
            CASE
                WHEN v_function.proname = 'department_actor_context'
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
        'all five department functions exist',
        v_function_count = 5
    );

    SELECT COALESCE(MAX(audit_log.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit_log;

    PERFORM pg_temp.expect_sqlstate(
        'unknown actor is rejected',
        pg_catalog.format(
            'SELECT public.department_add(%L::uuid, %L, %L)',
            v_unknown_id::TEXT, 'T01', 'Unknown Actor'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'inactive actor is rejected',
        pg_catalog.format(
            'SELECT public.department_add(%L::uuid, %L, %L)',
            v_inactive_admin_id::TEXT, 'T02', 'Inactive Actor'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'blocked actor is rejected',
        pg_catalog.format(
            'SELECT public.department_edit(%L::uuid, %L, %L)',
            v_blocked_admin_id::TEXT, 'IT', 'Blocked Actor'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with right but no module access is rejected',
        pg_catalog.format(
            'SELECT public.department_add(%L::uuid, %L, %L)',
            v_user_no_module_id::TEXT, 'T03', 'No Module'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with module access but no right is rejected',
        pg_catalog.format(
            'SELECT public.department_add(%L::uuid, %L, %L)',
            v_user_no_right_id::TEXT, 'T04', 'No Right'
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'one-character department code is rejected',
        pg_catalog.format(
            'SELECT public.department_add(%L::uuid, %L, %L)',
            v_admin_id::TEXT, 'I', 'Invalid Code'
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'duplicate department code is rejected',
        pg_catalog.format(
            'SELECT public.department_add(%L::uuid, %L, %L)',
            v_admin_id::TEXT, 'IT', 'Duplicate Code'
        ),
        '23505'
    );

    v_admin_deptcode := pg_temp.next_test_deptcode();
    PERFORM public.department_add(
        v_admin_id, v_admin_deptcode, 'RPC Admin Department'
    );
    PERFORM pg_temp.assert_department_audit(
        'Admin add',
        v_admin_deptcode,
        'ADD',
        v_admin_id,
        v_audit_start_id
    );
    PERFORM public.department_edit(
        v_admin_id, v_admin_deptcode, 'Edited Department'
    );
    PERFORM pg_temp.assert_department_audit(
        'Admin edit',
        v_admin_deptcode,
        'EDIT',
        v_admin_id,
        v_audit_start_id
    );

    v_user_deptcode := pg_temp.next_test_deptcode();
    PERFORM public.department_add(
        v_user_allowed_id, v_user_deptcode, 'RPC User Department'
    );
    PERFORM pg_temp.assert_department_audit(
        'Authorized User add',
        v_user_deptcode,
        'ADD',
        v_user_allowed_id,
        v_audit_start_id
    );
    PERFORM public.department_soft_delete(v_user_allowed_id, v_user_deptcode);
    PERFORM pg_temp.assert_department_audit(
        'Authorized User delete',
        v_user_deptcode,
        'DELETE',
        v_user_allowed_id,
        v_audit_start_id
    );
    PERFORM pg_temp.expect_sqlstate(
        'User cannot restore a department',
        pg_catalog.format(
            'SELECT public.department_restore(%L::uuid, %L)',
            v_user_allowed_id::TEXT, v_user_deptcode
        ),
        '42501'
    );
    PERFORM public.department_restore(v_admin_id, v_user_deptcode);
    PERFORM pg_temp.assert_department_audit(
        'Admin restore',
        v_user_deptcode,
        'RESTORE',
        v_admin_id,
        v_audit_start_id
    );

    v_superadmin_deptcode := pg_temp.next_test_deptcode();
    PERFORM public.department_add(
        v_admin_id, v_superadmin_deptcode, 'Restore Department'
    );
    PERFORM public.department_soft_delete(v_admin_id, v_superadmin_deptcode);
    PERFORM public.department_restore(v_superadmin_id, v_superadmin_deptcode);
    PERFORM pg_temp.assert_department_audit(
        'Superadmin restore',
        v_superadmin_deptcode,
        'RESTORE',
        v_superadmin_id,
        v_audit_start_id
    );

    v_blocked_deptcode := pg_temp.next_test_deptcode();
    PERFORM public.department_add(
        v_admin_id, v_blocked_deptcode, 'History Block Dept'
    );

    SELECT COALESCE(MAX(jobhistory.effdate), DATE '2000-01-01') + 1
      INTO v_effdate
      FROM public.jobhistory AS jobhistory
     WHERE jobhistory.empno = '00001'
       AND jobhistory.jobcode = 'PR1';

    INSERT INTO public.jobhistory (
        empno,
        jobcode,
        effdate,
        salary,
        deptcode
    )
    VALUES (
        '00001',
        'PR1',
        v_effdate,
        1,
        v_blocked_deptcode
    );

    PERFORM pg_temp.expect_sqlstate(
        'active job history blocks department deletion',
        pg_catalog.format(
            'SELECT public.department_soft_delete(%L::uuid, %L)',
            v_admin_id::TEXT, v_blocked_deptcode
        ),
        'P0001'
    );
    PERFORM pg_temp.assert_true(
        'department with active job history remains active',
        EXISTS (
            SELECT 1
              FROM public.department AS department
             WHERE department.deptcode = v_blocked_deptcode
               AND NOT department.is_deleted
        )
    );

    RAISE NOTICE 'PASS: all department mutation RPC tests completed.';
END;
$test$;

ROLLBACK;
