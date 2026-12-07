# S3-UIX-04 HR Hi-Fi Handoff Notes

Source-grounded handoff for the Human Resources screens. The Part A HTML is a static mockup; application behavior below is based on the checked-in HR routes, UI components, validators, rights catalog, and seed data.

## 1. Screen map

| Screen | Role / state | Main contents |
| --- | --- | --- |
| Departments | Admin / Superadmin | Search, Active / Inactive / All counts, department table, status, stamp, permitted actions |
| Departments | User | Search, active departments, optional actions granted to that User |
| Jobs | Admin / Superadmin | Search, Active / Inactive / All counts, job table, status, stamp, permitted actions |
| Jobs | User | Search, active jobs, optional actions granted to that User |
| Employees | Admin / Superadmin | Search, employment and gender filters, Active / Inactive / All counts, employee table, status, stamp, permitted actions |
| Employees | User | Search, employment and gender filters, active employee table, optional permitted actions |
| Employee form / separation | Authorized user | Add or edit employee; set or clear separation date |
| Job history | Admin / Superadmin / authorized User | Active / Inactive / All history, records, permitted actions, add/edit and confirm dialogs |
| Employee profile | Admin / Superadmin / User | Employee details and, when permitted, current job and job timeline |
| Job timeline | Admin / Superadmin / authorized User | Profile section showing job-history rows newest first |

The HR list is `/hr`, with `tab=departments`, `tab=jobs`, or `tab=employees`. Employee profiles use `/hr/employees/[empno]`. The UI uses query-string navigation for list tabs and status; employee filters are `q`, `employment`, and `gender`.

## 2. Design tokens

The application’s current values come from `src/app/globals.css` and the Tailwind classes in the HR components. Components are custom React/Tailwind implementations, not a separately imported component library.

| Token | Application value |
| --- | --- |
| Forest | `#173f35` |
| Sidebar | `#142d27` |
| Secondary Green | `#2f6b55` |
| Sage | `#dce8df` |
| Ivory | `#f7f5ee` |
| Gold | `#c5a45b` |
| Ink | `#202b26` |
| Border | `#e3e8e1` |
| Font family | `Arial, Helvetica, sans-serif` |
| Field height / radius | Form inputs `42px`; HR search and filter controls `40px` (`min-h-10`) / `6px` |
| Card/dialog radius | `10px` |
| Card shadow | `0 2px 10px rgb(20 45 39 / 5%)` |
| Keyboard focus | Visible green outline, generally `2px` with `2px` offset |

The feature pages use semantic headings, cards, buttons, form controls, status filters/chips, tables, dialogs, and profile definition lists. Error text uses `text-red-800`; this is not one of the named Hope color tokens. Rendered contrast ratios have not been independently measured.

## 3. Screen and behavior specifications

### 3.1 Departments and Jobs

- **Purpose / route:** Maintain department and job lookup records at `/hr?tab=departments` and `/hr?tab=jobs`. Search uses department code/name or job code/description. There is no separate list view-right check in the HR page; a User must have HR module access.
- **Components:** `AppShell`, page header and section links, labeled search form, Apply filters button, Admin status links with counts, bordered card, horizontally scrollable semantic table, add/edit dialog, soft-delete confirmation, status/action buttons.
- **Admin / Superadmin:** See Active / Inactive / All counts, Status and Stamp columns, and inactive records. They can add, edit, delete, and restore; Admin/Superadmin roles bypass the User action-right check. Restore endpoints allow only Admin or Superadmin.
- **User:** Sees active records only; no status links, Status or Stamp columns, inactive rows, or Restore. The Add, Edit, and Delete controls are each omitted unless that User has the corresponding right. The Actions column is omitted if no action is available.
- **Exact rights:** Departments: `humanResources.department.add`, `humanResources.department.edit`, `humanResources.department.delete`. Jobs: `humanResources.job.add`, `humanResources.job.edit`, `humanResources.job.delete`. The list page and mutation-access helpers perform the User checks; mutation APIs independently enforce them. Restores use role checks, not a separate restore right.
- **Fields / validation:** Department `deptcode` is required and must be 2–3 uppercase letters or digits; `deptname` is required, max 20 characters. Job `jobcode` is required and must be 2–4 uppercase letters or digits; `jobdesc` is required, max 20 characters. In Edit, the code is read-only and only the name/description is sent. Duplicate codes and attempts to reuse an inactive code have server responses.
- **Delete behavior:** Delete is soft-delete (“marked inactive”). The department endpoint blocks deletion while active employees’ job history still references it. The job endpoint blocks deletion while used in active job history. Exact messages are listed in section 4.
- **Source-backed sample data:** The base seed includes department `ACT` / `Accounting` and job `PR1` / `Programmer 1`; see `supabase/migrations/20261124061800_hope_base_schema_and_seed.sql`. The S3 HR demo seed adds lookup-based examples in `database/seeds/S3-DBA-05-hr-demo-data.sql`.
- **Responsive / 375px:** Tables have a 520px minimum width inside `overflow-x-auto`; the source therefore provides horizontal scrolling rather than a narrow-column layout. 375px rendering was not browser-verified.

