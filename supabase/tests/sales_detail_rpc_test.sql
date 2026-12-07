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
            SELECT 1 FROM public.customer AS customer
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
            SELECT 1 FROM public.employee AS employee
             WHERE employee.empno = v_empno
        );
    END LOOP;

    RETURN v_empno;
END;
$test$;

CREATE FUNCTION pg_temp.next_test_prodcode()
RETURNS TEXT
LANGUAGE plpgsql
AS $test$
DECLARE
    v_prodcode TEXT;
BEGIN
    LOOP
        v_prodcode := pg_catalog.upper(
            pg_catalog.substr(
                pg_catalog.replace(pg_catalog.gen_random_uuid()::TEXT, '-', ''),
                1,
                6
            )
        );
        EXIT WHEN NOT EXISTS (
            SELECT 1 FROM public.product AS product
             WHERE product.prodcode = v_prodcode
        );
    END LOOP;

    RETURN v_prodcode;
END;
$test$;

CREATE FUNCTION pg_temp.assert_line_audit(
    p_test_name TEXT,
    p_transno TEXT,
    p_prodcode TEXT,
    p_action TEXT,
    p_actor_user_id UUID,
    p_audit_after BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
AS $test$
DECLARE
    v_stamp TEXT;
    v_action_by TEXT;
    v_actor TEXT := pg_catalog.replace(p_actor_user_id::TEXT, '-', '');
BEGIN
    SELECT detail.stamp, audit.action_by
      INTO v_stamp, v_action_by
      FROM public.salesdetail AS detail
      JOIN public.audit_log AS audit
        ON audit.audit_id = (
            SELECT pg_catalog.max(recent.audit_id)
              FROM public.audit_log AS recent
             WHERE recent.table_name = 'salesdetail'
               AND recent.record_key = p_transno || '|' || p_prodcode
               AND recent.action = p_action
               AND recent.audit_id > p_audit_after
        )
     WHERE detail.transno = p_transno
       AND detail.prodcode = p_prodcode;

    PERFORM pg_temp.assert_true(
        p_test_name,
        v_stamp LIKE p_action || ' ' || v_actor || ' %'
        AND v_action_by = v_actor
    );
END;
$test$;

DO $test$
DECLARE
    v_user_no_right UUID := pg_catalog.gen_random_uuid();
    v_user_view_only UUID := pg_catalog.gen_random_uuid();
    v_user_no_module UUID := pg_catalog.gen_random_uuid();
    v_user_action_no_view UUID := pg_catalog.gen_random_uuid();
    v_user_allowed UUID := pg_catalog.gen_random_uuid();
    v_custno TEXT;
    v_empno TEXT;
    v_prodcode TEXT;
    v_no_price_prodcode TEXT;
    v_null_price_prodcode TEXT;
    v_inactive_prodcode TEXT;
    v_old_transno TEXT;
    v_new_transno TEXT;
    v_no_price_transno TEXT;
    v_deleted_transno TEXT;
    v_price NUMERIC;
    v_quantity NUMERIC;
    v_audit_start_id BIGINT;
    v_function_name TEXT;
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
           'sales-detail-rpc-' ||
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
          v_user_no_module,
          v_user_action_no_view,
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
           'SalesDetail',
           'sales-detail-rpc-' ||
               pg_catalog.replace(test_user.user_id::TEXT, '-', '') ||
               '@example.test',
           'user',
           'Active',
           FALSE
      FROM unnest(ARRAY[
          v_user_no_right,
          v_user_view_only,
          v_user_no_module,
          v_user_action_no_view,
          v_user_allowed
      ]) AS test_user(user_id);

    INSERT INTO public.user_module_permission (user_id, module_code)
    VALUES
        (v_user_no_right, 'sales'),
        (v_user_view_only, 'sales'),
        (v_user_action_no_view, 'sales'),
        (v_user_allowed, 'sales');

    INSERT INTO public.user_permission (user_id, right_code)
    VALUES
        (v_user_view_only, 'sales.saleDetail.view'),
        (v_user_no_module, 'sales.saleDetail.view'),
        (v_user_no_module, 'sales.saleDetail.add'),
        (v_user_no_module, 'sales.saleDetail.edit'),
        (v_user_no_module, 'sales.saleDetail.delete'),
        (v_user_action_no_view, 'sales.saleDetail.add'),
        (v_user_action_no_view, 'sales.saleDetail.edit'),
        (v_user_action_no_view, 'sales.saleDetail.delete'),
        (v_user_allowed, 'sales.sale.add'),
        (v_user_allowed, 'sales.saleDetail.view'),
        (v_user_allowed, 'sales.saleDetail.add'),
        (v_user_allowed, 'sales.saleDetail.edit'),
        (v_user_allowed, 'sales.saleDetail.delete');

    v_custno := pg_temp.next_test_custno();
    INSERT INTO public.customer (custno, custname, payterm)
    VALUES (v_custno, 'RPC Sale Customer', 'COD');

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
        v_empno, 'RPC', 'Sales', 'F',
        DATE '1980-01-01', DATE '2000-01-01', NULL
    );

    v_prodcode := pg_temp.next_test_prodcode();
    INSERT INTO public.product (prodcode, description, unit)
    VALUES (v_prodcode, 'RPC Historical', 'ea');

    INSERT INTO public.pricehist (effdate, prodcode, unitprice)
    VALUES
        (DATE '2022-01-01', v_prodcode, 10.00),
        (DATE '2023-01-01', v_prodcode, 15.00);

    v_no_price_prodcode := pg_temp.next_test_prodcode();
    INSERT INTO public.product (prodcode, description, unit)
    VALUES (v_no_price_prodcode, 'RPC Future Price', 'pc');

    INSERT INTO public.pricehist (effdate, prodcode, unitprice)
    VALUES (DATE '2023-01-01', v_no_price_prodcode, 25.00);

    v_null_price_prodcode := pg_temp.next_test_prodcode();
    INSERT INTO public.product (prodcode, description, unit)
    VALUES (v_null_price_prodcode, 'RPC Null Price', 'ea');
    INSERT INTO public.pricehist (effdate, prodcode, unitprice)
    VALUES
        (DATE '2022-01-01', v_null_price_prodcode, 10.00),
        (DATE '2023-01-01', v_null_price_prodcode, NULL);

    v_inactive_prodcode := pg_temp.next_test_prodcode();
    INSERT INTO public.product (prodcode, description, unit)
    VALUES (v_inactive_prodcode, 'RPC Inactive', 'pkg');
    UPDATE public.product
       SET is_deleted = TRUE
     WHERE prodcode = v_inactive_prodcode;

    v_old_transno := public.sales_add(
        v_user_allowed, DATE '2022-06-01', v_custno, v_empno
    );
    v_new_transno := public.sales_add(
        v_user_allowed, DATE '2023-06-01', v_custno, v_empno
    );
    v_no_price_transno := public.sales_add(
        v_user_allowed, DATE '2022-06-01', v_custno, v_empno
    );
    v_deleted_transno := public.sales_add(
        v_user_allowed, DATE '2022-06-01', v_custno, v_empno
    );

    UPDATE public.sales
       SET is_deleted = TRUE
     WHERE transno = v_deleted_transno;

    FOREACH v_function_name IN ARRAY ARRAY[
        'public.sales_products_priced_as_of(date,text[])',
        'public.sales_detail_actor_context(uuid,text)',
        'public.sales_detail_add(uuid,text,text,numeric)',
        'public.sales_detail_edit(uuid,text,text,numeric)',
        'public.sales_detail_delete(uuid,text,text)'
    ]
    LOOP
        v_function_oid := pg_catalog.to_regprocedure(v_function_name)::OID;
        PERFORM pg_temp.assert_true(
            v_function_name || ' exists and service_role can execute it',
            v_function_oid IS NOT NULL
            AND pg_catalog.has_function_privilege(
                'service_role'::NAME,
                v_function_oid,
                'EXECUTE'
            )
        );
        PERFORM pg_temp.assert_true(
            v_function_name || ' cannot be executed by anon',
            NOT pg_catalog.has_function_privilege(
                'anon'::NAME,
                v_function_oid,
                'EXECUTE'
            )
        );
        PERFORM pg_temp.assert_true(
            v_function_name || ' cannot be executed by authenticated',
            NOT pg_catalog.has_function_privilege(
                'authenticated'::NAME,
                v_function_oid,
                'EXECUTE'
            )
        );
        PERFORM pg_temp.assert_true(
            v_function_name || ' has no PUBLIC execute grant',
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
        IF v_function_name <>
           'public.sales_detail_actor_context(uuid,text)' THEN
            PERFORM pg_temp.assert_true(
                v_function_name || ' is SECURITY DEFINER',
                (
                    SELECT proc.prosecdef
                      FROM pg_catalog.pg_proc AS proc
                     WHERE proc.oid = v_function_oid
                )
            );
        END IF;
    END LOOP;

    PERFORM pg_temp.expect_sqlstate(
        'user without a sale detail right cannot add',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,1::numeric)',
            v_user_no_right::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'view-only user cannot add',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,1::numeric)',
            v_user_view_only::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'user with all action rights but no Sales module cannot add',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,1::numeric)',
            v_user_no_module::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'user with add but no view cannot add',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,1::numeric)',
            v_user_action_no_view::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );

    PERFORM public.sales_detail_add(
        v_user_allowed, v_old_transno, v_prodcode, 2.50
    );
    PERFORM public.sales_detail_add(
        v_user_allowed, v_new_transno, v_prodcode, 2.50
    );

    SELECT priced.unitprice
      INTO v_price
      FROM public.sales_products_priced_as_of(
          DATE '2022-06-01',
          ARRAY[v_prodcode]
      ) AS priced
     WHERE priced.prodcode = v_prodcode;
    PERFORM pg_temp.assert_true(
        'old sale uses the latest active price on or before its sale date',
        v_price = 10.00
    );

    SELECT priced.unitprice
      INTO v_price
      FROM public.sales_products_priced_as_of(
          DATE '2023-06-01',
          ARRAY[v_prodcode]
      ) AS priced
     WHERE priced.prodcode = v_prodcode;
    PERFORM pg_temp.assert_true(
        'new sale uses the later price-history row',
        v_price = 15.00
    );

    SELECT detail.quantity * priced.unitprice
      INTO v_quantity
      FROM public.salesdetail_active AS detail
      JOIN public.sales_products_priced_as_of(
          DATE '2022-06-01',
          ARRAY[v_prodcode]
      ) AS priced
        ON priced.prodcode = detail.prodcode
     WHERE detail.transno = v_old_transno
       AND detail.prodcode = v_prodcode;
    PERFORM pg_temp.assert_true(
        'old-sale line total uses its historical price',
        v_quantity = 25.00
    );

    SELECT detail.quantity * priced.unitprice
      INTO v_quantity
      FROM public.salesdetail_active AS detail
      JOIN public.sales_products_priced_as_of(
          DATE '2023-06-01',
          ARRAY[v_prodcode]
      ) AS priced
        ON priced.prodcode = detail.prodcode
     WHERE detail.transno = v_new_transno
       AND detail.prodcode = v_prodcode;
    PERFORM pg_temp.assert_true(
        'new-sale line total uses its later price',
        v_quantity = 37.50
    );

    PERFORM pg_temp.expect_sqlstate(
        'active duplicate product is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,1::numeric)',
            v_user_allowed::TEXT, v_old_transno, v_prodcode
        ),
        '23505'
    );
    PERFORM pg_temp.expect_sqlstate(
        'missing transaction number is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,NULL,%L,1::numeric)',
            v_user_allowed::TEXT, v_prodcode
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'missing product is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,NULL,1::numeric)',
            v_user_allowed::TEXT, v_old_transno
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'zero quantity is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,0::numeric)',
            v_user_allowed::TEXT, v_old_transno, v_no_price_prodcode
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'negative quantity is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,-1::numeric)',
            v_user_allowed::TEXT, v_old_transno, v_no_price_prodcode
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'quantity with more than 2 decimals is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,1.234::numeric)',
            v_user_allowed::TEXT, v_old_transno, v_prodcode
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'quantity exceeding DECIMAL(10,2) is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,100000000::numeric)',
            v_user_allowed::TEXT, v_old_transno, v_prodcode
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'product with no price as of sale date is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,1::numeric)',
            v_user_allowed::TEXT, v_no_price_transno, v_no_price_prodcode
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'latest active price-history row with a null price is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,1::numeric)',
            v_user_allowed::TEXT, v_new_transno, v_null_price_prodcode
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'inactive product is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,1::numeric)',
            v_user_allowed::TEXT, v_old_transno, v_inactive_prodcode
        ),
        '22023'
    );
    PERFORM pg_temp.expect_sqlstate(
        'soft-deleted sale is rejected',
        pg_catalog.format(
            'SELECT public.sales_detail_add(%L::uuid,%L,%L,1::numeric)',
            v_user_allowed::TEXT, v_deleted_transno, v_prodcode
        ),
        'P0002'
    );

    PERFORM pg_temp.expect_sqlstate(
        'user without a sale detail right cannot edit',
        pg_catalog.format(
            'SELECT public.sales_detail_edit(%L::uuid,%L,%L,3::numeric)',
            v_user_no_right::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'view-only user cannot edit',
        pg_catalog.format(
            'SELECT public.sales_detail_edit(%L::uuid,%L,%L,3::numeric)',
            v_user_view_only::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'user with edit but no view cannot edit',
        pg_catalog.format(
            'SELECT public.sales_detail_edit(%L::uuid,%L,%L,3::numeric)',
            v_user_action_no_view::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'user with edit rights but no Sales module cannot edit',
        pg_catalog.format(
            'SELECT public.sales_detail_edit(%L::uuid,%L,%L,3::numeric)',
            v_user_no_module::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'edit rejects a quantity with excess decimals',
        pg_catalog.format(
            'SELECT public.sales_detail_edit(%L::uuid,%L,%L,1.234::numeric)',
            v_user_allowed::TEXT, v_old_transno, v_prodcode
        ),
        '22023'
    );

    PERFORM pg_temp.expect_sqlstate(
        'user without a sale detail right cannot delete',
        pg_catalog.format(
            'SELECT public.sales_detail_delete(%L::uuid,%L,%L)',
            v_user_no_right::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'view-only user cannot delete',
        pg_catalog.format(
            'SELECT public.sales_detail_delete(%L::uuid,%L,%L)',
            v_user_view_only::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'user with delete but no view cannot delete',
        pg_catalog.format(
            'SELECT public.sales_detail_delete(%L::uuid,%L,%L)',
            v_user_action_no_view::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'user with delete rights but no Sales module cannot delete',
        pg_catalog.format(
            'SELECT public.sales_detail_delete(%L::uuid,%L,%L)',
            v_user_no_module::TEXT, v_old_transno, v_prodcode
        ),
        '42501'
    );
    PERFORM pg_temp.expect_sqlstate(
        'edit requires an active existing detail',
        pg_catalog.format(
            'SELECT public.sales_detail_edit(%L::uuid,%L,%L,1::numeric)',
            v_user_allowed::TEXT, v_no_price_transno, v_prodcode
        ),
        'P0002'
    );
    PERFORM pg_temp.expect_sqlstate(
        'delete requires an active existing detail',
        pg_catalog.format(
            'SELECT public.sales_detail_delete(%L::uuid,%L,%L)',
            v_user_allowed::TEXT, v_no_price_transno, v_prodcode
        ),
        'P0002'
    );

    SELECT COALESCE(pg_catalog.max(audit.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit;
    PERFORM public.sales_detail_delete(
        v_user_allowed, v_old_transno, v_prodcode
    );
    PERFORM pg_temp.assert_line_audit(
        'delete stamps and logs the verified user',
        v_old_transno,
        v_prodcode,
        'DELETE',
        v_user_allowed,
        v_audit_start_id
    );

    SELECT COALESCE(pg_catalog.max(audit.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit;
    PERFORM public.sales_detail_add(
        v_user_allowed, v_old_transno, v_prodcode, 3.75
    );
    PERFORM pg_temp.assert_true(
        're-adding a soft-deleted line restores the existing row',
        (
            SELECT pg_catalog.count(*) = 1
               AND pg_catalog.bool_and(NOT detail.is_deleted)
               AND pg_catalog.bool_and(detail.quantity = 3.75)
              FROM public.salesdetail AS detail
             WHERE detail.transno = v_old_transno
               AND detail.prodcode = v_prodcode
        )
    );
    PERFORM pg_temp.assert_line_audit(
        'restore stamps and logs the verified user',
        v_old_transno,
        v_prodcode,
        'RESTORE',
        v_user_allowed,
        v_audit_start_id
    );

    SELECT COALESCE(pg_catalog.max(audit.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit;
    PERFORM public.sales_detail_edit(
        v_user_allowed, v_old_transno, v_prodcode, 4.25
    );
    PERFORM pg_temp.assert_true(
        'edit changes only the quantity',
        (
            SELECT detail.quantity = 4.25
               AND NOT detail.is_deleted
              FROM public.salesdetail AS detail
             WHERE detail.transno = v_old_transno
               AND detail.prodcode = v_prodcode
        )
    );
    PERFORM pg_temp.assert_line_audit(
        'edit stamps and logs the verified user',
        v_old_transno,
        v_prodcode,
        'EDIT',
        v_user_allowed,
        v_audit_start_id
    );

    SELECT COALESCE(pg_catalog.max(audit.audit_id), 0)
      INTO v_audit_start_id
      FROM public.audit_log AS audit;
    PERFORM public.sales_detail_delete(
        v_user_allowed, v_old_transno, v_prodcode
    );
    PERFORM pg_temp.assert_line_audit(
        'final soft delete stamps and logs the verified user',
        v_old_transno,
        v_prodcode,
        'DELETE',
        v_user_allowed,
        v_audit_start_id
    );
    PERFORM pg_temp.expect_sqlstate(
        'deleted detail cannot be deleted a second time',
        pg_catalog.format(
            'SELECT public.sales_detail_delete(%L::uuid,%L,%L)',
            v_user_allowed::TEXT, v_old_transno, v_prodcode
        ),
        'P0002'
    );
END;
$test$;

ROLLBACK;
