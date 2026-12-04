# S2-DBA-03 — Validation Constraints (payterm and unit)

## Task
**Task ID:** S2-DBA-03  
**Sprint:** 2  
**Role:** DB Admin  
**Due:** Sprint Day 5

## Objective
Ensure customer payment terms and product units accept only the defined values.

## Existing database constraints
The base schema migration already defines both CHECK constraints:

- `customer.payterm`: `VARCHAR(3)`, constraint `pay_ck`, allowed values: `COD`, `30D`, `45D`.
- `product.unit`: `VARCHAR(3)`, constraint `unit_ck`, allowed values: `pc`, `ea`, `mtr`, `pkg`, `ltr`.

No schema change was necessary because the required constraints were already present in the migration.

## Verification

The following invalid-value tests were run in the Supabase SQL Editor using `BAD` (three characters) for both columns. Each insert was expected to raise a CHECK constraint violation, which the test block caught and reported as PASS.

- Invalid customer payment term (`payterm = 'BAD'`): **PASS — rejected**.
- Invalid product unit (`unit = 'BAD'`): **PASS — rejected**.

An earlier attempt used `INVALID` for `payterm`, but that value exceeded the column's `VARCHAR(3)` limit and raised a length error before reaching the CHECK constraint. The corrected `BAD` test specifically verified the CHECK constraint.

### Existing data counts

| Customer payment term | Records |
|---|---:|
| COD | 24 |
| 30D | 28 |
| 45D | 30 |
| **Total** | **82** |

| Product unit | Records |
|---|---:|
| ea | 37 |
| pc | 20 |
| **Total** | **57** |

The grouped counts show that all existing customer payment terms and product units are among the allowed values.

## Acceptance checks

- [x] Customer payment term is restricted to `COD`, `30D`, or `45D`.
- [x] Product unit is restricted to `pc`, `ea`, `mtr`, `pkg`, or `ltr`.
- [x] Invalid customer payment term is rejected by the CHECK constraint.
- [x] Invalid product unit is rejected by the CHECK constraint.
- [x] Existing customer and product values were checked and counted.
- [x] No unnecessary schema changes or persistent test records were introduced.

## Database impact
No schema changes were required. The existing migration already contains both constraints. Invalid-value tests were caught as constraint violations and did not leave test records behind.

## Status
**S2-DBA-03 verification complete. Ready for review.**
