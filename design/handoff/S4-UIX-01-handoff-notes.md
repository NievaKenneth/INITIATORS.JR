# S4-UIX-01 — Sales Wireframes and Line Items

## 1. Scope

This handoff documents the static Sales wireframes in [S4-UIX-01-sales-wireframes.html](../html/S4-UIX-01-sales-wireframes.html). It follows the existing Customer, Product, and HR component patterns and the design-system tokens. The deliverable is design documentation only; no application code or database schema is changed.

The workspace did not contain a PDF matching `Hope_Inc_ERP_Student_Guide.pdf`, so the Sales section could not be read directly. The wireframes are source-grounded in the checked-in Sales pages, rights catalog, input validators, RPC migrations, and Sales database views.

## 2. Screen map

| Screen | Role / state | Main contents |
| --- | --- | --- |
| Sales list | Admin / Superadmin | Search/date filters, Active / Inactive / All counts, sale table, status, stamp, permitted actions |
| Sales list | User | Search/date filters, active-only table, optional rights-dependent actions |
| New/Edit Sale | Authorized role | Read-only Transaction No, sales date, customer, salesperson, Save/Cancel |
| Sale Details | Authorized Detail Viewer | Header summary, line-item table, grand total, conditional Add Line |
| Add/Edit Line Item | Authorized line action | Product, quantity, read-only unit price as of sale date, line total |
| Rights variants | User | Hidden controls for missing Add/Edit/Delete/Detail rights |
| State examples | All authorized roles | Empty list, empty lines, field errors, duplicate product, missing price |
| Confirm Delete | Authorized deleter | Sale/line confirmation, blocked sale delete |

## 3. Sales list

### 3.1 Admin / Superadmin

- Components: page heading, conditional `+ New Sale`, search and date filters, status tabs, data table, inactive-row styling, status/stamp/action cells.
- Columns: Transaction No, Sales Date, Customer Name, Salesperson Name, Total, Status, Stamp, Actions.
- Status tabs: Active, Inactive, and All with counts from the current search/date filter.
- Actions:
  - Details is available when the sale detail view is available.
  - Edit, Add, and Delete are role/right dependent.
  - Inactive rows show Restore instead of Delete.
- Restore is Admin/Superadmin-only; no separate restore right is defined.
- Data: `SALES` supplies the header and status/stamp; `CUSTOMER` supplies the name; `EMPLOYEE` supplies the salesperson name; `SALESDETAIL` and `PRICEHIST` supply the Total.

### 3.2 User

- Active-only records; no status tabs/counts, Status, Stamp, inactive rows, or Restore.
- Columns: Transaction No, Sales Date, Customer Name, Salesperson Name, Total, and Actions only if at least one action is available.
- Hide `+ New Sale` unless `sales.sale.add`.
- Hide Delete unless `sales.sale.delete`.
- Hide Edit unless `sales.sale.edit`.
- Hide Details unless `sales.saleDetail.view`.
- Each right is evaluated independently.

## 4. New Sale / Edit Sale header form

- Purpose: create or edit the `SALES` header.
- New Sale and Edit Sale use the same modal style. Edit Sale is a modal, and its Transaction No is read-only.
- Sale Details remains a separate page at `/sales/[transno]`.
- Transaction No: Add shows `Assigned when saved`; Edit shows the existing `TRdddddd` value. Both are read-only. Final Add assignment is server-generated.
- Sales Date: required real date; it becomes the effective-date reference for every line unit price.
- Customer: required active customer drop-down.
- Salesperson: required active, non-separated employee drop-down.
- Save and Cancel.
- Exact current validation examples:
  - `Enter a valid sales date.`
  - `Select a customer.`
  - `Select a valid salesperson.`
  - Generic save failure: `Unable to save sale. Please try again.`
- Fields: `SALES.transno`, `SALES.salesdate`, `SALES.custno`, `SALES.empno`; dropdown records come from active customer and employee views.

## 5. Sale Details

- Components: summary card, line-item table, Add Line button, Grand Total, Back to Sales link.
- Header summary: Transaction No, Sales Date, Customer, Salesperson.
- User with no `sales.saleDetail.view` sees an access message instead of the detail content.
- Admin/Superadmin bypass the Detail action-right checks.
- Actions:
  - Add Line requires `sales.saleDetail.add` and a view right for a User.
  - Edit Line requires `sales.saleDetail.edit` and a view right for a User.
  - Delete Line requires `sales.saleDetail.delete` and a view right for a User.
- Data: `SALESDETAIL` supplies product code and quantity; `PRODUCT` supplies description/unit; `PRICEHIST` supplies the unit price effective on or before the sale date.
- Line Total is quantity multiplied by that historical unit price. Grand Total is the sum of active line totals.