### 3.2 Employees

- **Purpose / route:** Search and filter records at `/hr?tab=employees`; employee names link to `/hr/employees/[empno]`. Search is by employee number or name. Filters are Employment (`all`, `current`, `separated`) and Gender (`all`, `M`, `F`). Employment/separation is distinct from record Status (`is_deleted`).
- **Components:** `AppShell`, section navigation, labeled search/select filters, Admin status links/counts, horizontally scrollable table, profile link, and rights-dependent actions.
- **Admin / Superadmin:** See Active / Inactive / All status counts and Status and Stamp columns, including inactive records. Restore is available for inactive records. Add, Edit, and Delete are available to these roles; Edit also exposes Separation. History is available to these roles.
- **User:** Sees active employee records only; no status counts, Status or Stamp columns, inactive records, or Restore. Add, Edit, and Delete are individually conditional on rights. Edit also controls the Separation button. History is conditional on job-history view access. The name/profile link is present independently of those row actions.
- **Exact rights:** `humanResources.employee.add`, `humanResources.employee.edit`, `humanResources.employee.delete`; job-history access is separately controlled by `humanResources.jobHistory.view`. Separation uses the employee edit right; there is no separate separation right in the inspected catalog. The UI hides unauthorized controls and the mutation APIs re-check rights. Employee restore is Admin/Superadmin-only.
- **Fields / rules:** Table labels are Emp No, Last Name, First Name, Gender, Hire Date, Separation Date, Status, Stamp, and conditional Actions. “Separated” indicates a non-empty `sepdate`; it does not mean the employee record is inactive. The employee number in the current base seed is numeric and five digits; form assignment behavior is described in 3.3.
- **Source-backed sample data:** Base seed employee `00001` is John Smith (`M`), birth date `1985-02-20`, hire date `2010-05-11`, no separation date. Base seed also contains employee `00015`, Maggie Zulueta, with separation date `2011-03-30`. These examples are from `supabase/migrations/20261124061800_hope_base_schema_and_seed.sql`; no deleted status is inferred from this data.
- **Responsive / 375px:** The table has a 900px minimum width and an `overflow-x-auto` wrapper. At 375px it relies on horizontal scrolling; this viewport was not browser-verified.

### 3.3 Employee form and Separation dialog

- **Purpose / route:** Add/edit employee details from the Employees table; set or clear an employee’s separation date. Form data uses `/api/hr/employees` and `/api/hr/employees/[empno]`; separation uses `/api/hr/employees/[empno]/separation`.
- **Components:** Custom modal dialog, labeled native inputs/select, field-level error text, loading/status messages, Cancel/Close/Save buttons. Separation has a date field and Clear separation date action.
- **Admin / Superadmin / User:** Add uses `humanResources.employee.add`; edit and separation use `humanResources.employee.edit`. The controls are hidden for Users without the relevant right. APIs independently enforce the same rights; the employee key must refer to an active record for editing/separation.
- **Fields / validation:** Add employee number is a read-only preview; the API selects the next available five-digit numeric number from the employee table, while final assignment happens on save. Edit shows the number read-only. Editable fields are `lastname` (Last Name, required, max 15), `firstname` (First Name, required, max 15), `gender` (required, `M` or `F`), `birthdate` (required, real date, not future), and `hiredate` (required, real date, not before birth date). Values are trimmed for names. Separation uses `sepdate`, accepts a valid date or `null` to clear, and rejects a date before `hiredate`.
- **Source-backed sample data:** John Smith (`00001`, `M`, `1985-02-20`, `2010-05-11`) appears in the base seed. Dates are stored as ISO dates in the current source.
- **Responsive / 375px:** Employee form dialog is full-width up to 560px, limited to 90vh and vertically scrollable, over a viewport-padded overlay. Separation dialog is full-width up to 420px. Source classes support narrow widths; 375px rendering was not browser-verified.

### 3.4 Job history dialog

