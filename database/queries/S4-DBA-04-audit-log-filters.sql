-- S4-DBA-04: Audit log query with filters
-- Source schema: HopeDB_audit.sql.txt
-- Reads the existing append-only audit_log table; does not modify data.
--
-- HOW TO USE:
-- 1. Change the values in the filters CTE below.
-- 2. Keep a filter as NULL to ignore it.
-- 3. Run the SELECT in Supabase SQL Editor.
--
-- Supported filters:
--   table_name  : exact table name, e.g. 'employee' or 'sales'
--   action      : ADD, EDIT, DELETE, or RESTORE
--   record_key  : partial match, e.g. '00055' or 'TR000093'
--   action_by   : partial match against the recorded user
--   from_date   : inclusive start date (Asia/Manila)
--   to_date     : inclusive end date (Asia/Manila)
--   search_text : partial match in record key, user, old values, or new values
--   page_size   : maximum rows returned
--   page_offset : rows to skip for pagination

WITH filters AS (
    SELECT
        NULL::VARCHAR(30) AS table_name,
        NULL::VARCHAR(7)  AS action,
        NULL::TEXT        AS record_key,
        NULL::TEXT        AS action_by,
        NULL::DATE        AS from_date,
        NULL::DATE        AS to_date,
        NULL::TEXT        AS search_text,
        100::INTEGER      AS page_size,
        0::INTEGER        AS page_offset
)
SELECT
    a.audit_id,
    a.table_name,
    a.action,
    a.record_key,
    a.old_values,
    a.new_values,
    a.action_by,
    a.action_at
FROM audit_log AS a
CROSS JOIN filters AS f
WHERE
    (f.table_name IS NULL OR a.table_name = f.table_name)
    AND (f.action IS NULL OR a.action = UPPER(f.action))
    AND (f.record_key IS NULL OR a.record_key ILIKE '%' || f.record_key || '%')
    AND (f.action_by IS NULL OR a.action_by ILIKE '%' || f.action_by || '%')
    AND (
        f.from_date IS NULL
        OR a.action_at >= (f.from_date::TIMESTAMP AT TIME ZONE 'Asia/Manila')
    )
    AND (
        f.to_date IS NULL
        OR a.action_at < ((f.to_date + 1)::TIMESTAMP AT TIME ZONE 'Asia/Manila')
    )
    AND (
        f.search_text IS NULL
        OR a.record_key ILIKE '%' || f.search_text || '%'
        OR a.action_by ILIKE '%' || f.search_text || '%'
        OR COALESCE(a.old_values::TEXT, '') ILIKE '%' || f.search_text || '%'
        OR COALESCE(a.new_values::TEXT, '') ILIKE '%' || f.search_text || '%'
    )
ORDER BY a.action_at DESC, a.audit_id DESC
LIMIT (SELECT GREATEST(page_size, 1) FROM filters)
OFFSET (SELECT GREATEST(page_offset, 0) FROM filters);

-- EXAMPLE FILTER CONFIGURATIONS (edit the filters CTE values above):
--
-- Employee history for employee 00055:
--   table_name = 'employee'
--   record_key = '00055'
--
-- Deletions made by a specific user:
--   action = 'DELETE'
--   action_by = 'user1'
--
-- All changes during March 2026:
--   from_date = DATE '2026-03-01'
--   to_date   = DATE '2026-03-31'
--
-- Search JSON old/new values and record keys:
--   search_text = 'Ursula'
--
-- To see all audit entries, leave the filters NULL and adjust page_size/page_offset.
