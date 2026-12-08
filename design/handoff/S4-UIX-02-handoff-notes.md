# S4-UIX-02 — Payment and Balance Wireframes

## 1. Scope

This handoff documents [S4-UIX-02-payment-balance-wireframes.html](../html/S4-UIX-02-payment-balance-wireframes.html). It follows S4-UIX-01 and the existing UIX component patterns. This is design documentation only; no application code or database files are changed.

## 2. Screen map

| Screen | Role / state | Main contents |
| --- | --- | --- |
| Payments panel | Authorized Admin/Superadmin or User | Sale header, Total/Paid/Balance, active payments table, conditional actions |
| Record Payment | Authorized adder | Read-only OR No/Trans No, Pay Date, Amount, balance hint |
| Edit Payment | Authorized editor | Read-only OR No/Trans No, editable Pay Date/Amount |
| Balance by Transaction | Admin/Superadmin or User | Sales totals, paid, balance, payment status, optional statuses and restore |
| Balance by Customer | Authorized Sales role | Customer rollup and clickable transactions |
| Rights variants | User | Hidden Add/Edit/Delete controls |
| Payment states | All authorized roles | Empty payments, fully paid, field errors, overpaid, empty balances |
| Confirm Delete Payment | Authorized deleter | Soft-delete confirmation and recalculated totals |

## 3. Payments panel

- The panel is opened from the Sale Details page or a payment action in the Sales navigation.
- Header summary: Trans No, Sales Date, Customer.
- Summary fields:
  - Total = active line quantities × unit price from `PRICEHIST` effective on or before the sale date.
  - Paid = sum of active `PAYMENT.amount` rows for the transaction.
  - Balance = Total minus Paid.
- Payment table: OR No, Pay Date, Amount, and conditional Actions.
- Add control: `+ Record Payment`.
- No payments: `No payments recorded yet.`
- User: active payment rows only; no Status, Stamp, inactive rows, or Restore.
- Admin/Superadmin: active/inactive payment administration may include Status, Stamp, and Restore under the final payment status implementation.

## 4. Record Payment dialog

- Fields:
  - OR No: read-only, `Assigned when saved`, generated as `ORdddddd`.
  - Pay Date: required real date.
  - Amount: required, greater than zero, maximum `99999999.99`, at most two decimal places.
  - Trans No: read-only.
- Balance due is shown beneath Amount as a hint.
- Save and Cancel.
- The current app grants recording only to Admin/Superadmin or to a User with `sales.saleDetail.view` and `sales.sale.edit`.
- No payment-specific Add right exists in the rights catalog.

## 5. Edit Payment dialog

- OR No and Trans No are read-only.
- Pay Date and Amount are editable.
- Product/line data is not included.
- Editing recalculates Paid and Balance.
- This wireframe reserves payment Edit rights; no Edit Payment implementation is present in the inspected app.

## 6. Balance by transaction

- Proposed view or Sales tab columns: Trans No, Date, Customer, Total, Paid, Balance, status badge.
- Status rules:
  - `Unpaid`: Paid = 0
  - `Partially Paid`: 0 < Paid < Total
  - `Paid`: Paid = Total
  - `Overpaid`: Paid > Total
- A Trans No opens the same payment panel or Sale Details payment section.
- Active/inactive sale tabs and Status/Stamp columns remain role-dependent.
- Soft-deleted payments are excluded from Paid and therefore recalculate Balance.

## 7. Balance by customer

- Columns: Customer, Total Sales, Total Paid, Balance.
- Customer row is a link/button that reveals or filters the customer's transactions.
- Customer totals are the sum of active transaction balances and payments.
- Transaction detail columns: Trans No, Date, Total, Paid, Balance, payment status.
- Empty text: `No balance records found.`

## 8. Field mapping

| View/screen field | Source |
| --- | --- |
| Trans No, Sales Date, Customer | `SALES.transno`, `SALES.salesdate`, `SALES.custno`; `CUSTOMER.custname` |
| Total | Sum of `SALESDETAIL.quantity × PRICEHIST.unitprice`, using the latest active price effective on or before `SALES.salesdate` |
| OR No, Pay Date, Amount | `PAYMENT.orno`, `PAYMENT.paydate`, `PAYMENT.amount` |
| Trans No on payment | `PAYMENT.transno` foreign key to `SALES.transno` |
| Paid | Sum of active `PAYMENT.amount` for each transaction |
| Balance | Sale total minus sum of active payments |
| Status | Derived from Paid and Total |
| Status/Stamp/Restore | `SALES` / `PAYMENT` status and audit stamp fields |

