BEGIN;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.job_history_actor_context(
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
        RAISE EXCEPTION 'The app user is not authorized for job history operations.'
            USING ERRCODE = '42501';
    END IF;

    IF p_admin_only THEN
        IF v_role_code NOT IN ('admin', 'superadmin') THEN
            RAISE EXCEPTION 'Only Admin or Superadmin can restore job history.'
                USING ERRCODE = '42501';
        END IF;
    ELSIF p_required_right IS NULL
       OR p_required_right NOT IN (
           'humanResources.jobHistory.add',
           'humanResources.jobHistory.edit',
           'humanResources.jobHistory.delete'
       ) THEN
        RAISE EXCEPTION 'Invalid job history right.'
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

CREATE OR REPLACE FUNCTION public.job_history_add(
    p_actor_user_id UUID,
    p_empno TEXT,
    p_jobcode TEXT,
    p_effdate DATE,
    p_salary NUMERIC,
    p_deptcode TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_empno TEXT;
    v_jobcode TEXT;
    v_deptcode TEXT;
    v_hiredate DATE;
BEGIN
    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.job_history_actor_context(
          p_actor_user_id,
          'humanResources.jobHistory.add',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    v_empno := pg_catalog.btrim(p_empno);
    v_jobcode := pg_catalog.btrim(p_jobcode);
    v_deptcode := pg_catalog.btrim(p_deptcode);

    IF v_empno IS NULL OR v_empno !~ '^[0-9]{5}$' THEN
        RAISE EXCEPTION 'Invalid employee number.'
            USING ERRCODE = '22023';
    END IF;
    IF v_jobcode IS NULL OR v_jobcode = '' OR pg_catalog.char_length(v_jobcode) > 4 THEN
        RAISE EXCEPTION 'Select an active job.'
            USING ERRCODE = '22023';
    END IF;
    IF v_deptcode IS NULL OR v_deptcode = '' OR pg_catalog.char_length(v_deptcode) > 3 THEN
        RAISE EXCEPTION 'Select an active department.'
            USING ERRCODE = '22023';
    END IF;
    IF p_effdate IS NULL THEN
        RAISE EXCEPTION 'Enter a valid effective date.'
            USING ERRCODE = '22023';
    END IF;
    IF p_salary IS NULL
       OR p_salary < 0
       OR p_salary > 99999999.99
       OR p_salary <> pg_catalog.round(p_salary, 2) THEN
        RAISE EXCEPTION 'Salary must be between 0 and 99999999.99 with no more than 2 decimal places.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('hope.job_history.employee'),
        pg_catalog.hashtext(v_empno)
    );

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
    IF p_effdate < v_hiredate THEN
        RAISE EXCEPTION 'Effective date cannot be before the employee hire date.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
      FROM public.job AS job
     WHERE job.jobcode = v_jobcode
       AND NOT job.is_deleted
     FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Select an active job.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
      FROM public.department AS department
     WHERE department.deptcode = v_deptcode
       AND NOT department.is_deleted
     FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Select an active department.'
            USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM public.jobhistory AS history
         WHERE history.empno = v_empno
           AND history.effdate = p_effdate
           AND NOT history.is_deleted
    ) THEN
        RAISE EXCEPTION 'An employee cannot have two active job history rows with the same effective date.'
            USING ERRCODE = '23505';
    END IF;

    INSERT INTO public.jobhistory (
        empno,
        jobcode,
        effdate,
        salary,
        deptcode
    )
    VALUES (
        v_empno,
        v_jobcode,
        p_effdate,
        p_salary,
        v_deptcode
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.job_history_edit(
    p_actor_user_id UUID,
    p_empno TEXT,
    p_jobcode TEXT,
    p_effdate DATE,
    p_salary NUMERIC,
    p_deptcode TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_empno TEXT;
    v_jobcode TEXT;
    v_deptcode TEXT;
    v_hiredate DATE;
BEGIN
    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.job_history_actor_context(
          p_actor_user_id,
          'humanResources.jobHistory.edit',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    v_empno := pg_catalog.btrim(p_empno);
    v_jobcode := pg_catalog.btrim(p_jobcode);
    v_deptcode := pg_catalog.btrim(p_deptcode);

    IF v_empno IS NULL OR v_empno !~ '^[0-9]{5}$'
       OR v_jobcode IS NULL OR v_jobcode = ''
       OR pg_catalog.char_length(v_jobcode) > 4
       OR p_effdate IS NULL THEN
        RAISE EXCEPTION 'Invalid job history key.'
            USING ERRCODE = '22023';
    END IF;
    IF v_deptcode IS NULL OR v_deptcode = '' OR pg_catalog.char_length(v_deptcode) > 3 THEN
        RAISE EXCEPTION 'Select an active department.'
            USING ERRCODE = '22023';
    END IF;
    IF p_salary IS NULL
       OR p_salary < 0
       OR p_salary > 99999999.99
       OR p_salary <> pg_catalog.round(p_salary, 2) THEN
        RAISE EXCEPTION 'Salary must be between 0 and 99999999.99 with no more than 2 decimal places.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('hope.job_history.employee'),
        pg_catalog.hashtext(v_empno)
    );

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
    IF p_effdate < v_hiredate THEN
        RAISE EXCEPTION 'Effective date cannot be before the employee hire date.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
      FROM public.job AS job
     WHERE job.jobcode = v_jobcode
       AND NOT job.is_deleted
     FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Select an active job.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
      FROM public.department AS department
     WHERE department.deptcode = v_deptcode
       AND NOT department.is_deleted
     FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Select an active department.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
      FROM public.jobhistory AS history
     WHERE history.empno = v_empno
       AND history.jobcode = v_jobcode
       AND history.effdate = p_effdate
       AND NOT history.is_deleted
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active job history row not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM public.jobhistory AS history
         WHERE history.empno = v_empno
           AND history.effdate = p_effdate
           AND NOT history.is_deleted
           AND history.jobcode <> v_jobcode
    ) THEN
        RAISE EXCEPTION 'An employee cannot have two active job history rows with the same effective date.'
            USING ERRCODE = '23505';
    END IF;

    UPDATE public.jobhistory
       SET salary = p_salary,
           deptcode = v_deptcode
     WHERE empno = v_empno
       AND jobcode = v_jobcode
       AND effdate = p_effdate
       AND NOT is_deleted;
END;
$function$;

CREATE OR REPLACE FUNCTION public.job_history_soft_delete(
    p_actor_user_id UUID,
    p_empno TEXT,
    p_jobcode TEXT,
    p_effdate DATE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_empno TEXT;
    v_jobcode TEXT;
BEGIN
    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.job_history_actor_context(
          p_actor_user_id,
          'humanResources.jobHistory.delete',
          FALSE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    v_empno := pg_catalog.btrim(p_empno);
    v_jobcode := pg_catalog.btrim(p_jobcode);
    IF v_empno IS NULL OR v_empno !~ '^[0-9]{5}$'
       OR v_jobcode IS NULL OR v_jobcode = ''
       OR pg_catalog.char_length(v_jobcode) > 4
       OR p_effdate IS NULL THEN
        RAISE EXCEPTION 'Invalid job history key.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('hope.job_history.employee'),
        pg_catalog.hashtext(v_empno)
    );

    PERFORM 1
      FROM public.employee AS employee
     WHERE employee.empno = v_empno
       AND NOT employee.is_deleted
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active employee not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
      FROM public.jobhistory AS history
     WHERE history.empno = v_empno
       AND history.jobcode = v_jobcode
       AND history.effdate = p_effdate
       AND NOT history.is_deleted
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active job history row not found.'
            USING ERRCODE = 'P0002';
    END IF;

    UPDATE public.jobhistory
       SET is_deleted = TRUE
     WHERE empno = v_empno
       AND jobcode = v_jobcode
       AND effdate = p_effdate
       AND NOT is_deleted;
END;
$function$;

CREATE OR REPLACE FUNCTION public.job_history_restore(
    p_actor_user_id UUID,
    p_empno TEXT,
    p_jobcode TEXT,
    p_effdate DATE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
    v_audit_username TEXT;
    v_empno TEXT;
    v_jobcode TEXT;
    v_hiredate DATE;
    v_salary NUMERIC;
    v_deptcode TEXT;
BEGIN
    SELECT actor.audit_username
      INTO v_audit_username
      FROM public.job_history_actor_context(
          p_actor_user_id,
          NULL,
          TRUE
      ) AS actor;

    PERFORM pg_catalog.set_config('app.username', v_audit_username, TRUE);

    v_empno := pg_catalog.btrim(p_empno);
    v_jobcode := pg_catalog.btrim(p_jobcode);
    IF v_empno IS NULL OR v_empno !~ '^[0-9]{5}$'
       OR v_jobcode IS NULL OR v_jobcode = ''
       OR pg_catalog.char_length(v_jobcode) > 4
       OR p_effdate IS NULL THEN
        RAISE EXCEPTION 'Invalid job history key.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('hope.job_history.employee'),
        pg_catalog.hashtext(v_empno)
    );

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

    SELECT history.salary, history.deptcode
      INTO v_salary, v_deptcode
      FROM public.jobhistory AS history
     WHERE history.empno = v_empno
       AND history.jobcode = v_jobcode
       AND history.effdate = p_effdate
       AND history.is_deleted
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Inactive job history row not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF p_effdate < v_hiredate THEN
        RAISE EXCEPTION 'Effective date cannot be before the employee hire date.'
            USING ERRCODE = '22023';
    END IF;
    IF v_salary IS NULL
       OR v_salary < 0
       OR v_salary > 99999999.99
       OR v_salary <> pg_catalog.round(v_salary, 2) THEN
        RAISE EXCEPTION 'Salary must be between 0 and 99999999.99 with no more than 2 decimal places.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
      FROM public.job AS job
     WHERE job.jobcode = v_jobcode
       AND NOT job.is_deleted
     FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'The history job must be active before it can be restored.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM 1
      FROM public.department AS department
     WHERE department.deptcode = v_deptcode
       AND NOT department.is_deleted
     FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'The history department must be active before it can be restored.'
            USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM public.jobhistory AS history
         WHERE history.empno = v_empno
           AND history.effdate = p_effdate
           AND NOT history.is_deleted
    ) THEN
        RAISE EXCEPTION 'An employee cannot have two active job history rows with the same effective date.'
            USING ERRCODE = '23505';
    END IF;

    UPDATE public.jobhistory
       SET is_deleted = FALSE
     WHERE empno = v_empno
       AND jobcode = v_jobcode
       AND effdate = p_effdate
       AND is_deleted;
END;
$function$;

ALTER FUNCTION public.job_history_actor_context(UUID, TEXT, BOOLEAN)
    OWNER TO postgres;
ALTER FUNCTION public.job_history_add(UUID, TEXT, TEXT, DATE, NUMERIC, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.job_history_edit(UUID, TEXT, TEXT, DATE, NUMERIC, TEXT)
    OWNER TO postgres;
ALTER FUNCTION public.job_history_soft_delete(UUID, TEXT, TEXT, DATE)
    OWNER TO postgres;
ALTER FUNCTION public.job_history_restore(UUID, TEXT, TEXT, DATE)
    OWNER TO postgres;

REVOKE ALL ON FUNCTION public.job_history_actor_context(UUID, TEXT, BOOLEAN)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.job_history_add(UUID, TEXT, TEXT, DATE, NUMERIC, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.job_history_edit(UUID, TEXT, TEXT, DATE, NUMERIC, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.job_history_soft_delete(UUID, TEXT, TEXT, DATE)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.job_history_restore(UUID, TEXT, TEXT, DATE)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.job_history_actor_context(UUID, TEXT, BOOLEAN)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.job_history_add(UUID, TEXT, TEXT, DATE, NUMERIC, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.job_history_edit(UUID, TEXT, TEXT, DATE, NUMERIC, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.job_history_soft_delete(UUID, TEXT, TEXT, DATE)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.job_history_restore(UUID, TEXT, TEXT, DATE)
    TO service_role;

COMMIT;
