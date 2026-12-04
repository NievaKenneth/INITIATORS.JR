# S2-DBA-05 — Demo Data for Customer, Product, and Price History

## Objective

Verify that the database contains usable demo data for the Customer, Product, and Price History screens.

The sprint task is to provide demo data for these three areas. The Student Guide's suggested build order calls for inserting sample data so screens can be tested immediately. Its Products and Price History section explains that a product's current price is determined from the latest effective price date that is not in the future.

## Existing seed data

The repository's base migration, `supabase/migrations/20261124061800_hope_base_schema_and_seed.sql`, already inserts sample customer, product, and price-history records. The live database was checked before making any changes to avoid duplicate inserts.

## Live database verification

### Record counts

| Table | Total records | Active records |
|---|---:|---:|
| customer | 82 | 82 |
| product | 57 | 57 |
| pricehist | 79 | 79 |

### Customer and product variety

The existing grouped checks from S2-DBA-03 confirmed these active values:

Customer payment terms:
- COD: 24
- 30D: 28
- 45D: 30

Product units:
- ea: 37
- pc: 20

### Price history coverage

| Check | Result |
|---|---|
| Active price-history records | 79 |
| Distinct products with prices | 57 |
| Earliest effective date | 2010-05-15 |
| Latest effective date | 2011-02-01 |

### Sample product price histories

| Product | Description | Unit | Effective date | Unit price |
|---|---|---|---|---:|
| PC0001 | CyberpowerPC Gamer | ea | 2010-05-15 | 499.99 |
| PC0001 | CyberpowerPC Gamer | ea | 2010-07-12 | 454.54 |
| NB0005 | Apple Mac Pro Laptop | ea | 2011-02-01 | 1184.72 |

PC0001 demonstrates a product with multiple price-history rows. NB0005 demonstrates a later effective price.

## Outcome

- [x] Customer demo data exists and is active.
- [x] Product demo data exists and is active.
- [x] Price-history demo data exists and is active.
- [x] Payment-term and product-unit variety is present.
- [x] Price history covers all 57 products and includes multiple effective dates.
- [x] Sample prices were checked against the expected effective-date records.
- [x] No duplicate demo records were inserted.
- [x] No schema or data changes were necessary; the existing seed data already satisfies this task's demo-data requirement.

## Source references

- Hope, Inc. ERP Student Guide, section 3.4, Products and their price history (page 8).
- Hope, Inc. ERP Student Guide, section 4.1, Suggested build order (page 17).
- Repository base migration: `supabase/migrations/20261124061800_hope_base_schema_and_seed.sql`.
