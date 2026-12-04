BEGIN;

CREATE OR REPLACE FUNCTION public.product_actor_context(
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

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active app user not found.'
            USING ERRCODE = '42501';
    END IF;

    IF v_role_code IS NULL
       OR v_role_code NOT IN ('user', 'admin', 'superadmin') THEN
        RAISE EXCEPTION 'The app user is not authorized for product operations.'
            USING ERRCODE = '42501';
    END IF;

    IF p_required_right IS NULL
       OR p_required_right NOT IN ('product.add', 'product.edit') THEN
        RAISE EXCEPTION 'Invalid product right.'
            USING ERRCODE = '22023';
    END IF;

    IF v_role_code = 'user' AND NOT EXISTS (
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
        RAISE EXCEPTION 'Product module access and the required right are needed.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY SELECT v_role_code, v_audit_username;
END;
$function$;

CREATE OR REPLACE FUNCTION public.product_add(
    p_actor_user_id UUID,
    p_description TEXT,
    p_unit TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_description TEXT;
    v_prodcode TEXT;
    v_highest_number INTEGER;
    v_attempt INTEGER;
BEGIN
    v_description := NULLIF(pg_catalog.btrim(p_description), '');
    IF v_description IS NULL THEN
        RAISE EXCEPTION 'Enter a product description.'
            USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.char_length(v_description) > 30 THEN
        RAISE EXCEPTION 'Product description must be 30 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;
    IF p_unit IS NULL OR p_unit NOT IN ('pc', 'ea', 'mtr', 'pkg', 'ltr') THEN
        RAISE EXCEPTION 'Select a valid unit.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.product_actor_context(
          p_actor_user_id,
          'product.add'
      ) AS actor;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('hope.product.code.NB'),
        0
    );

    FOR v_attempt IN 1..5 LOOP
        SELECT COALESCE(
                   MAX(pg_catalog.substr(product.prodcode, 3, 4)::INTEGER),
                   0
               )
          INTO v_highest_number
          FROM public.product AS product
         WHERE product.prodcode ~ '^NB[0-9]{4}$';

        IF v_highest_number >= 9999 THEN
            RAISE EXCEPTION 'The product code range NB0001-NB9999 is exhausted.'
                USING ERRCODE = '54000';
        END IF;

        v_prodcode :=
            'NB' || pg_catalog.lpad((v_highest_number + 1)::TEXT, 4, '0');

        BEGIN
            INSERT INTO public.product (prodcode, description, unit)
            VALUES (v_prodcode, v_description, p_unit);
            RETURN v_prodcode;
        EXCEPTION WHEN unique_violation THEN
            IF v_attempt = 5 THEN
                RAISE;
            END IF;
        END;
    END LOOP;

    RAISE EXCEPTION 'Unable to assign a unique product code.'
        USING ERRCODE = '23505';
END;
$function$;

CREATE OR REPLACE FUNCTION public.product_edit(
    p_actor_user_id UUID,
    p_prodcode TEXT,
    p_description TEXT,
    p_unit TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_prodcode TEXT;
    v_description TEXT;
    v_updated_rows BIGINT;
BEGIN
    v_prodcode := pg_catalog.upper(pg_catalog.btrim(p_prodcode));
    IF v_prodcode IS NULL OR v_prodcode !~ '^[A-Z]{2}[0-9]{4}$' THEN
        RAISE EXCEPTION 'Invalid product code.'
            USING ERRCODE = '22023';
    END IF;

    v_description := NULLIF(pg_catalog.btrim(p_description), '');
    IF v_description IS NULL THEN
        RAISE EXCEPTION 'Enter a product description.'
            USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.char_length(v_description) > 30 THEN
        RAISE EXCEPTION 'Product description must be 30 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;
    IF p_unit IS NULL OR p_unit NOT IN ('pc', 'ea', 'mtr', 'pkg', 'ltr') THEN
        RAISE EXCEPTION 'Select a valid unit.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.product_actor_context(
          p_actor_user_id,
          'product.edit'
      ) AS actor;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    UPDATE public.product
       SET description = v_description,
           unit = p_unit
     WHERE prodcode = v_prodcode
       AND NOT is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Active product not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

ALTER FUNCTION public.product_actor_context(UUID, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.product_add(UUID, TEXT, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.product_edit(UUID, TEXT, TEXT, TEXT)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.product_actor_context(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.product_add(UUID, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.product_edit(UUID, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.product_actor_context(UUID, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.product_add(UUID, TEXT, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.product_edit(UUID, TEXT, TEXT, TEXT)
    TO service_role;

COMMIT;
