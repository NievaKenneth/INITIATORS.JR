# S2-DBA-06 — Search Performance Check and Index Tuning

## Scope

Review the existing indexes and table statistics for customer, product, and price history. Run representative customer and product search queries and a price-history lookup using EXPLAIN (ANALYZE, BUFFERS). Decide whether additional indexes are justified by the observed workload and measured performance.

## Existing indexes

The live database reported these indexes:

| Table | Index | Definition |
|---|---|---|
| customer | customer_pkey | UNIQUE BTREE (custno) |
| product | product_pkey | UNIQUE BTREE (prodcode) |
| pricehist | pricehist_pkey | UNIQUE BTREE (effdate, prodcode) |

No other indexes were reported for these three tables.

## Table size and scan statistics

| Table | Total size | Sequential scans | Index scans | Estimated live rows |
|---|---:|---:|---:|---:|
| customer | 72 kB | 107 | 349 | 82 |
| product | 64 kB | 14 | 799 | 57 |
| pricehist | 64 kB | 12 | 62 | 79 |

The customer and product tables are small. Their sequential scans are expected to be efficient at this size.

## Measured query plans

### Customer search

Representative contains-style ILIKE search across custno, custname, address, and payterm, ordered by custno.

- Plan: Sequential Scan on customer, followed by an in-memory quicksort.
- Rows returned: 28; rows removed by filter: 54.
- Execution time: 0.603 ms.
- Shared buffer hits: 6.
- No additional index is justified by this measured result and current table size.

### Product search

Representative contains-style ILIKE search across prodcode, description, and unit, ordered by prodcode.

- Plan: Sequential Scan on product, followed by an in-memory quicksort.
- Rows returned: 37; rows removed by filter: 20.
- Execution time: 0.399 ms.
- Shared buffer hits: 5.
- No additional index is justified by this measured result and current table size.

### Price-history lookup

Lookup for prodcode PC0001 with effdate <= 2010-07-12, ordered by effdate descending, limited to one row.

- Plan: Backward Index Scan using pricehist_pkey.
- Index condition uses effdate and prodcode.
- Rows returned: 1.
- Execution time: 1.245 ms.
- Shared buffer hits: 2.
- The existing composite primary-key index already supports this lookup.

## Index tuning decision

No new indexes were added.

The customer and product search queries completed in 0.603 ms and 0.399 ms respectively on tables containing approximately 82 and 57 rows. Their sequential scans are appropriate for the current small data volumes. The price-history query used the existing composite primary-key index and completed in 1.245 ms.

Additional indexes for the current contains-style searches would add storage and write-maintenance overhead without a demonstrated performance need. Reassess if the tables grow substantially or measured search latency becomes a problem.

## Verification

- [x] Inspected indexes on customer, product, and pricehist.
- [x] Reviewed table sizes and scan statistics.
- [x] Measured customer search with EXPLAIN (ANALYZE, BUFFERS).
- [x] Measured product search with EXPLAIN (ANALYZE, BUFFERS).
- [x] Measured price-history lookup with EXPLAIN (ANALYZE, BUFFERS).
- [x] Confirmed price-history lookup uses pricehist_pkey.
- [x] Documented why no additional indexes are warranted at current table sizes.

**Database impact:** Read-only inspection and EXPLAIN ANALYZE queries. No schema or data changes were made.