## 6. Add / Edit Line Item

- Add fields: Product and Quantity.
- Edit fields: locked Product and editable Quantity.
- Edit Line uses a small dialog. DEV may keep inline if it already works.
- Unit Price is read-only and labeled “as of Sales Date.”
- Line Total updates from Quantity and the as-of unit price.
- Quantity is a whole number with a minimum of 1.
- The Product drop-down on Add excludes active products already on the sale and products with no qualifying price.
- Duplicate product on an already active sale is rejected with `Product is already on this sale.`
- Missing active product or missing as-of price: `Product must be active and have a price as of the sale date.`

## 7. Rights-based behavior

| Right | UI effect |
| --- | --- |
| `sales.sale.add` | Show `+ New Sale` |
| `sales.sale.edit` | Show Edit Sale action |
| `sales.sale.delete` | Show Delete Sale action |
| `sales.saleDetail.view` | Allow details and price/line content |
| `sales.saleDetail.add` | Show `+ Add Line` |
| `sales.saleDetail.edit` | Show Edit Line |
| `sales.saleDetail.delete` | Show Delete Line |

Admin/Superadmin bypass these action-right checks. Hidden controls are not authorization; APIs enforce the same rights.

## 8. States and exact messages

| State | Message / behavior |
| --- | --- |
| Empty Sale list | `No sales found.` |
| Empty Sale Details | `No sale details yet.` |
| Missing Sales Date | `Enter a valid sales date.` |
| Missing customer | `Select a customer.` |
| Missing salesperson | `Select a valid salesperson.` |
| Invalid/zero quantity | `Quantity must be a whole number of at least 1.` |
| Duplicate product | `Product is already on this sale.` |
| Missing price | `Product must be active and have a price as of the sale date.` |
| Sale save failure | `Unable to save sale. Please try again.` |
| Sale delete blocked | `Remove the sale's line items and payments first.` |
| Sale delete generic failure | `Unable to delete sale. Please try again.` |
| Line save failure | `Unable to save this sale detail. Please try again.` |
| Line delete failure | `Unable to delete this sale detail. Please try again.` |

Deletion is soft-delete. Sale deletion is blocked while active line items or payments remain. Product deletion is not part of this task.

## 9. Accessibility and interaction

- Use visible labels, semantic `<table>`, `<th scope="col">`, and associated field errors.
- Set `aria-invalid="true"` and `aria-describedby` on invalid controls.
- Confirmation dialogs use `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`.
- Initial focus in confirm-delete goes to Cancel.
- Escape closes when no request is pending; do not dismiss during a busy request.
- Preserve keyboard focus and existing visible focus treatment.
- Keep tables horizontally scrollable rather than compressing columns below usable widths.
- Do not communicate Status or rights through color alone.

## 10. Open questions for DEV

1. **PDF source:** A file matching `Hope_Inc_ERP_Student_Guide.pdf` was not present in the repository. DEV should confirm whether section 3.6 contains requirements that differ from the checked-in implementation.
2. **Sale delete button:** Admin/Superadmin bypass action-right checks; Users require `sales.sale.delete`. Confirm no other sale-head deletion rule is intended.
3. **Blocked delete copy:** This task shows the existing exact sale block copy and disabled confirm after that server response. Verify whether all sale delete failures should disable retry or keep it available.
4. **Quantity database type:** Confirm the database quantity column allows whole numbers only, or whether decimals must be kept.

Balance is designed in S4-UIX-02 and built in S4-DEV-06.

## 11. Source references

- Existing design system: `design/html/UIX-01-design-system.html`
- Earlier low-fi patterns: `design/html/S2-UIX-01-customer-wireframes.html`, `design/html/S2-UIX-02-product-wireframes.html`, `design/html/S3-UIX-02-employee-wireframes.html`
- Current Sales UI: `src/app/sales/page.tsx`, `src/app/sales/[transno]/page.tsx`
- Sales components: `src/features/sales/NewSaleForm.tsx`, `src/features/sales/SaleDetailsManager.tsx`, `src/features/sales/SalesStatusAction.tsx`
- Validators and access: `src/lib/sales-input.ts`, `src/lib/sales-detail-input.ts`, `src/lib/sales-mutation-access.ts`, `src/lib/sales-detail-mutation-access.ts`
- Sales RPC/schema: `supabase/migrations/20261125120000_rights_dialog_and_audit.sql`, `20261207174000_sales_add_rpc.sql`, `20261207180000_sales_detail_rpc.sql`, `20261207210000_sales_soft_delete_restore_rpc.sql`
- Sales totals: `database/queries/S4-DBA-01-sales-totals-line-amounts.sql`
