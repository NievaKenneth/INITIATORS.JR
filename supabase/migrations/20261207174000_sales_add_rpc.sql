BEGIN;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.sales_add(
    p_actor_user_id UUID,
    p_salesdate DATE,
    p_custno TEXT,
    p_empno TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_role_code TEXT;
    v_audit_username TEXT;
    v_custno TEXT;
    v_empno TEXT;
    v_highest_number INTEGER;
    v_transno TEXT;
BEGIN
    IF p_salesdate IS NULL THEN
        RAISE EXCEPTION 'Enter a sales date.'
            USING ERRCODE = '22023';
    END IF;

    v_custno := NULLIF(pg_catalog.btrim(p_custno), '');
    IF v_custno IS NULL OR pg_catalog.char_length(v_custno) > 5 THEN
        RAISE EXCEPTION 'Select an active customer.'
            USING ERRCODE = '22023';
    END IF;

    v_empno := NULLIF(pg_catalog.btrim(p_empno), '');
    IF v_empno IS NULL OR v_empno !~ '^[0-9]{5}$' THEN
        RAISE EXCEPTION 'Select an active salesperson.'
            USING ERRCODE = '22023';
    END IF;

    SELECT app_user.role_code,
           pg_catalog.replace(app_user.user_id::TEXT, '-', '')
      INTO v_role_code, v_audit_username
      FROM public.app_user AS app_user
     WHERE app_user.user_id = p_actor_user_id
       AND app_user.status = 'Active'
       AND NOT app_user.is_blocked
       AND NOT COALESCE(app_user.must_change_password, FALSE);

    IF NOT FOUND
       OR v_role_code IS NULL
       OR v_role_code NOT IN ('user', 'admin', 'superadmin') THEN
        RAISE EXCEPTION 'Active app user not found.'
            USING ERRCODE = '42501';
    END IF;

    IF v_role_code = 'user' AND NOT EXISTS (
        SELECT 1
          FROM public.user_module_permission AS module_permission
          JOIN public.user_permission AS permission
            ON permission.user_id = module_permission.user_id
          JOIN public.rights AS right_catalog
            ON right_catalog.right_code = permission.right_code
           AND right_catalog.module_code = module_permission.module_code
         WHERE module_permission.user_id = p_actor_user_id
           AND module_permission.module_code = 'sales'
           AND NOT module_permission.is_deleted
           AND permission.right_code = 'sales.sale.add'
           AND NOT permission.is_deleted
    ) THEN
        RAISE EXCEPTION 'Sales module access and the sales.sale.add right are required.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
          FROM public.customer_active AS customer
         WHERE customer.custno = v_custno
    ) THEN
        RAISE EXCEPTION 'Active customer not found.'
            USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
        SELECT 1
          FROM public.employee_active AS employee
         WHERE employee.empno = v_empno
           AND employee.sepdate IS NULL
    ) THEN
        RAISE EXCEPTION 'Active, non-separated salesperson not found.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('hope.sales.transaction.number'),
        0
    );

    SELECT COALESCE(
               MAX(pg_catalog.substr(sales.transno, 3)::INTEGER),
               0
           )
      INTO v_highest_number
      FROM public.sales AS sales
     WHERE sales.transno ~ '^TR[0-9]{6}$';

    IF v_highest_number >= 999999 THEN
        RAISE EXCEPTION 'The transaction number range TR000001-TR999999 is exhausted.'
            USING ERRCODE = '54000';
    END IF;

    v_transno := 'TR' || pg_catalog.lpad((v_highest_number + 1)::TEXT, 6, '0');

    INSERT INTO public.sales (transno, salesdate, custno, empno)
    VALUES (v_transno, p_salesdate, v_custno, v_empno);

    RETURN v_transno;
END;
$function$;

ALTER FUNCTION public.sales_add(UUID, DATE, TEXT, TEXT)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.sales_add(UUID, DATE, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.sales_add(UUID, DATE, TEXT, TEXT)
    TO service_role;

COMMIT;
