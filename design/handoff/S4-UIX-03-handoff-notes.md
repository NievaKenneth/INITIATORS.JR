# S4-UIX-03 — Reports and Audit Viewer Wireframes

## 1. Scope and privacy

This handoff documents the static designs in [S4-UIX-03-reports-audit-wireframes.html](../html/S4-UIX-03-reports-audit-wireframes.html). It follows the low-fidelity monochrome style of S4-UIX-01 and S4-UIX-02. Reports are read-only.

Employee reports can expose personal data, including birth date and salary where present. Treat this information as personal data under the Philippine Data Privacy Act of 2012. Per-report rights matter because they limit each User to only the employee or business information they need to access; do not grant broad report access by default.

Report permissions must be enforced on the server as well as by hiding ungranted cards in Reports home. Direct URL access must not return report data when the User lacks its report right.

## 2. Reports home

- Seven report cards: Top Customers, Product Master List, Top Products, Active Employees, All Employees, Employee Job History, and Top Sales.
- Admin and Superadmin see all seven.
- User sees each card only when the associated right is granted.
- No cards: `You do not have access to any reports.`
- Rights lookup failure: `Unable to verify report access. Please try again.`
- Fields: report definitions, route/slug, title, description, and right code; report rows are not loaded on the home page.

## 3. Report screen specifications

### 3.1 Top Customers

- Roles: Admin/Superadmin, or User with `reports.topCustomers`.
- Filters: From date, To date (inclusive), Top N (integer 1–100).
- Columns: Rank, Cust No, Customer Name, Total Sales.
- Source: `fn_report_top_customers`; `CUSTOMER.custno/custname`; sale totals from `SALES`, `SALESDETAIL`, and effective `PRICEHIST`.
- Function fields: `custno`, `custname`, `transaction_count`, `total_sales`.

### 3.2 Top Products

- Roles: Admin/Superadmin, or User with `reports.topProducts`.
- Filters: From date, To date (inclusive), Top N (integer 1–100).
- Columns: Rank, Prod Code, Description, Qty Sold, Sales Amount.
- Source: `fn_report_top_products`; active `PRODUCT`; `SALES.salesdate`; `SALESDETAIL.quantity`; `PRICEHIST.unitprice/effdate`.
- Function fields: `prodcode`, `description`, `transaction_count`, `total_quantity`, `total_sales`.

### 3.3 Top Sales

- Roles: Admin/Superadmin, or User with `reports.topSales`.
- Filters: From date, To date (inclusive), Top N (integer 1–100).
- Columns: Rank, Trans No, Date, Customer, Employee, Total.
- Source: `fn_report_top_sales`; `SALES.transno/salesdate/custno/empno`; `CUSTOMER.custname`; `EMPLOYEE.firstname/lastname`; Total is derived from `SALESDETAIL` and `PRICEHIST`.
- Function fields: `transno`, `salesdate`, `custno`, `custname`, `empno`, `employee_name`, `sales_total`.

### 3.4 Product Master List

- Roles: Admin/Superadmin, or User with `reports.productMasterList`.
- No filters.
- Columns: Prod Code, Description, Unit, Current Price.
- Active products only. Current Price is the latest active `PRICEHIST` entry effective on or before today; display an em dash if no current price exists.
- Source: `v_report_product_master_list`; `PRODUCT_ACTIVE.prodcode/description/unit`; `PRICEHIST_ACTIVE.unitprice/effdate`.

### 3.5 Active Employees

- Roles: Admin/Superadmin, or User with `reports.activeEmployees`.
- No filters. Includes employee records with no separation date and not soft-deleted.
- Wireframe columns: Employee No., Name, Birth Date, Gender, Hire Date.
- Source: `v_report_active_employees`; `EMPLOYEE_ACTIVE.empno/firstname/lastname/birthdate/gender/hiredate/sepdate`.

### 3.6 All Employees

- Roles: Admin/Superadmin, or User with `reports.allEmployees`.
- No filters. Includes separated employee records, excludes soft-deleted employee records.
- Columns: Employee No., Name, Birth Date, Gender, Hire Date, derived Active/Separated badge, Sep Date.
- Source: `v_report_all_employees`; `EMPLOYEE_ACTIVE.empno/firstname/lastname/birthdate/gender/hiredate/sepdate`.

### 3.7 Employee Job History

- Roles: Admin/Superadmin, or User with `reports.employeeJobHistory`.
- Employee drop-down selects active, non-separated employees.
- Columns: Eff Date, Job, Department, Salary.
- Salary is shown only when `humanResources.jobHistory.view` permits it; otherwise omit the Salary column.
- Source: `v_report_employee_job_history` or corresponding active views; `EMPLOYEE_ACTIVE.empno/firstname/lastname/sepdate`; `JOBHISTORY_ACTIVE.empno/jobcode/deptcode/effdate/salary`; `JOB.jobdesc`; `DEPARTMENT.deptname`.
- Order by effective date descending, then job code. Empty selected employee result: `No active job history found.` No selection hint: `Select an employee to view job history.`

## 4. Print / Save as PDF

- Each report exposes Print and Save as PDF controls in the screen toolbar. Existing implementation currently has a combined “Print / Save as PDF” button that calls `window.print()`.
- Paper output contains report title, filters used (for parameterized reports), generated date, generated-by user, report body, and page numbers.
- Hide sidebar, navigation, filter controls, and toolbar buttons from paper output.
- All report content remains read-only. Save as PDF must not bypass report authorization.

## 5. Report states and message text

