BEGIN;

CREATE OR REPLACE FUNCTION public.payment_add(
    p_actor_user_id UUID,
    p_transno TEXT,
    p_paydate DATE,
    p_amount NUMERIC
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_role_code TEXT;
    v_audit_username TEXT;
    v_transno TEXT;
    v_highest_number INTEGER;
    v_orno TEXT;
BEGIN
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
          JOIN public.user_permission AS edit_permission
            ON edit_permission.user_id = module_permission.user_id
          JOIN public.rights AS edit_right
            ON edit_right.right_code = edit_permission.right_code
           AND edit_right.module_code = module_permission.module_code
          JOIN public.user_permission AS view_permission
            ON view_permission.user_id = module_permission.user_id
          JOIN public.rights AS view_right
            ON view_right.right_code = view_permission.right_code
           AND view_right.module_code = module_permission.module_code
         WHERE module_permission.user_id = p_actor_user_id
           AND module_permission.module_code = 'sales'
           AND NOT module_permission.is_deleted
           AND edit_permission.right_code = 'sales.sale.edit'
           AND NOT edit_permission.is_deleted
           AND view_permission.right_code = 'sales.saleDetail.view'
           AND NOT view_permission.is_deleted
    ) THEN
        RAISE EXCEPTION 'Sales module access, sales.sale.edit, and sales.saleDetail.view are required.'
            USING ERRCODE = '42501';
    END IF;

    v_transno := NULLIF(pg_catalog.btrim(p_transno), '');
    IF v_transno IS NULL OR v_transno !~ '^TR[0-9]{6}$' THEN
        RAISE EXCEPTION 'Invalid transaction number.'
            USING ERRCODE = '22023';
    END IF;
    IF p_paydate IS NULL THEN
        RAISE EXCEPTION 'Enter a payment date.'
            USING ERRCODE = '22023';
    END IF;
    IF p_amount IS NULL
       OR p_amount <= 0
       OR p_amount > 99999999.99
       OR pg_catalog.scale(p_amount) > 2
       OR p_amount <> pg_catalog.round(p_amount, 2) THEN
        RAISE EXCEPTION 'Amount must be greater than zero, fit DECIMAL(10,2), and have no more than 2 decimal places.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
      FROM public.sales_active AS sale
     WHERE sale.transno = v_transno
     FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active sale not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('hope.payment.receipt.number'),
        0
    );

    SELECT COALESCE(
               MAX(pg_catalog.substr(payment.orno, 3)::INTEGER),
               0
           )
      INTO v_highest_number
      FROM public.payment AS payment
     WHERE payment.orno ~ '^OR[0-9]{6}$';

    IF v_highest_number >= 999999 THEN
        RAISE EXCEPTION 'The receipt number range OR000001-OR999999 is exhausted.'
            USING ERRCODE = '54000';
    END IF;

    v_orno := 'OR' || pg_catalog.lpad((v_highest_number + 1)::TEXT, 6, '0');

    INSERT INTO public.payment (orno, paydate, amount, transno)
    VALUES (v_orno, p_paydate, p_amount, v_transno);

    RETURN v_orno;
END;
$function$;

ALTER FUNCTION public.payment_add(UUID, TEXT, DATE, NUMERIC)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.payment_add(UUID, TEXT, DATE, NUMERIC)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.payment_add(UUID, TEXT, DATE, NUMERIC)
    TO service_role;

COMMIT;
