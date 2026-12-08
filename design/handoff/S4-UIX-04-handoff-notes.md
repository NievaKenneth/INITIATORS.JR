# S4-UIX-04 Sales, Payments, Balance, Reports & Audit Hi-Fi Handoff

Source-grounded handoff for the static mockups in [S4-UIX-04-sales-hifi-mockups.html](../html/S4-UIX-04-sales-hifi-mockups.html). The mockups follow the S4-UIX-01/02/03 wireframes and do not implement application behavior.

## 1. Screen map

| Screen | Role / state | Main contents |
| --- | --- | --- |
| Sales list — Admin | Admin / Superadmin | Search and date range, Active / Inactive / All counts, Status, Stamp, permitted actions, Restore |
| Sales list — User | User | Active-only rows; no status tabs, Status, Stamp, or Restore; each action is conditional on its right |
| New Sale / Edit Sale | Authorized Admin / Superadmin / User | Modal header form; Transaction No read-only; Sales Date, Customer, Salesperson, Save / Cancel |
| Sale Details | Admin / Superadmin / User with detail-view access | Header summary, line items, grand Total, link to payments |
| Add Line / Edit Line | Authorized Admin / Superadmin / User | Product selector for Add; compact Edit dialog locks Product; pricing read-only; whole-number quantity |
| Payments panel | Admin / Superadmin / authorized User | Sale summary Total / Paid / Balance, active payments, rights-dependent actions |
| Record Payment | Authorized payment Add | Modal with assigned OR No, date, amount, balance hint, read-only Trans No |
| Balance by transaction / customer | Admin / Superadmin / authorized User | Computed totals and payment status; customer drill-down |
| Reports home — Admin / Superadmin | Admin / Superadmin | All seven report cards |
| Reports home — User | User | Only granted report cards; no-rights empty state |
| Top Customers | Admin / Superadmin / User with report right | From / To / Top N filters and ranked results; shared shell for Top Products and Top Sales |
| Employee Job History | Admin / Superadmin / User with report right | Employee picker, effective date, job, department, salary |
| Report paper layout | Authorized report viewer | Title, selected filters, generated date/time and user, page numbering; no navigation or controls |
| Audit Log | Superadmin only | Table/action/user/date/key filters, action badges, 25-row pagination |
| Audit details | Superadmin only | Old and new values side by side; changed fields highlighted |
| State board | Relevant user or authorized role | Empty, loading, error, validation, delete confirmation, fully paid, and rights states |

The HTML has an index for each screen group. Screen titles, role labels, and numbered callouts are included in each mockup group.

## 2. Design tokens and components

The visual foundations are copied from `design/html/UIX-01-design-system.html`; spacing, type, and surface treatments follow the prior hi-fi boards.

| Token | Value |
| --- | --- |
| Forest | `#173F35` |
| Sidebar | `#142D27` |
| Secondary Green | `#2F6B55` |
| Sage | `#DCE8DF` |
| Ivory | `#F7F5EE` |
| Gold | `#C5A45B` |
| Ink | `#202B26` |
| Border | `#E3E8E1` |
| White | `#FFFFFF` |
| Font family | `Inter, "Segoe UI", Arial, sans-serif` |
| H1 / H2 / H3 | `700 32px/1.2` / `600 24px/1.3` / `600 18px/1.4` |
| Body / caption | `400 14px/1.55` / `400 12px/1.45` |
| Spacing scale | `4px, 8px, 12px, 16px, 20px, 24px, 32px, 40px, 48px` |
| Radius | `6px, 10px, 16px, 999px` |
| Card shadow | `0 2px 10px rgb(20 45 39 / 5%)` |
| Focus | `2px` green outline, `2px` offset, green translucent focus ring |

Components are custom app-shell, page header, search/filter row, status tabs, cards, semantic tables, status badges, labeled controls, modal/dialog, empty/error states, and report paper layout. This is a static HTML reference; component names describe patterns, not an imported UI library.

## 3. Screen and behavior specifications

### 3.1 Sales list and Sale Details

