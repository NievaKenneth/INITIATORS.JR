BEGIN;

CREATE OR REPLACE FUNCTION public.fn_audit_log_page(
    p_table_name TEXT DEFAULT NULL,
    p_action TEXT DEFAULT NULL,
    p_action_by TEXT DEFAULT NULL,
    p_record_key TEXT DEFAULT NULL,
    p_from_date DATE DEFAULT NULL,
    p_to_date DATE DEFAULT NULL,
    p_page_size INTEGER DEFAULT 25,
    p_page_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
    total_count BIGINT,
    audit_id BIGINT,
    table_name VARCHAR(30),
    action VARCHAR(7),
    record_key VARCHAR(60),
    old_values JSONB,
    new_values JSONB,
    action_by VARCHAR(50),
    action_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    IF p_table_name IS NOT NULL
       AND p_table_name NOT IN (
           'employee',
           'department',
           'job',
           'jobhistory',
           'customer',
           'sales',
           'salesdetail',
           'product',
           'payment',
           'pricehist',
           'user_permission'
       ) THEN
        RAISE EXCEPTION 'Invalid audit table filter.'
            USING ERRCODE = '22023';
    END IF;

    IF p_action IS NOT NULL
       AND pg_catalog.upper(p_action) NOT IN ('ADD', 'EDIT', 'DELETE', 'RESTORE') THEN
        RAISE EXCEPTION 'Invalid audit action filter.'
            USING ERRCODE = '22023';
    END IF;

    IF p_from_date IS NOT NULL
       AND p_to_date IS NOT NULL
       AND p_from_date > p_to_date THEN
        RAISE EXCEPTION 'From date must be on or before To date.'
            USING ERRCODE = '22023';
    END IF;

    IF p_page_size IS NULL OR p_page_size < 1 OR p_page_size > 100
       OR p_page_offset IS NULL OR p_page_offset < 0 THEN
        RAISE EXCEPTION 'Invalid audit page range.'
            USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    WITH filtered AS MATERIALIZED (
        SELECT audit_log.audit_id,
               audit_log.table_name,
               audit_log.action,
               audit_log.record_key,
               audit_log.old_values,
               audit_log.new_values,
               audit_log.action_by,
               audit_log.action_at
          FROM public.audit_log AS audit_log
         WHERE (p_table_name IS NULL OR audit_log.table_name = p_table_name)
           AND (
               p_action IS NULL
               OR audit_log.action = pg_catalog.upper(p_action)
           )
           AND (
               p_action_by IS NULL
               OR audit_log.action_by ILIKE '%' || p_action_by || '%'
           )
           AND (
               p_record_key IS NULL
               OR audit_log.record_key ILIKE '%' || p_record_key || '%'
           )
           AND (
               p_from_date IS NULL
               OR audit_log.action_at >= (
                   p_from_date::TIMESTAMP AT TIME ZONE 'Asia/Manila'
               )
           )
           AND (
               p_to_date IS NULL
               OR audit_log.action_at < (
                   (p_to_date + 1)::TIMESTAMP AT TIME ZONE 'Asia/Manila'
               )
           )
    ),
    totals AS (
        SELECT COUNT(*)::BIGINT AS total_count
          FROM filtered
    ),
    page_rows AS (
        SELECT filtered.audit_id,
               filtered.table_name,
               filtered.action,
               filtered.record_key,
               filtered.old_values,
               filtered.new_values,
               filtered.action_by,
               filtered.action_at
          FROM filtered
         ORDER BY filtered.action_at DESC, filtered.audit_id DESC
         LIMIT p_page_size
        OFFSET p_page_offset
    )
    SELECT totals.total_count,
           page_rows.audit_id,
           page_rows.table_name,
           page_rows.action,
           page_rows.record_key,
           page_rows.old_values,
           page_rows.new_values,
           page_rows.action_by,
           page_rows.action_at
      FROM totals
      LEFT JOIN page_rows ON TRUE
     ORDER BY page_rows.action_at DESC NULLS LAST,
              page_rows.audit_id DESC NULLS LAST;
END;
$function$;

ALTER FUNCTION public.fn_audit_log_page(
    TEXT, TEXT, TEXT, TEXT, DATE, DATE, INTEGER, INTEGER
) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.fn_audit_log_page(
    TEXT, TEXT, TEXT, TEXT, DATE, DATE, INTEGER, INTEGER
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_audit_log_page(
    TEXT, TEXT, TEXT, TEXT, DATE, DATE, INTEGER, INTEGER
) TO service_role;

REVOKE ALL ON TABLE public.audit_log
    FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.audit_log TO service_role;

COMMIT;
