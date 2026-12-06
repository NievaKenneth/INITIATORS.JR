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

CREATE FUNCTION pg_temp.assert_job_history_audit(
    p_test_name TEXT,
    p_empno TEXT,
    p_jobcode TEXT,
    p_effdate DATE,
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
    v_record_key TEXT;
BEGIN
    v_expected_actor :=
        pg_catalog.replace(p_actor_user_id::TEXT, '-', '');
    v_record_key :=
        p_empno || '|' || p_jobcode || '|' || p_effdate::TEXT;

    SELECT history.stamp
      INTO v_stamp
      FROM public.jobhistory AS history
     WHERE history.empno = p_empno
       AND history.jobcode = p_jobcode
       AND history.effdate = p_effdate;

    SELECT audit_log.action_by
      INTO v_action_by
      FROM public.audit_log AS audit_log
     WHERE audit_log.table_name = 'jobhistory'
       AND audit_log.action = p_action
       AND audit_log.record_key = v_record_key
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
    v_jobcode TEXT;
    v_other_jobcode TEXT;
    v_deptcode TEXT;
    v_other_deptcode TEXT;
    v_effdate DATE := DATE '2010-01-01';
    v_saved_salary NUMERIC;
    v_saved_deptcode TEXT;
    v_saved_jobcode TEXT;
    v_saved_effdate DATE;
    v_saved_is_deleted BOOLEAN;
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
           'job-history-rpc-' ||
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
            'job-history-rpc-' || pg_catalog.replace(v_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', FALSE
        ),
        (
            v_superadmin_id, 'RPC', 'Superadmin',
            'job-history-rpc-' || pg_catalog.replace(v_superadmin_id::TEXT, '-', '') || '@example.test',
            'superadmin', 'Active', FALSE
        ),
        (
            v_user_no_module_id, 'RPC', 'NoModule',
            'job-history-rpc-' || pg_catalog.replace(v_user_no_module_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_no_right_id, 'RPC', 'NoRight',
            'job-history-rpc-' || pg_catalog.replace(v_user_no_right_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_user_allowed_id, 'RPC', 'Allowed',
            'job-history-rpc-' || pg_catalog.replace(v_user_allowed_id::TEXT, '-', '') || '@example.test',
            'user', 'Active', FALSE
        ),
        (
            v_inactive_admin_id, 'RPC', 'Inactive',
            'job-history-rpc-' || pg_catalog.replace(v_inactive_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Inactive', FALSE
        ),
        (
            v_blocked_admin_id, 'RPC', 'Blocked',
            'job-history-rpc-' || pg_catalog.replace(v_blocked_admin_id::TEXT, '-', '') || '@example.test',
            'admin', 'Active', TRUE
        );

    INSERT INTO public.user_permission (user_id, right_code)
    VALUES
        (v_user_no_module_id, 'humanResources.jobHistory.add'),
        (v_user_allowed_id, 'humanResources.jobHistory.add'),
        (v_user_allowed_id, 'humanResources.jobHistory.edit'),
        (v_user_allowed_id, 'humanResources.jobHistory.delete');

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
               'job_history_actor_context',
               'job_history_add',
               'job_history_edit',
               'job_history_soft_delete',
               'job_history_restore'
           ])
    LOOP
        v_function_count := v_function_count + 1;
        v_expected_security_definer :=
            v_function.proname <> 'job_history_actor_context';
        v_expected_search_path :=
            CASE
                WHEN v_function.proname = 'job_history_actor_context'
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
        'all five job history functions exist',
        v_function_count = 5
    );

    SELECT job.jobcode
      INTO v_jobcode
      FROM public.job AS job
     WHERE NOT job.is_deleted
     ORDER BY job.jobcode
     LIMIT 1;
    SELECT job.jobcode
      INTO v_other_jobcode
      FROM public.job AS job
     WHERE NOT job.is_deleted
       AND job.jobcode <> v_jobcode
     ORDER BY job.jobcode
     LIMIT 1;
    SELECT department.deptcode
      INTO v_deptcode
      FROM public.department AS department
     WHERE NOT department.is_deleted
     ORDER BY department.deptcode
     LIMIT 1;
    SELECT department.deptcode
      INTO v_other_deptcode
      FROM public.department AS department
     WHERE NOT department.is_deleted
       AND department.deptcode <> v_deptcode
     ORDER BY department.deptcode
     LIMIT 1;

    PERFORM pg_temp.assert_true(
        'active jobs and departments are available',
        v_jobcode IS NOT NULL
        AND v_other_jobcode IS NOT NULL
        AND v_deptcode IS NOT NULL
        AND v_other_deptcode IS NOT NULL
    );

    SELECT COALESCE(MAX(audit_log.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit_log;

    PERFORM pg_temp.expect_sqlstate(
        'unknown actor is rejected',
        pg_catalog.format(
            'SELECT public.job_history_add(%L::uuid, %L, %L, %L::date, %L::numeric, %L)',
            v_unknown_id::TEXT, '00001', v_jobcode, v_effdate::TEXT, '1000', v_deptcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'inactive actor is rejected',
        pg_catalog.format(
            'SELECT public.job_history_add(%L::uuid, %L, %L, %L::date, %L::numeric, %L)',
            v_inactive_admin_id::TEXT, '00001', v_jobcode, v_effdate::TEXT, '1000', v_deptcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'blocked actor is rejected',
        pg_catalog.format(
            'SELECT public.job_history_add(%L::uuid, %L, %L, %L::date, %L::numeric, %L)',
            v_blocked_admin_id::TEXT, '00001', v_jobcode, v_effdate::TEXT, '1000', v_deptcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with Add right but no module access is rejected',
        pg_catalog.format(
            'SELECT public.job_history_add(%L::uuid, %L, %L, %L::date, %L::numeric, %L)',
            v_user_no_module_id::TEXT, '00001', v_jobcode, v_effdate::TEXT, '1000', v_deptcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'User with module access but no Add right is rejected',
        pg_catalog.format(
            'SELECT public.job_history_add(%L::uuid, %L, %L, %L::date, %L::numeric, %L)',
            v_user_no_right_id::TEXT, '00001', v_jobcode, v_effdate::TEXT, '1000', v_deptcode
        ),
        '42501'
    );

    v_empno := public.employee_add(
        v_admin_id,
        'Job History',
        'Test Employee',
        'M',
        DATE '1980-01-01',
        DATE '2000-01-01'
    );

    PERFORM pg_temp.expect_sqlstate(
        'effective date before hire date is rejected',
        pg_catalog.format(
            'SELECT public.job_history_add(%L::uuid, %L, %L, %L::date, %L::numeric, %L)',
            v_user_allowed_id::TEXT, v_empno, v_jobcode, '1999-12-31', '1000', v_deptcode
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'negative salary is rejected',
        pg_catalog.format(
            'SELECT public.job_history_add(%L::uuid, %L, %L, %L::date, %L::numeric, %L)',
            v_user_allowed_id::TEXT, v_empno, v_jobcode, v_effdate::TEXT, '-1', v_deptcode
        ),
        '22023'
    );

    PERFORM public.job_history_add(
        v_user_allowed_id,
        v_empno,
        v_jobcode,
        v_effdate,
        50000.00,
        v_deptcode
    );
    PERFORM pg_temp.assert_true(
        'job history add works',
        EXISTS (
            SELECT 1
              FROM public.jobhistory AS history
             WHERE history.empno = v_empno
               AND history.jobcode = v_jobcode
               AND history.effdate = v_effdate
               AND history.salary = 50000.00
               AND history.deptcode = v_deptcode
               AND NOT history.is_deleted
        )
    );
    PERFORM pg_temp.assert_job_history_audit(
        'User add',
        v_empno,
        v_jobcode,
        v_effdate,
        'ADD',
        v_user_allowed_id,
        v_audit_start_id
    );

    PERFORM pg_temp.expect_sqlstate(
        'duplicate effective date for the same employee is rejected',
        pg_catalog.format(
            'SELECT public.job_history_add(%L::uuid, %L, %L, %L::date, %L::numeric, %L)',
            v_user_allowed_id::TEXT, v_empno, v_other_jobcode, v_effdate::TEXT, '51000', v_deptcode
        ),
        '23505'
    );

    SELECT history.salary,
           history.deptcode,
           history.jobcode,
           history.effdate,
           history.is_deleted
      INTO v_saved_salary,
           v_saved_deptcode,
           v_saved_jobcode,
           v_saved_effdate,
           v_saved_is_deleted
      FROM public.jobhistory AS history
     WHERE history.empno = v_empno
       AND history.jobcode = v_jobcode
       AND history.effdate = v_effdate;

    PERFORM public.job_history_edit(
        v_user_allowed_id,
        v_empno,
        v_jobcode,
        v_effdate,
        52000.00,
        v_other_deptcode
    );

    PERFORM pg_temp.assert_true(
        'edit changes only salary and department',
        EXISTS (
            SELECT 1
              FROM public.jobhistory AS history
             WHERE history.empno = v_empno
               AND history.jobcode = v_saved_jobcode
               AND history.effdate = v_saved_effdate
               AND history.salary = 52000.00
               AND history.deptcode = v_other_deptcode
               AND history.is_deleted = v_saved_is_deleted
        )
    );
    PERFORM pg_temp.assert_job_history_audit(
        'User edit',
        v_empno,
        v_jobcode,
        v_effdate,
        'EDIT',
        v_user_allowed_id,
        v_audit_start_id
    );

    PERFORM public.job_history_soft_delete(
        v_user_allowed_id,
        v_empno,
        v_jobcode,
        v_effdate
    );
    PERFORM pg_temp.assert_job_history_audit(
        'User soft delete',
        v_empno,
        v_jobcode,
        v_effdate,
        'DELETE',
        v_user_allowed_id,
        v_audit_start_id
    );
    PERFORM pg_temp.expect_sqlstate(
        'User cannot restore job history',
        pg_catalog.format(
            'SELECT public.job_history_restore(%L::uuid, %L, %L, %L::date)',
            v_user_allowed_id::TEXT, v_empno, v_jobcode, v_effdate::TEXT
        ),
        '42501'
    );

    PERFORM public.job_history_restore(
        v_admin_id,
        v_empno,
        v_jobcode,
        v_effdate
    );
    PERFORM pg_temp.assert_true(
        'Admin restore marks the history row active',
        EXISTS (
            SELECT 1
              FROM public.jobhistory AS history
             WHERE history.empno = v_empno
               AND history.jobcode = v_jobcode
               AND history.effdate = v_effdate
               AND NOT history.is_deleted
        )
    );
    PERFORM pg_temp.assert_job_history_audit(
        'Admin restore',
        v_empno,
        v_jobcode,
        v_effdate,
        'RESTORE',
        v_admin_id,
        v_audit_start_id
    );

    RAISE NOTICE 'PASS: all job history mutation RPC tests completed.';
END;
$test$;

ROLLBACK;
