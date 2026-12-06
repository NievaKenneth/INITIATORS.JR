BEGIN;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.employee_lifecycle_actor_context(
    p_actor_user_id UUID,
    p_required_right TEXT,
    p_admin_only BOOLEAN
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
        RAISE EXCEPTION 'The app user is not authorized for employee operations.'
            USING ERRCODE = '42501';
    END IF;

    IF p_admin_only THEN
        IF v_role_code NOT IN ('admin', 'superadmin') THEN
            RAISE EXCEPTION 'Only Admin or Superadmin can restore employees.'
                USING ERRCODE = '42501';
        END IF;
    ELSIF p_required_right IS NULL
       OR p_required_right NOT IN (
           'humanResources.employee.delete',
           'humanResources.employee.edit'
       ) THEN
        RAISE EXCEPTION 'Invalid employee right.'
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

CREATE OR REPLACE FUNCTION public.employee_soft_delete(
    p_actor_user_id UUID,
    p_empno TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_empno TEXT;
    v_updated_rows BIGINT;
BEGIN
    v_empno := pg_catalog.btrim(p_empno);
    IF v_empno IS NULL OR v_empno !~ '^[0-9]{5}$' THEN
        RAISE EXCEPTION 'Invalid employee number.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.employee_lifecycle_actor_context(
          p_actor_user_id,
          'humanResources.employee.delete',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    UPDATE public.employee
       SET is_deleted = TRUE
     WHERE empno = v_empno
       AND NOT is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Active employee not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.employee_restore(
    p_actor_user_id UUID,
    p_empno TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_empno TEXT;
    v_updated_rows BIGINT;
BEGIN
    v_empno := pg_catalog.btrim(p_empno);
    IF v_empno IS NULL OR v_empno !~ '^[0-9]{5}$' THEN
        RAISE EXCEPTION 'Invalid employee number.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.employee_lifecycle_actor_context(
          p_actor_user_id,
          NULL,
          TRUE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    UPDATE public.employee
       SET is_deleted = FALSE
     WHERE empno = v_empno
       AND is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Inactive employee not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.employee_set_separation(
    p_actor_user_id UUID,
    p_empno TEXT,
    p_sepdate DATE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_empno TEXT;
    v_hiredate DATE;
BEGIN
    v_empno := pg_catalog.btrim(p_empno);
    IF v_empno IS NULL OR v_empno !~ '^[0-9]{5}$' THEN
        RAISE EXCEPTION 'Invalid employee number.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.employee_lifecycle_actor_context(
          p_actor_user_id,
          'humanResources.employee.edit',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    SELECT employee.hiredate
      INTO v_hiredate
      FROM public.employee AS employee
     WHERE employee.empno = v_empno
       AND NOT employee.is_deleted
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active employee not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF p_sepdate IS NOT NULL AND p_sepdate < v_hiredate THEN
        RAISE EXCEPTION 'Separation date cannot be before the hire date.'
            USING ERRCODE = '22023';
    END IF;

    UPDATE public.employee
       SET sepdate = p_sepdate
     WHERE empno = v_empno
       AND NOT is_deleted;
END;
$function$;

ALTER FUNCTION public.employee_lifecycle_actor_context(UUID, TEXT, BOOLEAN)
    OWNER TO postgres;
ALTER FUNCTION public.employee_soft_delete(UUID, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.employee_restore(UUID, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.employee_set_separation(UUID, TEXT, DATE)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.employee_lifecycle_actor_context(UUID, TEXT, BOOLEAN)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.employee_soft_delete(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.employee_restore(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.employee_set_separation(UUID, TEXT, DATE)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.employee_lifecycle_actor_context(UUID, TEXT, BOOLEAN)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.employee_soft_delete(UUID, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.employee_restore(UUID, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.employee_set_separation(UUID, TEXT, DATE)
    TO service_role;

COMMIT;