- **Purpose / route:** Review and maintain an employee’s dated job records from the History action. It loads `/api/hr/employees/[empno]/job-history?status=...`; mutations use the same endpoint, with `jobcode` and `effdate` query parameters for editing/deleting, and `/api/hr/employees/[empno]/job-history/restore` for restore.
- **Components:** History dialog with Admin status filters/counts, table, loading/error/notice messages, add/edit form dialog, and delete/restore confirmation. Rows are ordered by `effdate` descending, then `jobcode` ascending.
- **Admin / Superadmin:** Can view Active / Inactive / All, Status and Stamp, and all history rows. Add, Edit, Delete, and Restore are available; Restore is role-gated to Admin/Superadmin.
- **User:** The History entry point is shown only with `humanResources.jobHistory.view`. The API also requires this view right for job-history reads and mutations. User rows are active-only, without status or stamp columns. Add/Edit/Delete controls are individually conditional on `humanResources.jobHistory.add`, `.edit`, and `.delete`; each mutation requires both view access and its action right. Mutations are disabled when the parent employee is inactive.
- **Fields / validation:** Add fields: Job (`jobcode`, active job selection), Effective date (`effdate`, real date), Salary (`salary`), and Department (`deptcode`, active department selection). Edit locks Job and Effective date; only Salary and Department are editable. Salary must be non-negative, have at most 2 decimal places, and be no greater than `99999999.99`; zero is accepted. Effective date cannot be before employee hire date. A duplicate employee/effective-date row is rejected by the server.
- **Source-backed sample data:** Base seed employee `00001` has `PR1` / `IT` at `2010-05-11` for `48000` and `PR2` / `IT` at `2010-12-01` for `50000`. Values are in `supabase/migrations/20261124061800_hope_base_schema_and_seed.sql`.
- **Responsive / 375px:** The dialog is capped at 90vh; its table has 850px minimum width within an `overflow-x-auto` wrapper. The nested form is full-width up to 500px and vertically scrollable. 375px rendering was not browser-verified.

### 3.5 Employee profile

- **Purpose / route:** Read employee data at `/hr/employees/[empno]`; “Back to Employees” links to `/hr?tab=employees`. The profile page is a read-only route, separate from the list dialogs.
- **Components:** `AppShell`, back link, profile header, employee-details card using a definition list, Current job card, and Job timeline card.
- **Admin / Superadmin / User:** Admin/Superadmin can load active or inactive employee records and see Status and Stamp. A User must have HR module access; the profile query is active-only and does not render admin status/stamp. If a User lacks `humanResources.jobHistory.view`, Current job and Job timeline remain visible sections but show “Job history is not available with your current access.” Permission verification errors show an alert instead. Admin/Superadmin history visibility does not depend on that User right.
- **Fields / validation:** The route requires a five-digit numeric `empno`; invalid values return not-found. Employee details are Name, Gender, Birth date, Hire date, Separation date; Admin/Superadmin additionally see Status and Stamp. A missing date displays an em dash. No profile edit controls are present.
- **Source-backed sample data:** Base-seed profile data for `00001` is available as above; its history records are the two `PR1`/`PR2` rows in 3.4.
- **Responsive / 375px:** Content uses a full-width container with horizontal padding; the details definition list changes to two columns at the `sm` breakpoint and is one column below it. 375px rendering was not browser-verified.

### 3.6 Job timeline

- **Purpose / route:** Read-only profile section, not a separate route or a timeline mutation surface. It uses the employee’s history records loaded by the profile page.
- **Components:** A semantic ordered list, date label, job/department descriptions, salary text, and a left border treatment. Current job is separately presented from the first row in the newest-first results.
- **Admin / Superadmin / User:** Admin/Superadmin timeline includes active and inactive history rows plus status and stamp text. A User with `humanResources.jobHistory.view` sees active rows without status/stamp; without that right, the existing unavailable-access message is shown. There are no timeline Add/Edit/Delete controls.
- **Fields / rules:** Each entry renders effective date, job code/description, department code/description, and salary to two decimals. Rows sort by effective date descending and job code ascending for ties. No optional salary-change indicator/display is implemented.
- **Source-backed sample data:** For `00001`, the newest row is `PR2` / `Programmer 2`, `IT` / `Information Tech`, effective `2010-12-01`, salary `50000.00`; the earlier row is `PR1` / `Programmer 1`, effective `2010-05-11`, salary `48000.00`. Both rows are in the base seed.
- **Responsive / 375px:** The timeline is a text list rather than a table; profile layout stacks below `sm`. 375px rendering was not browser-verified.

## 4. States and exact messages