## 9. Rights matrix

| Control/right | Admin/Superadmin | User |
| --- | --- | --- |
| Record Payment | Shown; current app bypasses | Shown only with current view/edit access; proposed payment right is unresolved |
| Edit Payment | Shown under the final role model | Only with confirmed payment Edit right |
| Delete Payment | Shown under the final role model | Only with confirmed payment Delete right |
| View payments/balances | Allowed through Sales/Detail access | Only with Sales module access and Detail View when applicable |
| Restore payment | Admin/Superadmin only | Hidden |
| Payment Status/Stamp | Admin/Superadmin only | Hidden |

The current payment implementation requires `sales.saleDetail.view` and `sales.sale.edit` for a User. The Rights dialog has no payment-specific rights. DEV must confirm and add codes if the separate Add/Edit/Delete variants are to be supported.

## 10. States and message texts

| State | Text / behavior |
| --- | --- |
| No payments | `No payments recorded yet.` |
| Fully paid | `This sale is fully paid. Recording another payment is not available.` Hide or disable Record Payment and show a clear paid status |
| Missing amount | `Enter an amount greater than zero with up to 2 decimals.` |
| Amount zero/negative or above limit | `Amount must be between 0.01 and 99999999.99.` |
| Amount above balance due | `Amount cannot exceed the balance due.` Proposed until overpayment policy is decided |
| Missing/invalid payment date | `Enter a valid payment date.` |
| Payment save failure | `Unable to record payment. Please try again.` |
| Unable to confirm OR No | `Unable to confirm the recorded payment. Please refresh.` |
| Empty balance list | `No balance records found.` |
| Delete confirmation | `OR000008 for 10,000.00 will be marked inactive. It will no longer count toward Paid or Balance.` |
| Delete request failure | `Unable to delete payment. Please try again.` Proposed exact copy |

Do not show raw database/SQL errors.

## 11. Accessibility and interaction

- Use visible labels, semantic tables, and `<th scope="col">`.
- Associate field errors with `aria-describedby`; set `aria-invalid="true"`.
- Use `role="alert"` for form and request errors.
- Dialogs use `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`.
- Initial confirm-delete focus is Cancel.
- Escape closes a dismissible dialog only when no request is pending.
- Disable duplicate submissions and announce busy state with `Saving...`.
- Return focus to the control that opened a dialog after close.
- Keep payment tables horizontally scrollable on narrow screens.
- Do not rely on status color; show the status text.

## 12. Open questions for DEV

1. **Payment rights codes:** What rights codes should be used for payment Add, Edit, and Delete? No payment rights exist in the current Rights dialog. Should the existing `sales.sale.edit` + `sales.saleDetail.view` implementation remain for recording, or be replaced by dedicated codes?
2. **Overpayment policy:** Should overpayment be blocked with `Amount cannot exceed the balance due`, or allowed to create the existing `Overpaid` status and negative Balance?
3. **Soft-deleted payments:** Confirm that soft-deleted payments are excluded from `PAYMENT_ACTIVE` sums and therefore do not count toward Paid or Balance. Restoring a deleted payment must add it back to Paid and recalculating Balance.

## 13. Source references

- Existing Sales wireframes: `design/html/S4-UIX-01-sales-wireframes.html`, `design/handoff/S4-UIX-01-handoff-notes.md`
- Design system: `design/html/UIX-01-design-system.html`
- Current payment UI: `src/features/sales/PaymentsManager.tsx`
- Payment detail page: `src/app/sales/[transno]/page.tsx`
- Payment validator/access/API: `src/lib/sales-payment-input.ts`, `src/lib/sales-payment-mutation-access.ts`, `src/lib/sales-payment-api.ts`, `src/app/api/sales/[transno]/payments/route.ts`
- Payment RPC: `supabase/migrations/20261207202600_payment_add_rpc.sql`
- Balance views: `supabase/migrations/20261207204900_sales_balance_views.sql`, `database/queries/S4-DBA-02-payment-balance-view.sql`