| State | Message |
| --- | --- |
| No reports granted | `You do not have access to any reports.` |
| Report right absent on direct route | `You do not have access to this report.` |
| Cannot verify report right | `Unable to verify report access. Please try again.` |
| Loading | `Loading report...` |
| Top report has no rows for period | `No sales for this period.` |
| No active products | `No active products found.` |
| No active employees | `No active employees found.` |
| No employees | `No employees found.` |
| No active job history | `No active job history found.` |
| From later than To | `From date must be on or before To date.` |
| Invalid date | `From date must be a valid date.` / `To date must be a valid date.` |
| Top N out of range | `Top N must be a whole number from 1 to 100.` |
| Repeated filter parameter | `<Filter> must be provided only once.` |

Error lists should remain visible while preserving submitted filter values. Do not treat an invalid filter as a successful empty report.

## 6. Rights matrix

| Report | User right | Admin | Superadmin |
| --- | --- | --- | --- |
| Top Customers | `reports.topCustomers` | All reports | All reports |
| Product Master List | `reports.productMasterList` | All reports | All reports |
| Top Products | `reports.topProducts` | All reports | All reports |
| Active Employees | `reports.activeEmployees` | All reports | All reports |
| All Employees | `reports.allEmployees` | All reports | All reports |
| Employee Job History | `reports.employeeJobHistory` | All reports | All reports |
| Top Sales | `reports.topSales` | All reports | All reports |
| Audit Log viewer | Superadmin only | No menu; route denied | Allowed |

The report codes are the current canonical codes in the report catalog and rights migration. Legacy aliases include `reports.productMaster` and `reports.empJobHistory`; use the canonical codes above for new configuration. Audit Log access is role-based and is not one of the seven report rights.

## 7. Audit log viewer — Superadmin only

- Only Superadmin sees the Audit Log sidebar item.
- Admin and User do not see the menu item and are denied direct URL access. Current route behavior redirects Admin to `/dashboard` and User to `/user-dashboard`; no audit rows are loaded for them.
- Filters: Table, Action, User (`action_by`), From/To date range, partial Record key search.
- Table columns: When, User, Table, Action badge, Record key, Changes.
- Action values: ADD, EDIT, DELETE, RESTORE.
- Newest first by `action_at`, then `audit_id`; current page size is 25 with previous/next pagination.
- Expandable Details shows old and new values side-by-side. Each changed field is highlighted and labeled Changed.
- Empty states:
  - Unfiltered/filtered empty result: `No audit entries match these filters`
  - Invalid filters: `Correct the filters to view audit entries.`
  - No captured values: `No field values recorded.`
- Loading: `Loading audit log...`
- Date filtering interprets inclusive dates in Asia/Manila. Display timestamps in Asia/Manila.
- The log is append-only; no create, edit, or delete controls are present.
- Fields: `AUDIT_LOG.audit_id`, `table_name`, `action`, `record_key`, `old_values`, `new_values`, `action_by`, `action_at`; `fn_audit_log_page` provides filtered/paged rows.

### Audit access-denied state

The wireframe illustrates an explanatory Access denied page, while the current app redirects unauthorized roles as specified above. Do not expose or fetch audit rows for Admin or User.

## 8. Accessibility notes

- Use semantic headings, landmarks, labeled filters, tables, and `<th scope="col">`.
- Report cards are keyboard-accessible links; their names include each report title.
- Set field errors with `aria-invalid="true"` and associate text using `aria-describedby`; announce validation with `role="alert"`.
- Loading and empty-result status use `role="status"` where appropriate.
- Maintain keyboard-operable tabs, links, filters, pagination, and expandable audit details.
- Give Print and Save as PDF explicit accessible names; focus state must remain visible.
- In audit old/new comparison, preserve textual field labels and Changed indicators; highlighting must not be the only indication of a changed value.
- Allow wide report tables and JSON details to scroll/reflow at narrow viewports.
- Paper pagination and headers/footers must remain legible and avoid splitting table rows where practical.

## 9. Open questions for DEV

1. **Save as PDF:** Should this open the browser print dialog (current implementation uses `window.print()`) or generate a PDF with a library?
2. **Top report defaults:** What default values should be used for Top N and the From/To date range?
3. **Audit JSON size:** How should large `old_values` / `new_values` JSON values be displayed (bounded scroll, expand/collapse, truncation, or download)?
4. **Audit page size:** Should the current 25 rows per page remain the final audit-log page size?

## 10. Source references

- Prior Sales wireframes: `design/html/S4-UIX-01-sales-wireframes.html`, `design/handoff/S4-UIX-01-handoff-notes.md`; `design/html/S4-UIX-02-payment-balance-wireframes.html`, `design/handoff/S4-UIX-02-handoff-notes.md`
- Reports routes: `src/app/reports/page.tsx`, `src/app/reports/top-customers/page.tsx`, `top-products/page.tsx`, `top-sales/page.tsx`, `product-master-list/page.tsx`, `active-employees/page.tsx`, `all-employees/page.tsx`, `employee-job-history/page.tsx`
- Report components and access: `src/features/reports/ReportFrame.tsx`, `PrintButton.tsx`, `TopReportFilters.tsx`, `src/lib/reports.ts`, `src/lib/reports/top-report-input.ts`
- Rights catalog: `supabase/migrations/20261125120000_rights_dialog_and_audit.sql`
- Report SQL: `database/queries/S4-DBA-03-report-queries.sql`
- Audit UI/schema/filtering: `src/app/audit-log/page.tsx`, `src/features/audit-log/AuditLogDetails.tsx`, `src/lib/audit-log-input.ts`, `database/queries/S4-DBA-04-audit-log-filters.sql`, `supabase/migrations/20261207213000_audit_log_page_rpc.sql`
