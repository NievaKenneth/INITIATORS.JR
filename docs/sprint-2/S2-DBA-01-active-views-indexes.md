**Close #: 70**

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

At the time of inspection, all 82 customer rows and all 57 product rows were active.

### Safe soft-delete behavior test

A temporary customer (`TST99`) and product (`TST999`) were inserted and tested inside a transaction that ended with `ROLLBACK`.

Observed results after setting `is_deleted = TRUE`:

| Test | Rows visible in active view | Soft-deleted rows retained in base table |
|---|---:|---:|
| customer after delete | 0 | 1 |
| product after delete | 0 | 1 |

This confirms that both active views exclude soft-deleted rows while the base records remain retained. The test transaction was rolled back; no persistent test records were intended to remain.

## Read-only verification SQL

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
- [x] Soft-delete exclusion was behaviorally tested for both customer and product; base rows were retained and the transaction was rolled back.

**Database impact:** Read-only inspection plus a temporary transaction-based test that was rolled back. No persistent production schema or test data changes were intended.

**Status recommendation:** S2-DBA-01 verification is complete and ready for review.
