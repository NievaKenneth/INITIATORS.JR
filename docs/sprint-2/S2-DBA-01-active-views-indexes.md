# S2-DBA-01 — Customer and Product Active Views and Indexes

## Scope

Verify that the customer and product active views exist and exclude soft-deleted rows, inspect the indexes on both base tables, and decide whether additional indexes are justified by the observed workload.

## Findings

### Active views

The base migration `supabase/migrations/20261124061800_hope_base_schema_and_seed.sql` adds the `is_deleted` column to each table and creates a `<table>_active` view using:

```sql
CREATE VIEW <table>_active AS
SELECT * FROM <table>
WHERE NOT is_deleted;
```

The live database contains both `customer_active` and `product_active`. Their inspected definitions filter with `WHERE NOT is_deleted`.

### Existing indexes

The live database has these indexes:

| Table | Index | Definition |
|---|---|---|
| customer | customer_pkey | UNIQUE BTREE (custno) |
| product | product_pkey | UNIQUE BTREE (prodcode) |

These are the primary-key indexes automatically created by PostgreSQL. They support lookups by the key columns and the observed list ordering by `custno` and `prodcode`.

### Workload and table size

The inspected `pg_stat_statements` entries showed customer and product list queries, including ordering by their key columns. The customer table had approximately 82 live rows and the product table approximately 57 live rows at the time of inspection. The tables were approximately 72 kB and 64 kB respectively.

No repeated filter workload was found that justified adding another index. Given the small table sizes and the current query evidence, this task does not add speculative indexes.

### Active-row counts

At the time of inspection:

| Table | Total rows | Active rows | Rows returned by active view |
|---|---:|---:|---:|
| customer | 82 | 82 | 82 |
| product | 57 | 57 | 57 |

All current rows were active. Therefore, the view definitions were verified, but exclusion of a soft-deleted row was not behaviorally tested. No production rows were changed or deleted for this check.

## Read-only verification SQL

Run in the Supabase SQL Editor:

```sql
-- Confirm the active views exist.
SELECT table_name AS object_name, 'VIEW' AS object_type
FROM information_schema.views
WHERE table_schema = 'public'
  AND table_name IN ('customer_active', 'product_active')
UNION ALL
-- List indexes on the customer and product tables.
SELECT indexname AS object_name, 'INDEX' AS object_type
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('customer', 'product')
ORDER BY object_type, object_name;

-- Inspect the view definitions.
SELECT viewname, definition
FROM pg_views
WHERE schemaname = 'public'
  AND viewname IN ('customer_active', 'product_active');

-- Inspect exact index definitions.
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('customer', 'product')
ORDER BY tablename, indexname;

-- Compare base-table active rows with rows exposed by each view.
SELECT
    'customer' AS table_name,
    (SELECT COUNT(*) FROM customer) AS total_records,
    (SELECT COUNT(*) FROM customer WHERE is_deleted = FALSE) AS active_records,
    (SELECT COUNT(*) FROM customer_active) AS view_records
UNION ALL
SELECT
    'product',
    (SELECT COUNT(*) FROM product),
    (SELECT COUNT(*) FROM product WHERE is_deleted = FALSE),
    (SELECT COUNT(*) FROM product_active);
```

## Result and decision

- [x] Both active views exist.
- [x] Both view definitions filter out rows where `is_deleted` is true.
- [x] Primary-key indexes exist on `customer.custno` and `product.prodcode`.
- [x] Current query statistics and table sizes were reviewed.
- [x] No additional indexes were added because the current evidence does not justify them.
- [ ] Soft-delete exclusion still needs a safe behavioral test using an isolated test row or test database.

**Database impact:** Read-only inspection only. No production schema or data was changed.

**Status recommendation:** The view/index inspection is complete. Keep the task open until the soft-delete exclusion behavior is tested safely, if that behavior is required by the task acceptance criteria.
