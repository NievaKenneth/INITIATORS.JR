BEGIN;

CREATE OR REPLACE FUNCTION public.sales_products_priced_as_of(
    p_salesdate DATE,
    p_prodcodes TEXT[] DEFAULT NULL
)
RETURNS TABLE (
    prodcode VARCHAR(6),
    description VARCHAR(30),
    unit VARCHAR(3),
    unitprice NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
    SELECT product.prodcode,
           product.description,
           product.unit,
           price.unitprice
      FROM public.product_active AS product
      CROSS JOIN LATERAL (
          SELECT history.unitprice
            FROM public.pricehist_active AS history
           WHERE history.prodcode = product.prodcode
             AND history.effdate <= p_salesdate
           ORDER BY history.effdate DESC
           LIMIT 1
      ) AS price
     WHERE p_salesdate IS NOT NULL
       AND (p_prodcodes IS NULL OR product.prodcode = ANY(p_prodcodes))
       AND price.unitprice IS NOT NULL
       AND price.unitprice > 0;
$function$;

ALTER FUNCTION public.sales_products_priced_as_of(DATE, TEXT[])
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.sales_products_priced_as_of(DATE, TEXT[])
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.sales_products_priced_as_of(DATE, TEXT[])
    TO service_role;

CREATE OR REPLACE FUNCTION public.sales_detail_actor_context(
    p_actor_user_id UUID,
    p_required_right TEXT
)
RETURNS TABLE (role_code TEXT, audit_username TEXT)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
    v_role_code TEXT;
    v_audit_username TEXT;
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

    IF p_required_right IS NULL
       OR p_required_right NOT IN (
           'sales.saleDetail.add',
           'sales.saleDetail.edit',
           'sales.saleDetail.delete'
       ) THEN
        RAISE EXCEPTION 'Invalid Sales Details right.'
            USING ERRCODE = '22023';
    END IF;

    IF v_role_code = 'user' AND NOT EXISTS (
        SELECT 1
          FROM public.user_module_permission AS module_permission
          JOIN public.user_permission AS action_permission
            ON action_permission.user_id = module_permission.user_id
          JOIN public.rights AS action_right
            ON action_right.right_code = action_permission.right_code
           AND action_right.module_code = module_permission.module_code
          JOIN public.user_permission AS view_permission
            ON view_permission.user_id = module_permission.user_id
           AND view_permission.right_code = 'sales.saleDetail.view'
          JOIN public.rights AS view_right
            ON view_right.right_code = view_permission.right_code
           AND view_right.module_code = module_permission.module_code
         WHERE module_permission.user_id = p_actor_user_id
           AND module_permission.module_code = 'sales'
           AND NOT module_permission.is_deleted
           AND action_permission.right_code = p_required_right
           AND NOT action_permission.is_deleted
           AND NOT view_permission.is_deleted
    ) THEN
        RAISE EXCEPTION 'Sales module access, View Sale Details, and the required action right are needed.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY SELECT v_role_code, v_audit_username;
END;
$function$;

ALTER FUNCTION public.sales_detail_actor_context(UUID, TEXT)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.sales_detail_actor_context(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.sales_detail_actor_context(UUID, TEXT)
    TO service_role;

CREATE OR REPLACE FUNCTION public.sales_detail_add(
    p_actor_user_id UUID,
    p_transno TEXT,
    p_prodcode TEXT,
    p_quantity NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_transno TEXT;
    v_prodcode TEXT;
    v_salesdate DATE;
    v_line_exists BOOLEAN;
    v_is_deleted BOOLEAN;
BEGIN
    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.sales_detail_actor_context(
          p_actor_user_id,
          'sales.saleDetail.add'
      ) AS actor;

    v_transno := pg_catalog.btrim(p_transno);
    IF v_transno IS NULL OR v_transno !~ '^TR[0-9]{6}$' THEN
        RAISE EXCEPTION 'Invalid transaction number.'
            USING ERRCODE = '22023';
    END IF;

    v_prodcode := pg_catalog.upper(pg_catalog.btrim(p_prodcode));
    IF v_prodcode IS NULL
       OR v_prodcode = ''
       OR pg_catalog.char_length(v_prodcode) > 6 THEN
        RAISE EXCEPTION 'Select an active product.'
            USING ERRCODE = '22023';
    END IF;

    IF p_quantity IS NULL
       OR p_quantity <= 0
       OR p_quantity > 99999999.99
       OR p_quantity <> pg_catalog.round(p_quantity, 2) THEN
        RAISE EXCEPTION 'Quantity must be greater than zero, fit DECIMAL(10,2), and have no more than 2 decimal places.'
            USING ERRCODE = '22023';
    END IF;

    SELECT sale.salesdate
      INTO v_salesdate
      FROM public.sales_active AS sale
     WHERE sale.transno = v_transno
     FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active sale not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
      FROM public.sales_products_priced_as_of(
          v_salesdate,
          ARRAY[v_prodcode]
      ) AS product
     LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product must be active and have a price as of the sale date.'
            USING ERRCODE = '22023';
    END IF;

    SELECT detail.is_deleted
      INTO v_is_deleted
      FROM public.salesdetail AS detail
     WHERE detail.transno = v_transno
       AND detail.prodcode = v_prodcode
     FOR UPDATE;
    v_line_exists := FOUND;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    IF v_line_exists THEN
        IF NOT v_is_deleted THEN
            RAISE EXCEPTION 'Product is already on this sale.'
                USING ERRCODE = '23505';
        END IF;

        UPDATE public.salesdetail AS detail
           SET quantity = p_quantity,
               is_deleted = FALSE
         WHERE detail.transno = v_transno
           AND detail.prodcode = v_prodcode
           AND detail.is_deleted;
    ELSE
        BEGIN
            INSERT INTO public.salesdetail (transno, prodcode, quantity)
            VALUES (v_transno, v_prodcode, p_quantity);
        EXCEPTION WHEN unique_violation THEN
            RAISE EXCEPTION 'Product is already on this sale.'
                USING ERRCODE = '23505';
        END;
    END IF;
END;
$function$;

ALTER FUNCTION public.sales_detail_add(UUID, TEXT, TEXT, NUMERIC)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.sales_detail_add(UUID, TEXT, TEXT, NUMERIC)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.sales_detail_add(UUID, TEXT, TEXT, NUMERIC)
    TO service_role;

CREATE OR REPLACE FUNCTION public.sales_detail_edit(
    p_actor_user_id UUID,
    p_transno TEXT,
    p_prodcode TEXT,
    p_quantity NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_transno TEXT;
    v_prodcode TEXT;
    v_salesdate DATE;
BEGIN
    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.sales_detail_actor_context(
          p_actor_user_id,
          'sales.saleDetail.edit'
      ) AS actor;

    v_transno := pg_catalog.btrim(p_transno);
    IF v_transno IS NULL OR v_transno !~ '^TR[0-9]{6}$' THEN
        RAISE EXCEPTION 'Invalid transaction number.'
            USING ERRCODE = '22023';
    END IF;

    v_prodcode := pg_catalog.upper(pg_catalog.btrim(p_prodcode));
    IF v_prodcode IS NULL
       OR v_prodcode = ''
       OR pg_catalog.char_length(v_prodcode) > 6 THEN
        RAISE EXCEPTION 'Select an active product.'
            USING ERRCODE = '22023';
    END IF;

    IF p_quantity IS NULL
       OR p_quantity <= 0
       OR p_quantity > 99999999.99
       OR p_quantity <> pg_catalog.round(p_quantity, 2) THEN
        RAISE EXCEPTION 'Quantity must be greater than zero, fit DECIMAL(10,2), and have no more than 2 decimal places.'
            USING ERRCODE = '22023';
    END IF;

    SELECT sale.salesdate
      INTO v_salesdate
      FROM public.sales_active AS sale
     WHERE sale.transno = v_transno
     FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active sale not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
      FROM public.sales_products_priced_as_of(
          v_salesdate,
          ARRAY[v_prodcode]
      ) AS product
     LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product must be active and have a price as of the sale date.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
      FROM public.salesdetail AS detail
     WHERE detail.transno = v_transno
       AND detail.prodcode = v_prodcode
       AND NOT detail.is_deleted
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active sale detail not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    UPDATE public.salesdetail AS detail
       SET quantity = p_quantity
     WHERE detail.transno = v_transno
       AND detail.prodcode = v_prodcode
       AND NOT detail.is_deleted;
END;
$function$;

ALTER FUNCTION public.sales_detail_edit(UUID, TEXT, TEXT, NUMERIC)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.sales_detail_edit(UUID, TEXT, TEXT, NUMERIC)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.sales_detail_edit(UUID, TEXT, TEXT, NUMERIC)
    TO service_role;

CREATE OR REPLACE FUNCTION public.sales_detail_delete(
    p_actor_user_id UUID,
    p_transno TEXT,
    p_prodcode TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_transno TEXT;
    v_prodcode TEXT;
    v_salesdate DATE;
BEGIN
    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.sales_detail_actor_context(
          p_actor_user_id,
          'sales.saleDetail.delete'
      ) AS actor;

    v_transno := pg_catalog.btrim(p_transno);
    IF v_transno IS NULL OR v_transno !~ '^TR[0-9]{6}$' THEN
        RAISE EXCEPTION 'Invalid transaction number.'
            USING ERRCODE = '22023';
    END IF;

    v_prodcode := pg_catalog.upper(pg_catalog.btrim(p_prodcode));
    IF v_prodcode IS NULL
       OR v_prodcode = ''
       OR pg_catalog.char_length(v_prodcode) > 6 THEN
        RAISE EXCEPTION 'Select an active product.'
            USING ERRCODE = '22023';
    END IF;

    SELECT sale.salesdate
      INTO v_salesdate
      FROM public.sales_active AS sale
     WHERE sale.transno = v_transno
     FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active sale not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
      FROM public.sales_products_priced_as_of(
          v_salesdate,
          ARRAY[v_prodcode]
      ) AS product
     LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product must be active and have a price as of the sale date.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
      FROM public.salesdetail AS detail
     WHERE detail.transno = v_transno
       AND detail.prodcode = v_prodcode
       AND NOT detail.is_deleted
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active sale detail not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    UPDATE public.salesdetail AS detail
       SET is_deleted = TRUE
     WHERE detail.transno = v_transno
       AND detail.prodcode = v_prodcode
       AND NOT detail.is_deleted;
END;
$function$;

ALTER FUNCTION public.sales_detail_delete(UUID, TEXT, TEXT)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.sales_detail_delete(UUID, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.sales_detail_delete(UUID, TEXT, TEXT)
    TO service_role;

COMMIT;