| Group | Default / empty / loading | Error / validation | Delete-blocked |
| --- | --- | --- | --- |
| Departments and Jobs | Admin status defaults to All; User data is active-only. Empty text: `No departments found.` / `No jobs found.` The page Suspense fallback says `Loading departments...` even when another HR tab is requested. | Server list/count failures are thrown; no custom list error panel or copy is implemented. Dialogs display field/API errors and save failures; examples include `Enter a department name.`, `Department Name must be 20 characters or fewer.`, `Enter a job description.`, `Job Description must be 20 characters or fewer.`, and `Unable to save department. Please try again.` / `Unable to save job. Please try again.` | Department: `This department still has active employees' job history and cannot be deleted.` Job: `This job is still used in active job history and cannot be deleted.` The Job dialog disables Delete after this exact blocker is returned. |
| Employees | Admin status defaults to All; User data is active-only. Employment/Gender default to All. Empty text: `No employees found.`; a Clear search link appears when applicable. HR page Suspense fallback is `Loading departments...`. | Server list errors are thrown; there is no custom list error panel. | Employee deletion is soft-delete. The server may return `Cannot delete employee row: N active related record(s) still exist.` (with the count substituted); the confirmation dialog shows the returned error. No generic blocker copy is hard-coded. |
| Employee form / Separation | Employee form shows `Loading employee details...` while loading edit data or number preview. A request failure can show `Unable to load employee details. Please try again.` or `Unable to generate an employee number. Please try again.` | Employee examples: `Enter a last name.`, `Last Name must be 15 characters or fewer.`, `Birth Date cannot be in the future.`, `Hire Date cannot be before Birth Date.` Separation examples: `Enter a valid separation date.` and `Separation date cannot be before the hire date.` Network errors use `Unable to save employee. Please try again.` or `Unable to update separation date. Please try again.` | Not applicable to these forms; employee soft-delete is in Employees above. |
| Job history dialog | Opens on Active and shows `Loading job history...`; empty text is `No job history found.` | Examples: `Select an active job.`, `Enter a valid effective date.`, `Enter a non-negative salary with up to 2 decimal places.`, `Salary must be 99999999.99 or less.`, `Select an active department.`, and `Effective date cannot be before the employee hire date.` Duplicate row response: `A job history row already exists for this employee and effective date.` Load failure: `Unable to load job history. Please try again.` | No distinct blocked-delete state is defined in the inspected history UI/API; do not reuse the job or employee blocker copy. |
| Employee profile | Loading text: `Loading employee profile...`. Missing/invalid profile is not-found. With no history, both current-job and timeline sections show `No job history yet`. | Profile read failure: `Unable to load employee profile. Please try again.` History failure: `Unable to load job history. Please try again.` Rights verification failure: `Unable to verify job history access. Please try again.` | Not applicable; read-only route. |
| Job timeline | Uses the profile loading and no-history states above; history is newest first. | Uses the profile history error and rights states above. No separate timeline-only error treatment exists. | Not applicable; read-only list. |

The employee profile also displays `Job history is not available with your current access.` when a User has no history-view right. Do not treat an omitted list error panel as a designed empty state.

## 5. Accessibility and interaction notes

- **Tables and filters:** HR tables use semantic `<table>`, `<thead>`, `<tbody>`, and `<th scope="col">`. Search and Employment/Gender controls have visible labels. Section and status navigation has accessible labels; current section/status uses `aria-current`. History filter buttons expose `aria-pressed`.
- **Forms:** Department, Job, Employee, Separation, and Job history controls have associated visible labels. Field errors are rendered as text and connected with `aria-describedby`; invalid controls use `aria-invalid`. Employee and Job history forms focus the first invalid field after server validation; Separation focuses its invalid date field. Department and Job forms do not explicitly move focus to the first invalid field.
- **Dialogs / keyboard:** Dialogs use `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`; several forms use `autoFocus`, and destructive confirmations provide an explicit Cancel control. Escape and backdrop dismissal are implemented where noted in the components. No general focus trap or return-focus behavior is implemented in the inspected dialogs; do not claim either. A browser/screen-reader keyboard audit has not been performed.
- **Profile and timeline:** Profile uses headings and `<dl>`/`<dt>`/`<dd>` for key/value information. Timeline uses `<ol>`/`<li>` and visible dates and text; inactivity is identified with text in Admin views, not color alone.
- **Contrast:** The code uses the Hope palette in section 2 and explicit red error text. Focus outlines are present on many interactive controls. Actual rendered contrast for muted text, red errors, borders, hover/disabled states, and focus indicators has not been measured; no WCAG conformance claim is made.
- **375px reflow:** Department/Job and Employee tables, and the Job history table, are horizontally scrollable at their source-defined minimum widths. Dialogs use viewport padding and full-width/max-width sizing; profile details and timeline stack below `sm`. These are source-code findings, not a 375px browser test. The requested viewport and zoom/reflow behavior remain to be verified in the running app.

