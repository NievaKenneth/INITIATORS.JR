BEGIN;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.department_actor_context(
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
        RAISE EXCEPTION 'The app user is not authorized for department operations.'
            USING ERRCODE = '42501';
    END IF;

    IF p_admin_only THEN
        IF v_role_code NOT IN ('admin', 'superadmin') THEN
            RAISE EXCEPTION 'Only Admin or Superadmin can restore departments.'
                USING ERRCODE = '42501';
        END IF;
    ELSIF p_required_right IS NULL
       OR p_required_right NOT IN (
           'humanResources.department.add',
           'humanResources.department.edit',
           'humanResources.department.delete'
       ) THEN
        RAISE EXCEPTION 'Invalid department right.'
            USING ERRCODE = '22023';
    ELSIF v_role_code = 'user' AND NOT EXISTS (
        SELECT 1
          FROM public.user_permission AS permission
          JOIN public.rights AS right_catalog
            ON right_catalog.right_code = permission.right_code
          JOIN public.user_module_permission AS module_permission
            ON module_permission.user_id = permission.user_id
           AND module_permission.module_code = right_catalog.module_code
           AND module_permission.module_code = 'hr'
         WHERE permission.user_id = p_actor_user_id
           AND permission.right_code = p_required_right
           AND NOT permission.is_deleted
           AND NOT module_permission.is_deleted
    ) THEN
        RAISE EXCEPTION 'Human Resources module access and the required right are needed.'
            USING ERRCODE = '42501';
    END IF;

    RETURN QUERY SELECT v_role_code, v_audit_username;
END;
$function$;

CREATE OR REPLACE FUNCTION public.department_add(
    p_actor_user_id UUID,
    p_deptcode TEXT,
    p_deptname TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_deptcode TEXT;
    v_deptname TEXT;
BEGIN
    v_deptcode := pg_catalog.btrim(p_deptcode);
    IF v_deptcode IS NULL OR v_deptcode !~ '^[A-Z0-9]{2,3}$' THEN
        RAISE EXCEPTION 'Department code must be 2 to 3 uppercase letters or digits.'
            USING ERRCODE = '22023';
    END IF;

    v_deptname := NULLIF(pg_catalog.btrim(p_deptname), '');
    IF v_deptname IS NULL THEN
        RAISE EXCEPTION 'Enter a department name.'
            USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.char_length(v_deptname) > 20 THEN
        RAISE EXCEPTION 'Department Name must be 20 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.department_actor_context(
          p_actor_user_id,
          'humanResources.department.add',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    INSERT INTO public.department (deptcode, deptname)
    VALUES (v_deptcode, v_deptname);
END;
$function$;

CREATE OR REPLACE FUNCTION public.department_edit(
    p_actor_user_id UUID,
    p_deptcode TEXT,
    p_deptname TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_deptcode TEXT;
    v_deptname TEXT;
    v_updated_rows BIGINT;
BEGIN
    v_deptcode := pg_catalog.btrim(p_deptcode);
    IF v_deptcode IS NULL OR v_deptcode !~ '^[A-Z0-9]{2,3}$' THEN
        RAISE EXCEPTION 'Invalid department code.'
            USING ERRCODE = '22023';
    END IF;

    v_deptname := NULLIF(pg_catalog.btrim(p_deptname), '');
    IF v_deptname IS NULL THEN
        RAISE EXCEPTION 'Enter a department name.'
            USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.char_length(v_deptname) > 20 THEN
        RAISE EXCEPTION 'Department Name must be 20 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.department_actor_context(
          p_actor_user_id,
          'humanResources.department.edit',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    UPDATE public.department
       SET deptname = v_deptname
     WHERE deptcode = v_deptcode
       AND NOT is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Active department not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.department_soft_delete(
    p_actor_user_id UUID,
    p_deptcode TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_deptcode TEXT;
    v_updated_rows BIGINT;
BEGIN
    v_deptcode := pg_catalog.btrim(p_deptcode);
    IF v_deptcode IS NULL OR v_deptcode !~ '^[A-Z0-9]{2,3}$' THEN
        RAISE EXCEPTION 'Invalid department code.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.department_actor_context(
          p_actor_user_id,
          'humanResources.department.delete',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    UPDATE public.department
       SET is_deleted = TRUE
     WHERE deptcode = v_deptcode
       AND NOT is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Active department not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.department_restore(
    p_actor_user_id UUID,
    p_deptcode TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_deptcode TEXT;
    v_updated_rows BIGINT;
BEGIN
    v_deptcode := pg_catalog.btrim(p_deptcode);
    IF v_deptcode IS NULL OR v_deptcode !~ '^[A-Z0-9]{2,3}$' THEN
        RAISE EXCEPTION 'Invalid department code.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.department_actor_context(
          p_actor_user_id,
          NULL,
          TRUE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    UPDATE public.department
       SET is_deleted = FALSE
     WHERE deptcode = v_deptcode
       AND is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Inactive department not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

ALTER FUNCTION public.department_actor_context(UUID, TEXT, BOOLEAN)
    OWNER TO postgres;
ALTER FUNCTION public.department_add(UUID, TEXT, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.department_edit(UUID, TEXT, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.department_soft_delete(UUID, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.department_restore(UUID, TEXT)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.department_actor_context(UUID, TEXT, BOOLEAN)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.department_add(UUID, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.department_edit(UUID, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.department_soft_delete(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.department_restore(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.department_actor_context(UUID, TEXT, BOOLEAN)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.department_add(UUID, TEXT, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.department_edit(UUID, TEXT, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.department_soft_delete(UUID, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.department_restore(UUID, TEXT)
    TO service_role;

COMMIT;
