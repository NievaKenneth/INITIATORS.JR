select u.email, a.role_code, a.status, a.is_blocked, a.must_change_password
from auth.users u
left join public.app_user a on a.user_id = u.id;