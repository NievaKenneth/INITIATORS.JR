BEGIN;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.employee_actor_context(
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
        RAISE EXCEPTION 'The app user is not authorized for employee operations.'
            USING ERRCODE = '42501';
    END IF;

    IF p_required_right IS NULL
       OR p_required_right NOT IN (
           'humanResources.employee.add',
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

CREATE OR REPLACE FUNCTION public.employee_add(
    p_actor_user_id UUID,
    p_lastname TEXT,
    p_firstname TEXT,
    p_gender TEXT,
    p_birthdate DATE,
    p_hiredate DATE
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_lastname TEXT;
    v_firstname TEXT;
    v_empno TEXT;
    v_highest_number INTEGER;
BEGIN
    v_lastname := NULLIF(pg_catalog.btrim(p_lastname), '');
    IF v_lastname IS NULL THEN
        RAISE EXCEPTION 'Enter a last name.'
            USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.char_length(v_lastname) > 15 THEN
        RAISE EXCEPTION 'Last Name must be 15 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;

    v_firstname := NULLIF(pg_catalog.btrim(p_firstname), '');
    IF v_firstname IS NULL THEN
        RAISE EXCEPTION 'Enter a first name.'
            USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.char_length(v_firstname) > 15 THEN
        RAISE EXCEPTION 'First Name must be 15 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;

    IF p_gender IS NULL OR p_gender NOT IN ('M', 'F') THEN
        RAISE EXCEPTION 'Select Male or Female.'
            USING ERRCODE = '22023';
    END IF;
    IF p_birthdate IS NULL OR p_birthdate > CURRENT_DATE THEN
        RAISE EXCEPTION 'Birth Date must be a real date and cannot be in the future.'
            USING ERRCODE = '22023';
    END IF;
    IF p_hiredate IS NULL THEN
        RAISE EXCEPTION 'Enter a valid hire date.'
            USING ERRCODE = '22023';
    END IF;
    IF p_hiredate < p_birthdate THEN
        RAISE EXCEPTION 'Hire Date cannot be before Birth Date.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.employee_actor_context(
          p_actor_user_id,
          'humanResources.employee.add'
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('hope.employee.number'),
        0
    );

    SELECT COALESCE(
               MAX(employee.empno::INTEGER),
               0
           )
      INTO v_highest_number
      FROM public.employee AS employee
     WHERE employee.empno ~ '^[0-9]{5}$';

    IF v_highest_number >= 99999 THEN
        RAISE EXCEPTION 'The employee number range 00001-99999 is exhausted.'
            USING ERRCODE = '54000';
    END IF;

    v_empno := pg_catalog.lpad((v_highest_number + 1)::TEXT, 5, '0');

    INSERT INTO public.employee (
        empno,
        lastname,
        firstname,
        gender,
        birthdate,
        hiredate
    )
    VALUES (
        v_empno,
        v_lastname,
        v_firstname,
        p_gender,
        p_birthdate,
        p_hiredate
    );

    RETURN v_empno;
END;
$function$;

CREATE OR REPLACE FUNCTION public.employee_edit(
    p_actor_user_id UUID,
    p_empno TEXT,
    p_lastname TEXT,
    p_firstname TEXT,
    p_gender TEXT,
    p_birthdate DATE,
    p_hiredate DATE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_empno TEXT;
    v_lastname TEXT;
    v_firstname TEXT;
    v_updated_rows BIGINT;
BEGIN
    v_empno := pg_catalog.btrim(p_empno);
    IF v_empno IS NULL OR v_empno !~ '^[0-9]{5}$' THEN
        RAISE EXCEPTION 'Invalid employee number.'
            USING ERRCODE = '22023';
    END IF;

    v_lastname := NULLIF(pg_catalog.btrim(p_lastname), '');
    IF v_lastname IS NULL THEN
        RAISE EXCEPTION 'Enter a last name.'
            USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.char_length(v_lastname) > 15 THEN
        RAISE EXCEPTION 'Last Name must be 15 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;

    v_firstname := NULLIF(pg_catalog.btrim(p_firstname), '');
    IF v_firstname IS NULL THEN
        RAISE EXCEPTION 'Enter a first name.'
            USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.char_length(v_firstname) > 15 THEN
        RAISE EXCEPTION 'First Name must be 15 characters or fewer.'
            USING ERRCODE = '22023';
    END IF;

    IF p_gender IS NULL OR p_gender NOT IN ('M', 'F') THEN
        RAISE EXCEPTION 'Select Male or Female.'
            USING ERRCODE = '22023';
    END IF;
    IF p_birthdate IS NULL OR p_birthdate > CURRENT_DATE THEN
        RAISE EXCEPTION 'Birth Date must be a real date and cannot be in the future.'
            USING ERRCODE = '22023';
    END IF;
    IF p_hiredate IS NULL THEN
        RAISE EXCEPTION 'Enter a valid hire date.'
            USING ERRCODE = '22023';
    END IF;
    IF p_hiredate < p_birthdate THEN
        RAISE EXCEPTION 'Hire Date cannot be before Birth Date.'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.employee_actor_context(
          p_actor_user_id,
          'humanResources.employee.edit'
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    UPDATE public.employee
       SET lastname = v_lastname,
           firstname = v_firstname,
           gender = p_gender,
           birthdate = p_birthdate,
           hiredate = p_hiredate
     WHERE empno = v_empno
       AND NOT is_deleted;

    GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
    IF v_updated_rows = 0 THEN
        RAISE EXCEPTION 'Active employee not found.'
            USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

ALTER FUNCTION public.employee_actor_context(UUID, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.employee_add(UUID, TEXT, TEXT, TEXT, DATE, DATE)
    OWNER TO postgres;
ALTER FUNCTION public.employee_edit(UUID, TEXT, TEXT, TEXT, TEXT, DATE, DATE)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.employee_actor_context(UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.employee_add(UUID, TEXT, TEXT, TEXT, DATE, DATE)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.employee_edit(UUID, TEXT, TEXT, TEXT, TEXT, DATE, DATE)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.employee_actor_context(UUID, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.employee_add(UUID, TEXT, TEXT, TEXT, DATE, DATE)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.employee_edit(UUID, TEXT, TEXT, TEXT, TEXT, DATE, DATE)
    TO service_role;

COMMIT;
