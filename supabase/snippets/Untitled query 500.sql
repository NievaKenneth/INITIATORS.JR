DO $$
DECLARE
    v_admin_id UUID;
    v_user_id UUID;
BEGIN
    SELECT id INTO STRICT v_admin_id
    FROM auth.users
    WHERE email = 'admin@test.local';

    SELECT id INTO STRICT v_user_id
    FROM auth.users
    WHERE email = 'user1@test.local';

    INSERT INTO public.app_user (
        user_id, first_name, last_name, email, role_code, status,
        is_blocked, must_change_password
    )
    VALUES
        (v_admin_id, 'Local', 'Superadmin', 'admin@test.local',
         'superadmin', 'Active', FALSE, FALSE),
        (v_user_id, 'Test', 'User', 'user1@test.local',
         'user', 'Active', FALSE, FALSE)
    ON CONFLICT (user_id) DO UPDATE SET
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        email = EXCLUDED.email,
        role_code = EXCLUDED.role_code,
        status = EXCLUDED.status,
        is_blocked = EXCLUDED.is_blocked,
        must_change_password = EXCLUDED.must_change_password;
END;
$$;