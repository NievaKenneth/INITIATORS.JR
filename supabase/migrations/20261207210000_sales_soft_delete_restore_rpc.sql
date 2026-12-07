BEGIN;

CREATE OR REPLACE FUNCTION public.sales_status_actor_context(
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

    IF NOT FOUND
       OR v_role_code IS NULL
       OR v_role_code NOT IN ('user', 'admin', 'superadmin') THEN
        RAISE EXCEPTION 'Active app user not found.'
            USING ERRCODE = '42501';
    END IF;

    IF p_admin_only THEN
        IF v_role_code NOT IN ('admin', 'superadmin') THEN
            RAISE EXCEPTION 'Only Admin or Superadmin can restore sales.'
                USING ERRCODE = '42501';
        END IF;
    ELSIF p_required_right IS DISTINCT FROM 'sales.sale.delete' THEN
        RAISE EXCEPTION 'Invalid Sales right.'
            USING ERRCODE = '22023';
    ELSIF v_role_code = 'user' AND NOT EXISTS (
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
           AND permission.right_code = p_required_right
           AND NOT permission.is_deleted
    ) THEN
        RAISE EXCEPTION 'Sales module access and sales.sale.delete are required.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY SELECT v_role_code, v_audit_username;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sales_delete(
    p_actor_user_id UUID,
    p_transno TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_transno TEXT;
    v_is_deleted BOOLEAN;
    v_updated_rows BIGINT;
BEGIN
    v_transno := pg_catalog.btrim(p_transno);
    IF v_transno IS NULL OR v_transno !~ '^TR[0-9]{6}$' THEN
        RAISE EXCEPTION 'Invalid transaction number.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.sales_status_actor_context(
          p_actor_user_id,
          'sales.sale.delete',
          FALSE
      ) AS actor;

    SELECT sale.is_deleted
      INTO v_is_deleted
      FROM public.sales AS sale
     WHERE sale.transno = v_transno
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Sale not found.'
            USING ERRCODE = 'P0002';
    END IF;
    IF v_is_deleted THEN
        RAISE EXCEPTION 'Sale is already inactive.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    UPDATE public.sales
       SET is_deleted = TRUE
     WHERE transno = v_transno
       AND NOT is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Active sale not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sales_restore(
    p_actor_user_id UUID,
    p_transno TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_transno TEXT;
    v_is_deleted BOOLEAN;
    v_updated_rows BIGINT;
BEGIN
    v_transno := pg_catalog.btrim(p_transno);
    IF v_transno IS NULL OR v_transno !~ '^TR[0-9]{6}$' THEN
        RAISE EXCEPTION 'Invalid transaction number.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.sales_status_actor_context(
          p_actor_user_id,
          NULL,
          TRUE
      ) AS actor;

    SELECT sale.is_deleted
      INTO v_is_deleted
      FROM public.sales AS sale
     WHERE sale.transno = v_transno
     FOR UPDATE;

    IF NOT FOUND OR NOT v_is_deleted THEN
        RAISE EXCEPTION 'Inactive sale not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM pg_catalog.set_config(
        'app.username',
        v_audit_username,
        TRUE
    );

    UPDATE public.sales
       SET is_deleted = FALSE
     WHERE transno = v_transno
       AND is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Inactive sale not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

ALTER FUNCTION public.sales_status_actor_context(UUID, TEXT, BOOLEAN)
    OWNER TO postgres;
ALTER FUNCTION public.sales_delete(UUID, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.sales_restore(UUID, TEXT)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.sales_status_actor_context(UUID, TEXT, BOOLEAN)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sales_delete(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sales_restore(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.sales_status_actor_context(UUID, TEXT, BOOLEAN)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.sales_delete(UUID, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.sales_restore(UUID, TEXT)
    TO service_role;

COMMIT;
