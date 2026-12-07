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

DO $test$
DECLARE
    v_function_oid OID := pg_catalog.to_regprocedure(
        'public.fn_audit_log_page(text,text,text,text,date,date,integer,integer)'
    );
    v_actor TEXT := 'audit_' || pg_catalog.substr(
        pg_catalog.replace(pg_catalog.gen_random_uuid()::TEXT, '-', ''),
        1,
        8
    );
    v_transno TEXT := 'TR' || pg_catalog.lpad(
        pg_catalog.floor(pg_catalog.random() * 1000000)::INTEGER::TEXT,
        6,
        '0'
    );
    v_orno TEXT := 'OR' || pg_catalog.lpad(
        pg_catalog.floor(pg_catalog.random() * 1000000)::INTEGER::TEXT,
        6,
        '0'
    );
    v_custno TEXT := 'C' || pg_catalog.substr(
        pg_catalog.replace(pg_catalog.gen_random_uuid()::TEXT, '-', ''),
        1,
        4
    );
    v_add_id BIGINT;
    v_edit_id BIGINT;
    v_delete_id BIGINT;
    v_restore_id BIGINT;
    v_count BIGINT;
    v_row_count BIGINT;
    v_ids BIGINT[];
    v_old_value TEXT;
    v_new_value TEXT;
    v_is_null BOOLEAN;
    v_privilege TEXT;
    v_role TEXT;
