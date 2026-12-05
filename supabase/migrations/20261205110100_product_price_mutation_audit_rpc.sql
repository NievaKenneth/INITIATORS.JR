BEGIN;

CREATE OR REPLACE FUNCTION public.product_price_actor_context(
    p_actor_user_id UUID,
    p_required_right TEXT,
    p_admin_only BOOLEAN DEFAULT FALSE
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

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active app user not found.'
            USING ERRCODE = '42501';
    END IF;

    IF v_role_code IS NULL
       OR v_role_code NOT IN ('user', 'admin', 'superadmin') THEN
        RAISE EXCEPTION 'The app user is not authorized for price operations.'
            USING ERRCODE = '42501';
    END IF;

    IF p_admin_only THEN
        IF v_role_code NOT IN ('admin', 'superadmin') THEN
            RAISE EXCEPTION 'Only Admin or Superadmin can restore prices.'
                USING ERRCODE = '42501';
        END IF;
    ELSIF p_required_right IS NULL
       OR p_required_right NOT IN (
           'product.price.add',
           'product.price.edit',
           'product.price.delete'
       ) THEN
        RAISE EXCEPTION 'Invalid product price right.'
            USING ERRCODE = '22023';
    ELSIF v_role_code = 'user' AND NOT EXISTS (
        SELECT 1
          FROM public.user_permission AS permission
          JOIN public.rights AS right_catalog
            ON right_catalog.right_code = permission.right_code
          JOIN public.user_module_permission AS module_permission
            ON module_permission.user_id = permission.user_id
           AND module_permission.module_code = right_catalog.module_code
           AND module_permission.module_code = 'products'
         WHERE permission.user_id = p_actor_user_id
           AND permission.right_code = p_required_right
           AND NOT permission.is_deleted
           AND NOT module_permission.is_deleted
    ) THEN
        RAISE EXCEPTION 'Product module access and the required price right are needed.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY SELECT v_role_code, v_audit_username;
END;
$function$;

CREATE OR REPLACE FUNCTION public.product_price_add(
    p_actor_user_id UUID,
    p_prodcode TEXT,
    p_effdate DATE,
    p_unitprice NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_prodcode TEXT;
    v_is_deleted BOOLEAN;
BEGIN
    v_prodcode := pg_catalog.upper(pg_catalog.btrim(p_prodcode));
    IF v_prodcode IS NULL OR v_prodcode !~ '^[A-Z]{2}[0-9]{4}$' THEN
        RAISE EXCEPTION 'Invalid product code.'
            USING ERRCODE = '22023';
    END IF;
    IF p_effdate IS NULL THEN
        RAISE EXCEPTION 'A valid effective date is required.'
            USING ERRCODE = '22023';
    END IF;
    IF p_unitprice IS NULL
       OR p_unitprice <= 0
       OR p_unitprice > 99999999.99
       OR p_unitprice <> pg_catalog.round(p_unitprice, 2) THEN
        RAISE EXCEPTION 'Unit price must be greater than zero with at most two decimal places.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.product_price_actor_context(
          p_actor_user_id,
          'product.price.add',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    PERFORM 1
      FROM public.product AS product
     WHERE product.prodcode = v_prodcode
       AND NOT product.is_deleted
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active product not found.'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT price.is_deleted
      INTO v_is_deleted
      FROM public.pricehist AS price
     WHERE price.prodcode = v_prodcode
       AND price.effdate = p_effdate;

    IF FOUND THEN
        IF v_is_deleted THEN
            RAISE EXCEPTION 'An inactive price already exists for that date.'
                USING ERRCODE = 'P1001';
        END IF;
        RAISE EXCEPTION 'This product already has a price for that date.'
            USING ERRCODE = 'P0001';
    END IF;

    BEGIN
        INSERT INTO public.pricehist (effdate, prodcode, unitprice)
        VALUES (p_effdate, v_prodcode, p_unitprice);
    EXCEPTION WHEN unique_violation THEN
        SELECT price.is_deleted
          INTO v_is_deleted
          FROM public.pricehist AS price
         WHERE price.prodcode = v_prodcode
           AND price.effdate = p_effdate;

        IF FOUND AND v_is_deleted THEN
            RAISE EXCEPTION 'An inactive price already exists for that date.'
                USING ERRCODE = 'P1001';
        END IF;
        RAISE EXCEPTION 'This product already has a price for that date.'
            USING ERRCODE = 'P0001';
    END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.product_price_edit(
    p_actor_user_id UUID,
    p_prodcode TEXT,
    p_effdate DATE,
    p_unitprice NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_prodcode TEXT;
    v_updated_rows BIGINT;
BEGIN
    v_prodcode := pg_catalog.upper(pg_catalog.btrim(p_prodcode));
    IF v_prodcode IS NULL OR v_prodcode !~ '^[A-Z]{2}[0-9]{4}$' THEN
        RAISE EXCEPTION 'Invalid product code.'
            USING ERRCODE = '22023';
    END IF;
    IF p_effdate IS NULL THEN
        RAISE EXCEPTION 'A valid effective date is required.'
            USING ERRCODE = '22023';
    END IF;
    IF p_unitprice IS NULL
       OR p_unitprice <= 0
       OR p_unitprice > 99999999.99
       OR p_unitprice <> pg_catalog.round(p_unitprice, 2) THEN
        RAISE EXCEPTION 'Unit price must be greater than zero with at most two decimal places.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.product_price_actor_context(
          p_actor_user_id,
          'product.price.edit',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    PERFORM 1
      FROM public.product AS product
     WHERE product.prodcode = v_prodcode
       AND NOT product.is_deleted
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active product not found.'
            USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.pricehist
       SET unitprice = p_unitprice
     WHERE prodcode = v_prodcode
       AND effdate = p_effdate
       AND NOT is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Active price not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.product_price_soft_delete(
    p_actor_user_id UUID,
    p_prodcode TEXT,
    p_effdate DATE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_prodcode TEXT;
    v_updated_rows BIGINT;
BEGIN
    v_prodcode := pg_catalog.upper(pg_catalog.btrim(p_prodcode));
    IF v_prodcode IS NULL OR v_prodcode !~ '^[A-Z]{2}[0-9]{4}$' THEN
        RAISE EXCEPTION 'Invalid product code.'
            USING ERRCODE = '22023';
    END IF;
    IF p_effdate IS NULL THEN
        RAISE EXCEPTION 'A valid effective date is required.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.product_price_actor_context(
          p_actor_user_id,
          'product.price.delete',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    PERFORM 1
      FROM public.product AS product
     WHERE product.prodcode = v_prodcode
       AND NOT product.is_deleted
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active product not found.'
            USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.pricehist
       SET is_deleted = TRUE
     WHERE prodcode = v_prodcode
       AND effdate = p_effdate
       AND NOT is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Active price not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.product_price_restore(
    p_actor_user_id UUID,
    p_prodcode TEXT,
    p_effdate DATE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_prodcode TEXT;
    v_updated_rows BIGINT;
BEGIN
    v_prodcode := pg_catalog.upper(pg_catalog.btrim(p_prodcode));
    IF v_prodcode IS NULL OR v_prodcode !~ '^[A-Z]{2}[0-9]{4}$' THEN
        RAISE EXCEPTION 'Invalid product code.'
            USING ERRCODE = '22023';
    END IF;
    IF p_effdate IS NULL THEN
        RAISE EXCEPTION 'A valid effective date is required.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.product_price_actor_context(
          p_actor_user_id,
          NULL,
          TRUE
      ) AS actor;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    PERFORM 1
      FROM public.product AS product
     WHERE product.prodcode = v_prodcode
       AND NOT product.is_deleted
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active product not found.'
            USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.pricehist
       SET is_deleted = FALSE
     WHERE prodcode = v_prodcode
       AND effdate = p_effdate
       AND is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Inactive price not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

ALTER FUNCTION public.product_price_actor_context(UUID, TEXT, BOOLEAN)
    OWNER TO postgres;
ALTER FUNCTION public.product_price_add(UUID, TEXT, DATE, NUMERIC)
    OWNER TO postgres;
ALTER FUNCTION public.product_price_edit(UUID, TEXT, DATE, NUMERIC)
    OWNER TO postgres;
ALTER FUNCTION public.product_price_soft_delete(UUID, TEXT, DATE)
    OWNER TO postgres;
ALTER FUNCTION public.product_price_restore(UUID, TEXT, DATE)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.product_price_actor_context(UUID, TEXT, BOOLEAN)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.product_price_add(UUID, TEXT, DATE, NUMERIC)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.product_price_edit(UUID, TEXT, DATE, NUMERIC)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.product_price_soft_delete(UUID, TEXT, DATE)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.product_price_restore(UUID, TEXT, DATE)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.product_price_actor_context(UUID, TEXT, BOOLEAN)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.product_price_add(UUID, TEXT, DATE, NUMERIC)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.product_price_edit(UUID, TEXT, DATE, NUMERIC)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.product_price_soft_delete(UUID, TEXT, DATE)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.product_price_restore(UUID, TEXT, DATE)
    TO service_role;

COMMIT;
