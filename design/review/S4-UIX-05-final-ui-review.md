# S4-UIX-05 Final UI Consistency and Usability Review

## 1. Summary

- **Findings:** 1 High · 11 Medium · 6 Low
- **Scope:** Current app source and UIX design/handoff documents for authentication, dashboards, Users/Rights, Customers, Products/Price History, HR, Sales/Sale Details/Payments/Balance, all seven Reports, and Audit Log.
- **Method:** Source and design-document review only. No app was started and no browser or live account was used. User role behavior, layouts, and interaction findings below are source-based unless stated otherwise.
- **User testing notes:** No additional notes were supplied.
- **What is working:** The app largely uses the Hope palette, labeled fields, visible focus classes, semantic table headers, and horizontally scrollable table wrappers. User module/report cards are permission-filtered, most action buttons are conditionally rendered, and each report checks its own right on the server. Admin/Superadmin list variants include deleted records, Status/Stamp fields, and Restore; User list queries use active records and omit those fields. Users with no modules and Users with no reports receive explanatory states.
- **Biggest risk:** A User without `sales.saleDetail.view` can follow the always-rendered transaction-number link and see sale date, customer, and salesperson details. The detail page gates line items and payments, but loads and renders the sale header before the view-right check.

## 2. Findings

| ID | Screen | Problem | Why it matters | Suggested fix | Severity | Suggested owner | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S4-UIX-05-01 | Sales list / Sale Details | **Source:** The Sales list always links `transno` to `/sales/[transno]`. The detail route loads and renders `salesdate`, `custno`/customer name, and `empno`/salesperson before gating Sale Details and Payments on `sales.saleDetail.view`. | A User without the view right still receives transaction-header data despite seeing “You do not have access to Sale Details.” | Enforce the view right before loading/rendering protected header data, or explicitly define and limit a separate header-view permission. Hide or replace the list link when access is absent. Keep a clear access-denied state without the record data. | High | DEV | Open |
| S4-UIX-05-02 | Sales list / Edit Sale | **Source:** The Sales list has New Sale and Delete/Restore actions, but no Edit Sale action or header-edit form. | The agreed S4 Sales workflow cannot edit a saved transaction header. | Add the scoped Edit Sale modal using the existing `sales.sale.edit` right, or record a deliberate product decision that header editing is out of scope. | Medium | DEV | Open |
| S4-UIX-05-03 | Sale Details / line items | **Source:** Add/Edit quantity inputs accept decimal steps (`0.01`), validators allow decimals, and displayed quantities use a two-decimal amount formatter. | This conflicts with S4’s whole-number quantity rule and can show values such as `10.00` instead of `10`. | After confirming the database contract, enforce integer quantities with minimum 1 in UI and server validation, and format quantities as whole numbers. | Medium | DEV / DBA | Open |
| S4-UIX-05-04 | Payments | **Source:** The app records payments only. The table has no Edit/Delete actions, no payment-specific rights are present, and payment recording is currently gated by `sales.saleDetail.view` plus `sales.sale.edit`. | The Edit/Delete payment workflow and rights model in S4-UIX-02 remain unimplemented; existing sale rights do not clearly express payment management. | Decide payment right codes and role behavior, then add server-enforced Edit/Delete flows only after approval. | Medium | DEV | Open |
| S4-UIX-05-05 | Record Payment | **Source:** The current entry form is inline, displays OR No, Pay Date, and Amount, but has no read-only Trans No field or Balance due hint. `Record Payment` visibility checks permission, not whether the balance is zero. | The form omits specified context and does not show the fully-paid state. The overpayment policy is still unresolved, so hiding the action at zero balance needs a product decision. | Align the form with the agreed payment design (including transaction context and balance hint); decide and document the full-paid/overpayment behavior before applying a balance-based gate. | Medium | DEV / UIX | Open |
| S4-UIX-05-06 | Customer Balances | **Source:** A Customer Balances aggregate table exists on the Customer page for users allowed to view balances, but customer rows are plain text and do not open that customer’s transactions. | The balance-by-customer drill-down specified in S4-UIX-02 is not available from the summary. | Make the customer identifier a link/action to that customer’s transaction balances, with the same permission enforced on the destination. | Medium | DEV | Open |
| S4-UIX-05-07 | Active Employees / All Employees reports | **Source:** S4-UIX-03 specifies Birth Date for both employee reports and a derived Active/Separated badge for All Employees. Current report queries and tables omit Birth Date; All Employees shows a raw Separation Date but no status badge. | The built reports do not match the reviewed report field specification. Birth Date is personal data, so adding it without a deliberate decision would also expand disclosure. | Confirm whether Birth Date remains required. If yes, add it only under the report right; otherwise update the design/handoff. Add the agreed Active/Separated label to All Employees. | Medium | UIX / DEV | Open |
| S4-UIX-05-08 | Custom dialogs across modules | **Source:** Dialogs use `role="dialog"` and `aria-modal`, but custom implementations do not consistently contain keyboard focus or return focus to the opener when closed. This includes user-management and shared CRUD dialogs. | Keyboard users may tab to content behind an announced modal or lose their place after it closes. | Use one dialog pattern that sets initial focus, contains Tab/Shift+Tab, safely handles Escape, and restores focus on close. Verify nested confirmation dialogs. | Medium | DEV | Open |
| S4-UIX-05-09 | Mobile app navigation | **Source:** The closed sidebar is translated off-screen but remains rendered with its links; the shell does not mark it hidden/inert or close it on Escape. | Keyboard users can encounter navigation links that are visually off-screen, and the open menu lacks the expected Escape behavior. | Remove the closed drawer from keyboard/accessibility navigation, close it on Escape, and manage focus when opening/closing it. | Medium | DEV | Open |
| S4-UIX-05-10 | Employee profile / Current job | **Source:** The profile sets `currentJob` to `historyRows[0]`; Admin/Superadmin history includes inactive (soft-deleted) rows ordered by date. | A deleted newest assignment can be presented as the employee’s current job. | Select the newest active job-history row for Current job; show a clear no-active-assignment state when none exists. | Medium | DEV | Open |
| S4-UIX-05-11 | User Management / pending users | **Source:** There is no Pending status filter/count. Pending rows have Approve/Disapprove plus Rights and Edit actions, unlike the reviewed UIX-03 approval-row design. | Approval work is harder to find and pending-row actions differ from the approved status flow. | Add a Pending count/filter and align pending-row actions with the intended approval workflow; confirm whether Rights/Edit should be available before approval. | Medium | DEV / UIX | Open |
| S4-UIX-05-12 | Reports print / PDF | **Source:** Reports provide one combined “Print / Save as PDF” button that calls `window.print()`. The print CSS hides app chrome and controls, but the report content has no generated-by line or explicit page numbering. | The paper output and separate controls do not match the S4 report handoff. | Keep the existing browser-print path unless a PDF library is chosen, but expose clear action text and add generated-by and page-number information to the print layout. | Medium | DEV / UIX | Open |
| S4-UIX-05-13 | Customer list status | **Source:** Customer Admin status is a select within the filter form; Product, Sales, HR, and Price History use status navigation links/buttons. | Status selection behaves and presents differently from the shared Admin list pattern and earlier Customer mockup. | Use the shared Active / Inactive / All tab pattern with counts, preserving the other Customer filters. | Low | DEV / UIX | Open |
| S4-UIX-05-14 | Customer / Product filtered-empty states | **Source:** A zero-row Customer/Product result displays “No customers found.” / “No products found.” without a clear-search or reset-filter action. HR Employees has a Clear search link. | Users must manually remove filters and cannot quickly recover from a narrow search. | Add a small Clear filters/search action when a filter is active; retain a distinct genuinely-empty message if that state is needed. | Low | DEV | Open |
| S4-UIX-05-15 | HR loading state | **Source:** The shared HR Suspense fallback always says “Loading departments...”, including Jobs and Employees. | The loading label can misidentify the selected HR screen. | Use “Loading Human Resources...” or derive the label from the selected tab. | Low | DEV | Open |
| S4-UIX-05-16 | Customer / Product / Department / Job forms | **Source:** These forms display field errors but do not move focus to the first invalid field after submission; Employee and Job History forms already implement this behavior. | Keyboard users remain on the submit control and must locate the error manually. | Reuse the first-invalid-field focus behavior from Employee and Job History forms. | Low | DEV | Open |
| S4-UIX-05-17 | Shared visual tokens | **Source:** The UIX-01 font stack starts with Inter, then Segoe UI and Arial; `globals.css` sets Arial/Helvetica only. Several list Apply filters / Add controls use Secondary Green as the filled action color, while UIX-01 reserves Forest for primary buttons. | Typography and primary-action hierarchy can vary from the approved system and between screens. | Align the global font stack and use shared primary/secondary button styles based on UIX-01. | Low | UIX / DEV | Open |
| S4-UIX-05-18 | Customer / Product / HR status; Audit action | **Source:** Customer, Product, Department, Job, Employee, and Audit action cells render plain text while Sales and User Management use text badges. | Status/action scanning is less consistent across modules; status meaning is conveyed with less visual grouping. | Reuse a readable text badge for status and action cells, without relying on color alone. | Low | UIX / DEV | Open |