BEGIN
    PERFORM pg_temp.assert_true(
        'audit page function exists and only service_role can execute it',
        v_function_oid IS NOT NULL
        AND pg_catalog.has_function_privilege(
            'service_role'::NAME, v_function_oid, 'EXECUTE'
        )
        AND NOT pg_catalog.has_function_privilege(
            'anon'::NAME, v_function_oid, 'EXECUTE'
        )
        AND NOT pg_catalog.has_function_privilege(
            'authenticated'::NAME, v_function_oid, 'EXECUTE'
        )
        AND NOT EXISTS (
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
        'service_role can read audit_log',
        pg_catalog.has_table_privilege(
            'service_role'::NAME, 'public.audit_log'::REGCLASS, 'SELECT'
        )
    );
    FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        FOREACH v_privilege IN ARRAY ARRAY[
            'SELECT', 'INSERT', 'UPDATE', 'DELETE',
            'TRUNCATE', 'REFERENCES', 'TRIGGER'
        ] LOOP
            PERFORM pg_temp.assert_true(
                format('audit_log denies %s to %s', v_privilege, v_role),
                NOT pg_catalog.has_table_privilege(
                    v_role::NAME,
                    'public.audit_log'::REGCLASS,
                    v_privilege
                )
            );
        END LOOP;
    END LOOP;
    PERFORM pg_temp.assert_true(
        'audit_log denies all table privileges to PUBLIC',
        NOT EXISTS (
            SELECT 1
              FROM pg_catalog.pg_class AS relation
              CROSS JOIN LATERAL pg_catalog.aclexplode(
                  COALESCE(
                      relation.relacl,
                      pg_catalog.acldefault('r', relation.relowner)
                  )
              ) AS acl
             WHERE relation.oid = 'public.audit_log'::REGCLASS
               AND acl.grantee = 0
               AND acl.privilege_type IN (
                   'SELECT', 'INSERT', 'UPDATE', 'DELETE',
                   'TRUNCATE', 'REFERENCES', 'TRIGGER'
               )
        )
    );

    INSERT INTO public.audit_log (
        table_name, action, record_key, old_values, new_values, action_by, action_at
    )
    VALUES (
        'sales',
        'ADD',
        v_transno,
        NULL,
        pg_catalog.jsonb_build_object(
            'transno', v_transno,
            'custno', v_custno,
            'salesdate', '2026-03-01'
        ),
        v_actor,
        TIMESTAMPTZ '2026-03-01 10:00:00+08'
    )
    RETURNING audit_id INTO v_add_id;

    INSERT INTO public.audit_log (
        table_name, action, record_key, old_values, new_values, action_by, action_at
    )
    VALUES (
        'sales',
        'EDIT',
        v_transno,
        pg_catalog.jsonb_build_object('custno', v_custno),
        pg_catalog.jsonb_build_object('custno', 'C0002'),
        v_actor,
        TIMESTAMPTZ '2026-03-02 00:00:00+08'
    )
    RETURNING audit_id INTO v_edit_id;

    INSERT INTO public.audit_log (
        table_name, action, record_key, old_values, new_values, action_by, action_at
    )
    VALUES (
        'payment',
        'DELETE',
        v_orno,
        pg_catalog.jsonb_build_object('orno', v_orno, 'amount', 12.5),
        NULL,
        v_actor,
        TIMESTAMPTZ '2026-03-03 23:59:00+08'
    )
    RETURNING audit_id INTO v_delete_id;

    INSERT INTO public.audit_log (
        table_name, action, record_key, old_values, new_values, action_by, action_at
    )
    VALUES (
        'customer',
        'RESTORE',
        v_custno,
        pg_catalog.jsonb_build_object('is_deleted', TRUE),
        pg_catalog.jsonb_build_object('is_deleted', FALSE),
        v_actor,
        TIMESTAMPTZ '2026-03-04 00:00:00+08'
    )
    RETURNING audit_id INTO v_restore_id;

    SELECT COUNT(*)::BIGINT, MAX(result.total_count)
      INTO v_row_count, v_count
      FROM public.fn_audit_log_page(
          'payment', NULL, v_actor, NULL, NULL, NULL, 25, 0
      ) AS result
     WHERE result.audit_id IS NOT NULL;
    PERFORM pg_temp.assert_true(
        'table filter returns only the payment entry',
        v_row_count = 1 AND v_count = 1
    );

    SELECT COUNT(*)::BIGINT, MAX(result.total_count)
      INTO v_row_count, v_count
      FROM public.fn_audit_log_page(
          NULL, 'DELETE', v_actor, NULL, NULL, NULL, 25, 0
      ) AS result
     WHERE result.audit_id IS NOT NULL;
    PERFORM pg_temp.assert_true(
        'action filter returns only the delete entry',
        v_row_count = 1 AND v_count = 1
    );

    SELECT COUNT(*)::BIGINT, MAX(result.total_count)
      INTO v_row_count, v_count
      FROM public.fn_audit_log_page(
          NULL, NULL, v_actor, NULL, NULL, NULL, 25, 0
      ) AS result
     WHERE result.audit_id IS NOT NULL;
    PERFORM pg_temp.assert_true(
        'user filter finds all matching actor entries',
        v_row_count = 4 AND v_count = 4
    );

    SELECT COUNT(*)::BIGINT, MAX(result.total_count)
      INTO v_row_count, v_count
      FROM public.fn_audit_log_page(
          NULL, NULL, v_actor, v_transno, NULL, NULL, 25, 0
      ) AS result
     WHERE result.audit_id IS NOT NULL;
    PERFORM pg_temp.assert_true(
        'record key filter finds both sale changes',
        v_row_count = 2 AND v_count = 2
    );

    SELECT COUNT(*)::BIGINT, MAX(result.total_count)
      INTO v_row_count, v_count
      FROM public.fn_audit_log_page(
          NULL,
          NULL,
          v_actor,
          NULL,
          DATE '2026-03-02',
          DATE '2026-03-03',
          25,
          0
      ) AS result
     WHERE result.audit_id IS NOT NULL;
    PERFORM pg_temp.assert_true(
        'inclusive Manila date range returns both boundary entries',
        v_row_count = 2 AND v_count = 2
    );

    SELECT COUNT(*)::BIGINT, MAX(result.total_count)
      INTO v_row_count, v_count
      FROM public.fn_audit_log_page(
          NULL, NULL, v_actor, NULL, DATE '2026-03-04', NULL, 25, 0
      ) AS result
     WHERE result.audit_id IS NOT NULL;
    PERFORM pg_temp.assert_true(
        'From date filter includes its Manila-local day',
        v_row_count = 1 AND v_count = 1
    );

    SELECT COUNT(*)::BIGINT, MAX(result.total_count)
      INTO v_row_count, v_count
      FROM public.fn_audit_log_page(
          NULL, NULL, v_actor, NULL, NULL, DATE '2026-03-01', 25, 0
      ) AS result
     WHERE result.audit_id IS NOT NULL;
    PERFORM pg_temp.assert_true(
        'To date filter includes its Manila-local day',
        v_row_count = 1 AND v_count = 1
    );

    SELECT pg_catalog.array_agg(
               result.audit_id ORDER BY result.action_at DESC, result.audit_id DESC
           ),
           MAX(result.total_count)
      INTO v_ids, v_count
      FROM public.fn_audit_log_page(
          NULL, NULL, v_actor, NULL, NULL, NULL, 2, 0
      ) AS result
     WHERE result.audit_id IS NOT NULL;
    PERFORM pg_temp.assert_true(
        'first page has two newest rows and full total count',
        v_ids = ARRAY[v_restore_id, v_delete_id] AND v_count = 4
    );

    SELECT pg_catalog.array_agg(
               result.audit_id ORDER BY result.action_at DESC, result.audit_id DESC
           ),
           MAX(result.total_count)
      INTO v_ids, v_count
      FROM public.fn_audit_log_page(
          NULL, NULL, v_actor, NULL, NULL, NULL, 2, 2
      ) AS result
     WHERE result.audit_id IS NOT NULL;
    PERFORM pg_temp.assert_true(
        'second page returns older rows and retains full total count',
        v_ids = ARRAY[v_edit_id, v_add_id] AND v_count = 4
    );

    SELECT result.old_values ->> 'custno',
           result.new_values ->> 'custno'
      INTO v_old_value, v_new_value
      FROM public.fn_audit_log_page(
          'sales', 'EDIT', v_actor, v_transno, NULL, NULL, 25, 0
      ) AS result
     WHERE result.audit_id = v_edit_id;
    PERFORM pg_temp.assert_true(
        'old and new values are returned for a changed entry',
        v_old_value = v_custno AND v_new_value = 'C0002'
    );

    SELECT COUNT(*) FILTER (WHERE result.audit_id IS NOT NULL),
           MAX(result.total_count),
           BOOL_AND(result.audit_id IS NULL)
      INTO v_row_count, v_count, v_is_null
      FROM public.fn_audit_log_page(
          'sales', 'RESTORE', v_actor, v_transno, NULL, NULL, 25, 0
      ) AS result;
    PERFORM pg_temp.assert_true(
        'empty result returns a zero-count sentinel row',
        v_row_count = 0 AND v_count = 0 AND v_is_null
    );

    PERFORM pg_temp.expect_sqlstate(
        'invalid table filter is rejected',
        'SELECT * FROM public.fn_audit_log_page(''not_a_table'', NULL, NULL, NULL, NULL, NULL, 25, 0)',
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'invalid action filter is rejected',
        'SELECT * FROM public.fn_audit_log_page(NULL, ''VIEW'', NULL, NULL, NULL, NULL, 25, 0)',
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'reversed date range is rejected',
        'SELECT * FROM public.fn_audit_log_page(NULL, NULL, NULL, NULL, DATE ''2026-03-04'', DATE ''2026-03-01'', 25, 0)',
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'invalid page size is rejected',
        'SELECT * FROM public.fn_audit_log_page(NULL, NULL, NULL, NULL, NULL, NULL, 0, 0)',
        '22023'
    );
END;
$test$;

ROLLBACK;