- **Fields:** `SALES(transno, salesdate, custno, empno, is_deleted, stamp)`; display names from `CUSTOMER(custno, custname)` and `EMPLOYEE(empno, firstname, lastname)`. Sale total is derived from `SALESDETAIL(transno, prodcode, quantity)` and `PRICEHIST(prodcode, effdate, unitprice)`, using the price effective on `salesdate`.
- **Admin / Superadmin list:** Search by transaction/customer/salesperson and date range. Show Active / Inactive / All counts, Status and Stamp. Inactive rows offer Restore rather than Delete. Actions are Details, Edit, Delete for active rows as allowed by rights.
- **User list:** Active records only; omit status tabs, Status, Stamp, inactive rows, and Restore. Hide each unauthorized action, including New Sale and Details, rather than disabling it.
- **Header modal:** New Sale and Edit Sale use one modal pattern. `transno` is read-only (assigned on save for Add); `salesdate`, `custno`, and `empno` are form values. Customer and salesperson selectors show eligible records. New uses `sales.sale.add`; Edit uses `sales.sale.edit`.
- **Sale Details:** Route remains `/sales/[transno]`. Header summary uses `transno`, `salesdate`, `custno`, `empno`; detail rows use `prodcode`, `quantity`, effective `unitprice`, and computed line total. The grand Total is a computed sum, never a stored SALES value. Detail view uses `sales.saleDetail.view`; line actions use `.add`, `.edit`, and `.delete`.
- **Rights matrix:** Admin and Superadmin follow existing administrative behavior. User controls: New Sale `sales.sale.add`; Edit Sale `sales.sale.edit`; Delete Sale `sales.sale.delete`; Details `sales.saleDetail.view`; Add/Edit/Delete Line `sales.saleDetail.add`, `.edit`, `.delete`. A hidden Details action should also prevent direct access to sale detail data.
- **Messages:** Empty list: `No sales found.` Empty lines: `No sale details yet.` Example form copy: `Enter a valid sales date.` / `Please correct the highlighted fields.` Duplicate product: `This product is already on this sale.` Delete confirmation copy should explain that the sale line will be removed; confirm and cancel labels are `Delete line` and `Cancel`.

### 3.2 Add / Edit Line dialogs

- **Fields:** Product from active priced products; quantity; unit price as of sale date; calculated line total. Edit locks Product and pricing; only Quantity is editable.
- **Quantity design rule:** Whole numbers only, minimum 1. Display `10`, not `10.00`. Validation text: `Quantity must be a whole number of at least 1.`
- **Rights:** Add `sales.saleDetail.add`; Edit `sales.saleDetail.edit`; Delete `sales.saleDetail.delete`. Hide each unauthorized action. The existing app may keep inline editing if it already works; the mockup shows the requested dialog.
- **Important implementation check:** Current app input/API accepts decimal quantities, while this wireframe specifies whole numbers. Confirm database compatibility before changing the built behavior.

### 3.3 Payments and Balance

- **Fields:** `PAYMENT(orno, paydate, amount, transno, is_deleted, stamp)`; sale header from `SALES`; customer name from `CUSTOMER`; Total from `SALESDETAIL` plus `PRICEHIST`. Paid is the sum of active PAYMENT rows; Balance is Total minus Paid. Deleted payments are excluded.
- **Payments panel:** Show transaction/date/customer, Total, Paid, Balance, payment status, and active payment rows (`orno`, `paydate`, `amount`). Admin/Superadmin administrative variants can show payment status/stamp and Restore where supported. User sees active rows only.
- **Record Payment:** `orno` is auto-assigned and read-only; `paydate` and `amount` are entered; `transno` is read-only. “Balance due” is a hint from the current balance, not a stored field. Hide the action when the user has no Add permission or when the sale is fully paid.
- **Balance by transaction:** Show `transno`, `salesdate`, customer, Total, Paid, Balance, and badge Unpaid / Partially paid / Paid. Click-through opens the sale/payment details. Balance by customer aggregates sale totals and active payments; clicking a customer opens their transactions.
- **Rights:** Existing app does not have payment-specific rights. Current User payment recording is gated by `sales.saleDetail.view` and `sales.sale.edit`. Payment Edit/Delete wireframe actions need matching rights and server checks before implementation. Admin/Superadmin variants follow the payment wireframe.
- **Messages:** No payments: `No payments recorded yet.` Fully paid: `Record Payment` is hidden and status reads `Paid`. Validation examples: `Enter a payment date.`, `Enter an amount greater than 0.`, `Amount cannot exceed the balance due.` Confirmation: `Delete payment OR000008?` with `Cancel` / `Delete payment`.
- **Policy note:** S4-UIX-02 leaves overpayment policy open. The example validation copy communicates the proposed blocked-overpayment design; do not treat it as an approved app rule until DEV/product confirms.

