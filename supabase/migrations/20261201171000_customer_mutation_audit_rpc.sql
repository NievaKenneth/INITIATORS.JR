BEGIN;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.customer_actor_context(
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

    IF v_role_code NOT IN ('user', 'admin', 'superadmin') THEN
        RAISE EXCEPTION 'The app user is not authorized for customer operations.'
            USING ERRCODE = '42501';
    END IF;

    IF p_admin_only THEN
        IF v_role_code NOT IN ('admin', 'superadmin') THEN
            RAISE EXCEPTION 'Only Admin or Superadmin can restore customers.'
                USING ERRCODE = '42501';
        END IF;
    ELSIF p_required_right NOT IN (
        'customer.add',
        'customer.edit',
        'customer.delete'
    ) THEN
        RAISE EXCEPTION 'Invalid customer right.'
            USING ERRCODE = '22023';
    ELSIF v_role_code = 'user' AND NOT EXISTS (
        SELECT 1
          FROM public.user_permission AS permission
          JOIN public.rights AS right_catalog
            ON right_catalog.right_code = permission.right_code
          JOIN public.user_module_permission AS module_permission
            ON module_permission.user_id = permission.user_id
           AND module_permission.module_code = right_catalog.module_code
           AND module_permission.module_code IN ('customer', 'customers')
         WHERE permission.user_id = p_actor_user_id
           AND permission.right_code = p_required_right
           AND NOT permission.is_deleted
           AND NOT module_permission.is_deleted
    ) THEN
        RAISE EXCEPTION 'Customer module access and the required right are needed.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY SELECT v_role_code, v_audit_username;
END;
$function$;

CREATE OR REPLACE FUNCTION public.customer_add(
    p_actor_user_id UUID,
    p_custno TEXT,
    p_custname TEXT,
    p_address TEXT,
    p_payterm TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_custno TEXT;
    v_custname TEXT;
    v_address TEXT;
BEGIN
    IF p_custno IS NULL
       OR pg_catalog.btrim(p_custno) = ''
       OR pg_catalog.char_length(pg_catalog.btrim(p_custno)) > 5 THEN
        RAISE EXCEPTION 'Cust No is required and must be 5 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;
    IF p_custname IS NULL
       OR pg_catalog.btrim(p_custname) = ''
       OR pg_catalog.char_length(pg_catalog.btrim(p_custname)) > 20 THEN
        RAISE EXCEPTION 'Customer Name is required and must be 20 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;
    IF p_address IS NOT NULL
       AND pg_catalog.char_length(pg_catalog.btrim(p_address)) > 50 THEN
        RAISE EXCEPTION 'Address must be 50 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;
    IF p_payterm IS NULL OR p_payterm NOT IN ('COD', '30D', '45D') THEN
        RAISE EXCEPTION 'Pay Terms must be COD, 30D, or 45D.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.customer_actor_context(
          p_actor_user_id,
          'customer.add',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    v_custno := pg_catalog.btrim(p_custno);
    v_custname := pg_catalog.btrim(p_custname);
    v_address := NULLIF(pg_catalog.btrim(p_address), '');

    INSERT INTO public.customer (custno, custname, address, payterm)
    VALUES (v_custno, v_custname, v_address, p_payterm);
END;
$function$;

CREATE OR REPLACE FUNCTION public.customer_edit(
    p_actor_user_id UUID,
    p_custno TEXT,
    p_custname TEXT,
    p_address TEXT,
    p_payterm TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_custno TEXT;
    v_custname TEXT;
    v_address TEXT;
    v_updated_rows BIGINT;
BEGIN
    IF p_custno IS NULL
       OR pg_catalog.btrim(p_custno) = ''
       OR pg_catalog.char_length(pg_catalog.btrim(p_custno)) > 5 THEN
        RAISE EXCEPTION 'Cust No is required and must be 5 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;
    IF p_custname IS NULL
       OR pg_catalog.btrim(p_custname) = ''
       OR pg_catalog.char_length(pg_catalog.btrim(p_custname)) > 20 THEN
        RAISE EXCEPTION 'Customer Name is required and must be 20 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;
    IF p_address IS NOT NULL
       AND pg_catalog.char_length(pg_catalog.btrim(p_address)) > 50 THEN
        RAISE EXCEPTION 'Address must be 50 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;
    IF p_payterm IS NULL OR p_payterm NOT IN ('COD', '30D', '45D') THEN
        RAISE EXCEPTION 'Pay Terms must be COD, 30D, or 45D.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.customer_actor_context(
          p_actor_user_id,
          'customer.edit',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    v_custno := pg_catalog.btrim(p_custno);
    v_custname := pg_catalog.btrim(p_custname);
    v_address := NULLIF(pg_catalog.btrim(p_address), '');

    UPDATE public.customer
       SET custname = v_custname,
           address = v_address,
           payterm = p_payterm
     WHERE custno = v_custno
       AND NOT is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Active customer not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.customer_soft_delete(
    p_actor_user_id UUID,
    p_custno TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_custno TEXT;
    v_updated_rows BIGINT;
BEGIN
    IF p_custno IS NULL
       OR pg_catalog.btrim(p_custno) = ''
       OR pg_catalog.char_length(pg_catalog.btrim(p_custno)) > 5 THEN
        RAISE EXCEPTION 'Cust No is required and must be 5 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.customer_actor_context(
          p_actor_user_id,
          'customer.delete',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    v_custno := pg_catalog.btrim(p_custno);

    UPDATE public.customer
       SET is_deleted = TRUE
     WHERE custno = v_custno
       AND NOT is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Active customer not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.customer_restore(
    p_actor_user_id UUID,
    p_custno TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_custno TEXT;
    v_updated_rows BIGINT;
BEGIN
    IF p_custno IS NULL
       OR pg_catalog.btrim(p_custno) = ''
       OR pg_catalog.char_length(pg_catalog.btrim(p_custno)) > 5 THEN
        RAISE EXCEPTION 'Cust No is required and must be 5 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.customer_actor_context(
          p_actor_user_id,
          NULL,
          TRUE
      ) AS actor;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    v_custno := pg_catalog.btrim(p_custno);

    UPDATE public.customer
       SET is_deleted = FALSE
     WHERE custno = v_custno
       AND is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Inactive customer not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

ALTER FUNCTION public.customer_actor_context(UUID, TEXT, BOOLEAN)
    OWNER TO postgres;
ALTER FUNCTION public.customer_add(UUID, TEXT, TEXT, TEXT, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.customer_edit(UUID, TEXT, TEXT, TEXT, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.customer_soft_delete(UUID, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.customer_restore(UUID, TEXT)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.customer_actor_context(UUID, TEXT, BOOLEAN)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.customer_add(UUID, TEXT, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.customer_edit(UUID, TEXT, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.customer_soft_delete(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.customer_restore(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.customer_actor_context(UUID, TEXT, BOOLEAN)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.customer_add(UUID, TEXT, TEXT, TEXT, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.customer_edit(UUID, TEXT, TEXT, TEXT, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.customer_soft_delete(UUID, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.customer_restore(UUID, TEXT)
    TO service_role;

COMMIT;