## 6. Source references

- HR list, filters, role visibility, statuses, empty states, tables: `src/app/hr/page.tsx`
- Employee profile, current job, and timeline: `src/app/hr/employees/[empno]/page.tsx`
- Department form and soft-delete confirmation: `src/features/departments/DepartmentFormDialog.tsx`, `src/features/departments/DepartmentStatusAction.tsx`
- Job form and delete-blocked confirmation: `src/features/jobs/JobFormDialog.tsx`, `src/features/jobs/JobStatusAction.tsx`
- Employee form, separation, employee status action, history dialog and form: `src/features/employees/EmployeeFormDialog.tsx`, `src/features/employees/EmployeeSeparationDialog.tsx`, `src/features/employees/EmployeeStatusAction.tsx`, `src/features/employees/EmployeeJobHistoryDialog.tsx`, `src/features/employees/JobHistoryFormDialog.tsx`
- Validation: `src/lib/department-input.ts`, `src/lib/job-input.ts`, `src/lib/employee-input.ts`, `src/lib/job-history-input.ts`
- Rights / mutation access: `src/lib/rights.ts`, `src/lib/department-mutation-access.ts`, `src/lib/job-mutation-access.ts`, `src/lib/employee-mutation-access.ts`, `src/lib/job-history-mutation-access.ts`
- Rights catalog: `supabase/migrations/20261125120000_rights_dialog_and_audit.sql`
- API enforcement and errors: `src/app/api/hr/departments/`, `src/app/api/hr/jobs/`, `src/app/api/hr/employees/`
- Palette and font: `src/app/globals.css`
- Base and demo seed examples: `supabase/migrations/20261124061800_hope_base_schema_and_seed.sql`, `database/seeds/S3-DBA-05-hr-demo-data.sql`
- Static reference only: `design/html/S3-UIX-04-hifi-mockups.html`

## Differences from wireframes and real app

- The mockup’s alternate demo employee IDs such as `D9001` are present in `database/seeds/S3-DBA-05-hr-demo-data.sql`, but current profile and employee/history API routes validate employee numbers as five numeric digits (`^\d{5}$`). A `D9001` profile link therefore does not work with the current profile route. Use a numeric base-seed employee such as `00001` for route-level tests, or resolve the identifier-format mismatch before treating the demo profile as implemented.
- The mockup includes D9001/D9003 sample values and some empty, validation, and history-count examples. They should not be reported as live application results unless the demo seed is loaded and the applicable route supports the identifier. The source-backed numeric example in this handoff comes from the base seed.
- The app’s HR Suspense fallback is always `Loading departments...`, including when Jobs or Employees is requested. The mockup depicts separate screen presentations; the actual list is one route with query-string tabs.
- The actual application uses the `Arial, Helvetica, sans-serif` font and the Hope tokens listed above. Mockup layouts/components, sample status/stamp values, and role controls are illustrative, not proof of live counts, audit stamps, focus behavior, or granted rights.
- The current app distinguishes soft-delete Status from employment separation; an employee with `sepdate` remains a record-status Active unless `is_deleted` is true. User lists use active-only views; Admin/Superadmin can inspect inactive records and restore them.
- Employee delete is not merely a generic illustrated blocker: its API can return the dynamic `Cannot delete employee row: N active related record(s) still exist.` message. Department and Job blockers have their own specific server messages.
- Employee profiles do not hide the Current job and Job timeline headings when a User lacks job-history access; they show the current app’s unavailable-access message in those sections.
- Optional salary-change display is not built. The existing profile timeline renders the salary attached to each history row, without an optional salary-change display/control.

## Open questions

1. Should the HR demo identifiers be changed to five numeric digits, or should the profile and employee/history APIs be deliberately expanded to accept the seeded `D9001` format? Until decided, use base-seed numeric employees for route-based QA.
2. Should the loading fallback be made tab-specific, and should server list failures have explicit in-page error states? The current page supplies neither a tab-specific fallback nor a custom list error panel.
3. Confirm whether the intended job-history timeline needs the optional salary-change display; it is absent from the current application.
4. Verify 375px rendering, zoom/reflow, keyboard focus containment/return, and rendered contrast in the running application before sign-off.