### 3.4 Reports

- **Reports home:** Admin/Superadmin see all seven: Top Customers, Top Products, Top Sales, Product Master List, Active Employees, All Employees, Employee Job History. Users see only reports granted by report-specific right. If none are granted, show `You do not have access to any reports.` Use `reports.topCustomers`, `reports.topProducts`, `reports.topSales`, `reports.productMasterList`, `reports.activeEmployees`, `reports.allEmployees`, and `reports.employeeJobHistory`.
- **Enforcement:** Filter cards on the server and enforce report access in each report route/data access; menu hiding alone is insufficient. Report queries are read-only. A missing right state should say `You do not have the right to open this report.` and not expose report data.
- **Top Customers fields:** `CUSTOMER(custno, custname)`, SALES date, and computed line values from `SALESDETAIL` / `PRICEHIST`; columns Rank, Cust No, Customer Name, Total Sales.
- **Top Products fields:** `PRODUCT(prodcode, description)`, `SALES(salesdate)`, `SALESDETAIL(quantity)`, `PRICEHIST(unitprice, effdate)`; columns Rank, Prod Code, Description, Qty Sold, Sales Amount.
- **Top Sales fields:** `SALES(transno, salesdate, custno, empno)`, `CUSTOMER(custname)`, `EMPLOYEE(firstname, lastname)`, and detail/price total; columns Rank, Trans No, Date, Customer, Employee, Total.
- **Product Master List:** Active products and current price; columns Prod Code, Description, Unit, Current Price.
- **Employee reports:** Active Employees means no separation date; All Employees includes separated employees with badge and Sep Date. Employee Job History uses an employee selector and fields effective date, job, department, and salary. Salary visibility also depends on the existing `humanResources.jobHistory.view` check in the current report implementation.
- **Filters/messages:** Top reports use inclusive From/To and integer Top N. Error states include `From date cannot be later than To date.`, `Top N must be between 1 and 100.`, `No data found for the selected filters.`, and `Loading report…`.
- **Privacy:** Employee birth date and salary are personal data protected by the Philippine Data Privacy Act of 2012. Per-report rights matter because they limit personal-data access to users explicitly authorized for the specific report. Preserve the existing source access rules; do not invent additional policy in UI.

### 3.5 Print / Save as PDF

- **Paper contents:** Organization/report title, active filter summary, generated date/time, generated-by identity, page numbering, and report table.
- **Buttons:** Show distinct `Print` and `Save as PDF` in the mockup, excluded from print output. Print stylesheet removes sidebar, app header, filters/actions, and unrelated content; uses white paper, black readable text, repeated table headings, and page-break-safe rows.
- **Known implementation delta:** Current app presents one `Print / Save as PDF` button calling `window.print()`. The distinct controls and generated-by/page-number paper content are mockup expectations, not claims about current implementation.

### 3.6 Audit Log

- **Access:** Superadmin only. Admin and User do not see the Audit Log menu; direct route access is denied by the current route guard.
- **Fields:** `audit_log(audit_id, table_name, action, record_key, old_values, new_values, action_by, action_at)`. Append-only action values: ADD / EDIT / DELETE / RESTORE. Show When (Asia/Manila), User, Table, Action badge, Record key, and detail affordance.
- **Filters / pagination:** Table, Action, User (`action_by`), date range, Record key. Current page size is 25. Empty and no-result states should be distinct from loading or query failure.
- **Details:** Old/New values are shown side by side. Changed fields are highlighted and explicitly marked “Changed”; values should wrap or scroll without losing the associated field name.
- **Messages:** Empty: `No audit events recorded yet.` No results: `No audit events match the selected filters.` Loading: `Loading audit log…` Access denied: `You do not have permission to view the audit log.`

### 3.7 Rights matrix summary

| Role / right | Sales | Payments / Balance | Reports | Audit |
| --- | --- | --- | --- | --- |
| Admin / Superadmin | Administrative list; status, stamp, restore, and management actions | Administrative panel variants; payment controls per implemented access | All seven reports | Superadmin only |
| User with `sales.sale.add` | New Sale shown | No implied payment Add right | — | No menu; route denied |
| User with `sales.sale.edit` | Edit Sale shown | Current app pairs this with detail-view right to record payment | — | No menu; route denied |
| User with `sales.saleDetail.view` | Details shown | Current app requires this to view payments | — | No menu; route denied |
| User with `sales.saleDetail.add/edit/delete` | Matching line action shown | — | — | No menu; route denied |
| User with `reports.<report>` | — | — | Only matching report shown and authorized server-side | No menu; route denied |