## 3. S4-UIX-04 known-gap check

| Known gap from S4-UIX-04 | Current source check | Status |
| --- | --- | --- |
| Edit Sale modal / header editing | No Edit Sale action or edit form is present in the Sales route. See finding S4-UIX-05-02. | Open |
| Edit Line is inline | `SaleDetailsManager` edits quantity inline. The S4-UIX-01 handoff explicitly allows DEV to keep inline if it already works, so this is not treated as a required layout fix. | Accepted |
| Whole-number quantity | UI and validators still permit decimal quantity. See finding S4-UIX-05-03. | Open |
| Payment entry is inline; Edit/Delete and payment-specific rights absent | Inline Record Payment exists; no Trans No field or Balance due hint; no Edit/Delete or payment-specific rights. See findings S4-UIX-05-04 and S4-UIX-05-05. | Open |
| Separate per-customer balance UI absent from Sales routes | That wording is too broad: an aggregate Customer Balances table is present on the Customer page. It does not open the customer’s transactions. See finding S4-UIX-05-06. | Fixed (aggregate exists); drill-down Open |
| Combined Print / Save as PDF; generated-by and page number absent | Current print button is combined; print output omits generated-by and explicit page numbering. See finding S4-UIX-05-12. | Open |
| Audit details expand inline; page size 25 | Details currently expand inline with old/new values; current page size is 25. Inline expansion satisfies the comparison intent and 25-row pagination is implemented. | Accepted |

