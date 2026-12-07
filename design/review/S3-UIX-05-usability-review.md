# S3-UIX-05 Usability Review

## Summary

- **Findings:** 0 High · 3 Medium · 2 Low
- **Scope:** Sprint 3 HR lists, forms, status actions, employee profile, job history, and timeline; Admin/Superadmin and User access paths.
- **Method:** Started the local app with `npm.cmd run dev` and opened `/hr` in the browser. The app redirected to `/login`; no credentials were available, so no HR role states or data-dependent interactions could be inspected in the running UI. The five findings below are **code only**, based on the built source and checked against the S3-UIX-04 mockups/handoff and Sprint 1 design system. No data was changed.
- **Accessibility note:** The findings about modal focus and validation focus are source-based indicators, not observed keyboard or screen-reader failures. Rendered contrast was not measured.

## Findings

| ID | Screen | Role | What is wrong | Why it matters | Suggested small fix | Severity | Verified |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S3-UIX-05-01 | Employee profile / Employees | Admin, Superadmin, User (when demo seed is loaded) | **How found:** compared the mockup/demo employee IDs with the implemented list link and profile route. The demo list and seed use `D9001`, but the list links directly to the profile route and that route only accepts five numeric digits. The demo profile therefore resolves to not-found. **Evidence:** `design/html/S3-UIX-04-hifi-mockups.html:457,539`; `database/seeds/S3-DBA-05-hr-demo-data.sql:8,12`; `src/app/hr/page.tsx:1223`; `src/app/hr/employees/[empno]/page.tsx:131`. | Selecting a demonstrated employee can lead to a profile that cannot load when the HR demo seed is used. | Align demo IDs with the supported format, or deliberately update the profile and related employee/history route validation consistently. | Medium | code only |
| S3-UIX-05-02 | Employee profile — Current job | Admin, Superadmin | **How found:** traced the profile history query and selection logic. Admins load all job-history rows, including inactive ones, then the first newest-dated row is labeled “Current job” without checking its deleted status. **Evidence:** `src/app/hr/employees/[empno]/page.tsx:183-185,320,426-460,510`. | If the newest history row was soft-deleted, the profile can present that inactive assignment as current, even though the timeline marks it inactive. | Choose the newest active row for “Current job”; if none exists, show the existing no-history message or clearly indicate there is no active assignment. | Medium | code only |
| S3-UIX-05-03 | HR dialogs (forms, history, delete/restore confirmations) | Admin, Superadmin, authorized User | **How found:** inspected the custom modal implementations. They declare `role="dialog"` and `aria-modal="true"` and handle Escape/backdrop dismissal, but do not implement general focus containment or return focus to the opener. This is a source hint; keyboard behavior was not tested. **Evidence:** `src/features/departments/DepartmentFormDialog.tsx:134-153`; `src/features/jobs/JobStatusAction.tsx:98-107`; `src/features/employees/EmployeeJobHistoryDialog.tsx:205-220,455-465`; handoff note `design/handoff/S3-UIX-04-handoff-notes.md:123`. | Keyboard users may tab to content behind a dialog and may lose their place after it closes; the declared modal semantics imply the background is unavailable. | Add consistent focus containment and restore focus to the triggering control when each dialog closes. | Medium | code only |
| S3-UIX-05-04 | Add/Edit Department and Job forms | Admin, Superadmin, authorized User | **How found:** compared validation-submit handling with Employee and Job History forms. Department and Job forms display field errors and use `aria-invalid`/`aria-describedby`, but do not move focus to the first invalid field; the other two forms do. **Evidence:** `src/features/departments/DepartmentFormDialog.tsx:89,203-230`; `src/features/jobs/JobFormDialog.tsx:84,193-220`; comparison: `src/features/employees/EmployeeFormDialog.tsx:155-163`; `src/features/employees/JobHistoryFormDialog.tsx:116-124`. | After submitting invalid data, keyboard users remain on Save and must locate the field needing correction. | Reuse the first-invalid-field focus behavior already present in the Employee and Job History forms. | Low | code only |
| S3-UIX-05-05 | HR page loading state (Departments, Jobs, Employees) | Admin, Superadmin, User | **How found:** inspected the shared page Suspense fallback, used for all HR tabs. It always says “Loading departments...” even when the requested tab is Jobs or Employees. **Evidence:** `src/app/hr/page.tsx:629-640`; route tabs: `src/app/hr/page.tsx:672-681`. | The loading message gives the wrong context and can make users think they opened a different screen. | Use a neutral “Loading Human Resources…” fallback, or derive the message from the selected tab. | Low | code only |

## Fix list — top 5 small tasks, in order

1. Align demo employee identifiers with the profile and employee/history route format.
2. Select an active job-history row for the Admin/Superadmin “Current job” section.
3. Add consistent focus containment and focus return to custom dialogs.
4. Focus the first invalid field in Department and Job forms after failed submission.
5. Make the HR loading message neutral or tab-specific.

## What works well

- HR section and status navigation are labeled; the current destination is identified programmatically.
- Search and employee filters have visible labels, and the tables use semantic headers.
- Delete/restore actions ask for confirmation; job deletion keeps the dialog open and disables repeat deletion when the known active-history blocker is returned.
- Form fields have visible labels and connected field errors. Employee and Job History forms move focus to the first invalid field.
- User-specific action controls and profile job-history visibility are gated in the inspected source; salary is only loaded/rendered for Admin/Superadmin or a User with job-history view access.
- Tables are intentionally horizontally scrollable at narrow widths, matching the design system’s table guidance. This was not verified at 375px in the browser.

## Not reviewed

- Admin, Superadmin, and User screens in an authenticated session; the browser reached only the sign-in page, so role-specific visibility and profile history access on/off were not observed.
- Actual 375px HR rendering, modal keyboard navigation, focus restoration, screen-reader announcements, and rendered contrast.
- Live form validation, delete/block/restore outcomes, empty states, or list/API errors. These paths were inspected in source but not exercised; no records were changed.
- Any contrast or WCAG conformance claim; palette tokens were reviewed, but rendered color pairs were not measured.

## Differences from mockups (and which is better)

- **Demo employee IDs:** The mockups and demo seed use `D9001` while the profile route accepts only five numeric digits. The mockup better represents the supplied demo dataset; the route format works with the numeric base-seed employees. The demo identifiers and route contract need to agree before the mock profile can be treated as reachable.
- **Navigation:** The mockup presents a static screen-tab strip; the built HR page uses links that update the URL. The built links are better for real navigation, browser history, and sharing a selected tab.
- **Dialogs:** The mockup examples use `aria-modal="false"`; built dialogs use `aria-modal="true"`. The built modal semantics are better for dialogs, but should be paired with focus containment and return behavior.
- **Empty states:** The mockup adds short explanatory copy to department/job empty states; the built page uses the concise “No departments found.” / “No jobs found.” text. The mockup is more informative, while the implementation remains brief. Employee empty results include a Clear search link when filters are active.
- **Narrow tables:** Both the mockups and built source use horizontal scrolling rather than compressing wide tables. This is consistent with the design-system guidance; actual viewport behavior was not browser-verified.