Payment-specific Add/Edit/Delete rights remain unassigned in the existing Rights dialog; coordinate the codes and enforcement before implementing those actions.

## 4. Messages and labels

| Context | Exact text / labels |
| --- | --- |
| Sales list empty | `No sales found.` |
| Line list empty | `No sale details yet.` |
| Payment list empty | `No payments recorded yet.` |
| Quantity invalid | `Quantity must be a whole number of at least 1.` |
| Duplicate product | `This product is already on this sale.` |
| Payment missing date | `Enter a payment date.` |
| Payment amount invalid | `Enter an amount greater than 0.` |
| Over balance proposal | `Amount cannot exceed the balance due.` |
| No reports granted | `You do not have access to any reports.` |
| Report right denied | `You do not have the right to open this report.` |
| Report no data | `No data found for the selected filters.` |
| Invalid date range | `From date cannot be later than To date.` |
| Top N invalid | `Top N must be between 1 and 100.` |
| Report loading | `Loading report…` |
| Audit no rows | `No audit events recorded yet.` |
| Audit filter empty | `No audit events match the selected filters.` |
| Audit access denied | `You do not have permission to view the audit log.` |
| Dialog actions | `Save`, `Save Changes`, `Cancel`, `Close`, `Delete line`, `Delete payment` |

Text marked as a proposed error or policy message should be validated against backend/API copy before implementation. Do not silently substitute success-style fallback messages.

## 5. Accessibility and interaction notes

- Use semantic headings in order, labeled search/filter controls, native inputs/selects, and table captions plus `<th scope="col">` on all data tables.
- Tables retain a horizontally scrollable wrapper at narrow widths; maintain readable headers and keyboard access to links/buttons within the wrapper.
- Dialogs need `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`; associate validation text with fields via `aria-describedby`, set `aria-invalid`, focus the first invalid field, and return focus to the opener when closed.
- Keep keyboard order aligned with visual order: dialog title/close, fields, then Cancel and primary action. Escape closes only when safe; destructive confirmation must default to Cancel or otherwise clearly separate the destructive action.
- Never rely on badge color alone: retain text such as Active, Paid, EDIT, or Changed. Focus indicators must remain visible against white, sage, and ivory surfaces.
- Report access errors, loading, and successful actions should use appropriate alert/status semantics. For audit comparisons, textual “Changed” indicators complement highlighting.
- The HTML uses responsive grid collapse and horizontal table scrolling. Browser/assistive-technology testing and rendered contrast measurements were not run for this static deliverable.

## 6. Print styles

- Print only the selected report paper region; hide sidebar, application header, screen navigation, report filters, action buttons, state boards, and unrelated mockups.
- Use white background and dark text, printable table borders, repeated table header groups, and `break-inside: avoid` for rows and metadata blocks.
- Include report title, filters used, generated timestamp, generated-by name, and page number on printed pages. Validate actual page numbering and repeated headers in the chosen print/PDF implementation.

## 7. Known design-to-app gaps for S4-UIX-05 review

Only the following differences were confirmed in the inspected source:

1. **Sales Edit:** Sales list currently renders New Sale and status actions; no Edit Sale control or edit-header form is present.
2. **Sale line editing:** `SaleDetailsManager` edits quantity inline, not in a small dialog. Its current input and validation accept decimals (`step=0.01`, minimum `0.01`); the wireframe requires a dialog and whole numbers with minimum 1.
3. **Payment management:** `PaymentsManager` records payments in an inline form. Edit Payment and Delete Payment actions/dialogs are not implemented. Payment-specific rights do not exist; recording currently uses `sales.saleDetail.view` plus `sales.sale.edit`.
4. **Payment and balance surfaces:** The built app shows payment totals/rows on Sale Details and balance values in the Sales list; a separate per-customer balance UI is not present in the inspected Sales routes.
5. **Print controls:** The current report UI has one `Print / Save as PDF` control that calls `window.print()`, rather than distinct buttons. Current print CSS hides app chrome and print controls, but the inspected report frame does not show a generated-by line or explicit page numbering.
6. **Audit details:** Current audit details expand inline under the row rather than opening a separate panel/dialog. The current page size is 25.

No claims are made here about gaps that were not visible in the inspected routes/components. Do not alter the wireframes as part of this review without a separately approved design change.