## 4. What works well

- Admin/Superadmin versus User list selection is implemented for Customer, Product, HR, and Sales: Admin/Superadmin can see deleted records, Status/Stamp, status filters, and Restore; User queries use active records and omit those fields.
- Most row actions are omitted when the User lacks their corresponding right. The User dashboard explains when no modules are assigned; Reports home explains when no reports are granted.
- Report access is checked in each report route; unauthorized users do not receive report rows. Audit Log is restricted to Superadmin and unauthorized roles are redirected before audit rows load.
- Top-report date validation, date ordering, and Top N integer/range validation exist. Report filter values are retained in the form.
- Login, registration, password setup/reset, user forms, and report filters generally have visible labels, required semantics, and associated error/status content in source.
- Data tables generally use scoped column headers and horizontal overflow wrappers. The report print stylesheet removes the app sidebar/header and screen-only controls.

## 5. Not built yet or not checked

### Confirmed not built / incomplete

- Edit Sale header workflow.
- Payment Edit/Delete workflows and a payment-specific rights model.
- Customer balance row-to-transaction drill-down.
- Full S4 payment-entry presentation (modal, read-only Trans No, Balance due hint, and agreed fully-paid behavior).
- Whole-number-only quantity validation and display.
- Employee report Birth Date / All Employees status-badge fields from S4-UIX-03; product/design must confirm whether Birth Date remains required before it is added.
- Generated-by and page-number print metadata, and separate Print / Save as PDF controls.

### Not checked in this source-only review

- Browser rendering or actual viewport behavior at mobile, tablet, or desktop sizes.
- Authenticated Admin, Superadmin, User, and no-right sessions; row visibility and route behavior were checked in code only.
- Actual keyboard interaction, focus containment/return, Escape behavior, screen-reader announcements, or rendered color contrast.
- Live form submissions, empty/error/loading states, delete/restore outcomes, or API/network failures.
- Actual browser print/PDF page breaks, page numbering, and output on long reports.
- Database quantity-column constraints and the approved overpayment policy.
- Whether data volumes make the unpaginated business lists slow in production.

## 6. S4-TST-05 regression checklist

