# S2-DBA-04 — Verify Child-Record Delete Checks

## Objective

Verify that parent records cannot be soft-deleted while active child records still reference them:

- A customer with active sales records must be protected from soft deletion.
- A product with active salesdetail or pricehist records must be protected from soft deletion.

## Existing database implementation

The base schema migration `supabase/migrations/20261124061800_hope_base_schema_and_seed.sql` already defines the `trg_check_children()` trigger function and attaches the `customer_bu_check` and `product_bu_check` BEFORE UPDATE triggers.

The function checks the related active records when `is_deleted` changes from `FALSE` to `TRUE`. It raises an exception when active child records exist. No schema changes were required for this task.

## Verification

A PL/pgSQL test block attempted to soft-delete:

- A customer selected from the database that had at least one active sales record.
- Product `NB0005`, which had active related records.

The block caught the expected trigger exceptions and reported success for both checks. The test did not persist either soft deletion.

### Results

| Check | Result |
|---|---|
| Customer soft deletion blocked | PASS |
| Product soft deletion blocked | PASS |
| Unexpected errors | None reported |
| Schema changes required | No |

### Post-test record confirmation

A read-only query confirmed both selected records remained active:

| Record type | Record code | is_deleted | Active children |
|---|---|---:|---:|
| CUSTOMER | C0001 | false | 3 |
| PRODUCT | NB0005 | false | 27 |

The product's 27 active children are the combined count of active salesdetail and pricehist records.

## Acceptance

- [x] Customer soft deletion is blocked when active sales exist.
- [x] Product soft deletion is blocked when active salesdetail or pricehist records exist.
- [x] Test records remain active after verification.
- [x] Existing trigger implementation is sufficient; no schema changes were made.
