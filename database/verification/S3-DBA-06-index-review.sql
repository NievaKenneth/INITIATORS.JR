-- S3-DBA-06
-- Read-only index inventory and database size review.
--
-- Run in Supabase SQL Editor. This script does not create or drop indexes.
-- Review the returned index definitions and usage statistics before proposing
-- additional indexes. PostgreSQL statistics may reset after maintenance/restarts.

-- 1. Inventory indexes on the main ERP tables.
SELECT
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
      'employee',
      'department',
      'job',
      'jobhistory',
      'app_user',
      'customer',
      'product',
      'pricehist',
      'sales',
      'salesdetail',
      'payment'
  )
ORDER BY tablename, indexname;

-- 2. Review index usage counters.
-- idx_scan = number of index scans since statistics were last reset.
-- A low/zero value alone is not proof that an index should be removed:
-- consider table size, rare queries, constraints, and statistics reset time.
SELECT
    s.relname AS table_name,
    i.relname AS index_name,
    x.idx_scan,
    x.idx_tup_read,
    x.idx_tup_fetch,
    pg_size_pretty(pg_relation_size(i.oid)) AS index_size
FROM pg_stat_user_indexes AS x
JOIN pg_class AS i
    ON i.oid = x.indexrelid
JOIN pg_class AS s
    ON s.oid = x.relid
WHERE s.relnamespace = 'public'::regnamespace
  AND s.relname IN (
      'employee',
      'department',
      'job',
      'jobhistory',
      'app_user',
      'customer',
      'product',
      'pricehist',
      'sales',
      'salesdetail',
      'payment'
  )
ORDER BY s.relname, i.relname;

-- 3. Review table sizes and estimated row counts.
SELECT
    schemaname,
    relname AS table_name,
    n_live_tup AS estimated_live_rows,
    n_dead_tup AS estimated_dead_rows,
    pg_size_pretty(pg_total_relation_size(relid)) AS total_size
FROM pg_stat_user_tables
WHERE schemaname = 'public'
  AND relname IN (
      'employee',
      'department',
      'job',
      'jobhistory',
      'app_user',
      'customer',
      'product',
      'pricehist',
      'sales',
      'salesdetail',
      'payment'
  )
ORDER BY pg_total_relation_size(relid) DESC;

-- 4. Confirm key Sprint 3 indexes exist.
-- Expected: uq_jobhistory_empno_effdate_active and idx_app_user_empno.
SELECT
    indexname,
    tablename,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
      'uq_jobhistory_empno_effdate_active',
      'idx_app_user_empno'
  )
ORDER BY indexname;

-- 5. Inspect the query plan for an employee's current job.
-- EXPLAIN (without ANALYZE) plans the query without executing it.
EXPLAIN
SELECT *
FROM public.v_employee_current_job
WHERE empno = 'D9001';
