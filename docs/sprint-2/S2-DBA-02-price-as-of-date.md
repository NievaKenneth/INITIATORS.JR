# S2-DBA-02 — Query: Current Price as of a Given Date

## Task
**Task ID:** S2-DBA-02  
**Sprint:** 2  
**Role:** DB Admin  
**Due:** Sprint Day 4

## Objective
Return each active product's price that was effective on or before a requested date. If a product has no price history effective by that date, its current price is `NULL`.

This follows the Hope, Inc. Student Guide, section 3.4 (page 8): the Current Price is the row with the latest effective date that is not in the future.

## Query tested

The query uses `product_active` and `pricehist_active`, so soft-deleted products and price-history rows are excluded.

```sql
-- Change this date to check prices at a different point in time.
WITH params AS (
    SELECT DATE '2010-06-01' AS as_of_date
)
SELECT
    p.prodcode,
    p.description,
    p.unit,
    params.as_of_date,
    ph.effdate AS price_effective_date,
    ph.unitprice AS current_price
FROM product_active p
CROSS JOIN params
LEFT JOIN LATERAL (
    SELECT
        h.effdate,
        h.unitprice
    FROM pricehist_active h
    WHERE h.prodcode = p.prodcode
      AND h.effdate <= params.as_of_date
    ORDER BY h.effdate DESC
    LIMIT 1
) ph ON TRUE
ORDER BY p.prodcode;
```

## Verification

The full product query was run in the Supabase SQL Editor for `2010-06-01`. It returned active products and correctly showed `NULL` for products without an effective price by that date.

A targeted test query was then run for four product/date combinations:

| Product | As-of date | Returned effective date | Returned price | Result |
|---|---|---|---:|---|
| PC0001 | 2010-07-11 | 2010-05-15 | 499.99 | PASS |
| PC0001 | 2010-07-12 | 2010-07-12 | 454.54 | PASS |
| NB0005 | 2010-12-31 | NULL | NULL | PASS |
| NB0005 | 2011-02-01 | 2011-02-01 | 1,184.72 | PASS |

## Acceptance checks

- [x] Select the latest effective price on or before the requested date.
- [x] Do not select a future-effective price.
- [x] Return `NULL` when no price is effective by the requested date.
- [x] Include active products even when they have no price history yet.
- [x] Exclude soft-deleted price-history rows by querying `pricehist_active`.
- [x] Verify price change boundary and no-price/first-price cases with four test cases.

## Database impact
This task required a read-only query and test queries only. No schema changes or persistent data changes were made.

## Status
**S2-DBA-02 query implementation and verification complete. Ready for review.**