- [ ] Sign in as Admin, Superadmin, User with selected rights, and User with no modules/rights. Confirm correct dashboard, menus, and clear no-access states.
- [ ] Verify Admin/Superadmin status filters, deleted rows, Status/Stamp, and Restore; verify User views omit all four.
- [ ] Test direct Sales Details access without `sales.saleDetail.view`; confirm no protected transaction header or detail data is exposed.
- [ ] Confirm Add/Edit/Delete/Details controls are hidden for Users without each right; verify API/route behavior as well as button visibility.
- [ ] Test Sales header and line forms: read-only generated IDs, customer/employee/product selectors, missing fields, duplicate product, integer quantity minimum 1, and whole-number display.
- [ ] Test payment empty, partial, fully paid, and overpaid states; confirm agreed payment rights, Trans No, Balance due hint, and Add/Edit/Delete behavior.
- [ ] Click a customer balance row and verify it opens only that customer’s transactions with appropriate rights.
- [ ] Test all seven report rights both from Reports home and by direct URL. Check date range errors, Top N bounds, no-data state, and employee field visibility.
- [ ] Print a long report and Save as PDF; verify app chrome and controls are absent and generated-by/page-number requirements work.
- [ ] As Superadmin, filter and page Audit Log; compare old/new values. As Admin/User, verify no audit menu or data is available.
- [ ] Exercise empty, loading, validation, error, delete-confirmation, restore, and no-right states in each relevant module.
- [ ] At narrow widths, verify sidebar open/close and keyboard access; scroll wide tables without page-level horizontal overflow.
- [ ] Keyboard-test every dialog: initial focus, Tab/Shift+Tab containment, Escape policy, Cancel safety, focus return, and first-invalid-field focus.
- [ ] Check labels, visible focus, table headers, badge text independent of color, consistent terminology, dates, and monetary/quantity formatting.

## 7. Source references

- Design system: [UIX-01-design-system.html](../html/UIX-01-design-system.html)
- Prior reviews: [S2-UIX-05-usability-review.md](S2-UIX-05-usability-review.md), [S3-UIX-05-usability-review.md](S3-UIX-05-usability-review.md), [UIX-05-usability-review.md](UIX-05-usability-review.md)
- S4 design handoffs: [S2-UIX-03-handoff-notes.md](../handoff/S2-UIX-03-handoff-notes.md), [S3-UIX-04-handoff-notes.md](../handoff/S3-UIX-04-handoff-notes.md), [S4-UIX-04-handoff-notes.md](../handoff/S4-UIX-04-handoff-notes.md), [S4-UIX-03-handoff-notes.md](../handoff/S4-UIX-03-handoff-notes.md)
- Shared shell and styling: [AppShellFrame.tsx](../../src/features/app-shell/AppShellFrame.tsx), [AppShell.tsx](../../src/features/app-shell/AppShell.tsx), [globals.css](../../src/app/globals.css)
- Sales / payments: [sales/page.tsx](../../src/app/sales/page.tsx), [Sale Details page](<../../src/app/sales/[transno]/page.tsx>), [SaleDetailsManager.tsx](../../src/features/sales/SaleDetailsManager.tsx), [PaymentsManager.tsx](../../src/features/sales/PaymentsManager.tsx)
- Customer / Product: [customer/page.tsx](../../src/app/customer/page.tsx), [product/page.tsx](../../src/app/product/page.tsx), [ProductPriceHistoryDialog.tsx](../../src/features/products/ProductPriceHistoryDialog.tsx)
- HR: [hr/page.tsx](../../src/app/hr/page.tsx), [Employee profile page](<../../src/app/hr/employees/[empno]/page.tsx>), [DepartmentFormDialog.tsx](../../src/features/departments/DepartmentFormDialog.tsx), [JobFormDialog.tsx](../../src/features/jobs/JobFormDialog.tsx)
- Users / dashboards / auth: [UserManagementClient.tsx](../../src/features/user-management/UserManagementClient.tsx), [WorkspaceDashboard.tsx](../../src/features/app-shell/WorkspaceDashboard.tsx), [LoginForm.tsx](../../src/app/login/LoginForm.tsx), [register/page.tsx](../../src/app/register/page.tsx), [Forgot Password page](../../src/app/forgot-password/page.tsx)
- Reports / Audit: [Reports home](../../src/app/reports/page.tsx), [TopReportFilters.tsx](../../src/features/reports/TopReportFilters.tsx), [ReportFrame.tsx](../../src/features/reports/ReportFrame.tsx), [PrintButton.tsx](../../src/features/reports/PrintButton.tsx), [Audit Log page](../../src/app/audit-log/page.tsx), [AuditLogDetails.tsx](../../src/features/audit-log/AuditLogDetails.tsx)
