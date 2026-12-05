# S2-UIX-05 Usability Review

## 1. Scope

- **Branch:** `Feature/UIX-Llamas-s2-uix-05-usability-review`
- **Reviewed:** 2026-12-05
- **Screens:** Customer list, Add/Edit Customer, Customer delete confirmation, Product list, Add/Edit Product, dashboard, sidebar, and shared app shell.
- **Roles requested:** Admin, User with some rights, User with no rights.
- **Method:** Compared the running app with [S2-UIX-03 handoff](S2-UIX-03-handoff-notes.md), [S2-UIX-03 mockups](../html/S2-UIX-03-hifi-mockups.html), and [UIX-04 developer handoff](UIX-04-developer-handoff.md).
- **Browser:** The app was reviewed at 1440, 1024, 768, and 375px viewport widths. Customer and Product lists were viewed at all four widths; dialogs and keyboard behavior were exercised at 375px.

## 2. Test environment

- The first account signed in successfully. The app displayed **Superadmin**; the user confirmed that this account is intended to be Superadmin, not Admin.
- A Limited User session could not be verified. After the requested account switch, the inspected browser page still showed `/login`; this may be a different or unshared tab and is **to confirm**. No passwords or account identifiers are included here.
- A true Admin and a User with no action rights were not tested in the browser.
- No Blocker or High findings remained after moving planned Product functionality out of the defect list. Therefore no Blocker/High evidence screenshots were saved.

## 3. Summary

| Severity | Issues |
| --- | ---: |
| Blocker | 0 |
| High | 0 |
| Medium | 9 |
| Low | 7 |
| **Total** | **16** |

## 4. Prioritized findings

| ID | Screen | Role | What is wrong | Why it matters | Suggested fix | Severity | Area | Where |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UX-01 | Customer list | Superadmin; Admin behavior not separately tested | **Observed:** Status is a select with `All (82)`, `Active (82)`, and `Inactive (0)`. The approved mockup uses Active / Inactive / All tabs with counts. | Status choices are less visible and differ from the approved list pattern. | Use the designed status tabs, preserving search and Pay Terms when switching status. | Medium | UI | `../../src/app/customer/page.tsx` |
| UX-02 | Customer and Product lists | Superadmin; User roles not tested | **Observed:** Customer shows 82 records and Product shows 57. Product has status counts, but neither list shows a “Showing … of …” result count or a pager. | Long lists are harder to scan and navigate. | Add a visible result count and paging, or confirm that an unpaged list is intentional. | Medium | code | `../../src/app/customer/page.tsx`; `../../src/app/product/page.tsx` |
| UX-03 | Customer and Product no-result states | Superadmin; User roles not tested | **Observed:** searching for a non-matching value showed `No customers found.` and `No products found.` with zero status counts. There is no clear-search/filter control. Code uses the same row message for an empty result set; a truly empty dataset was not available to test. | Users cannot distinguish a genuinely empty dataset from filters hiding results or quickly clear the query. | Distinguish filtered-empty from truly empty and offer a clear/reset action. | Medium | UI | `../../src/app/customer/page.tsx`; `../../src/app/product/page.tsx` |
| UX-04 | Add/Edit dialogs | Superadmin | **Observed:** Add Customer initially focuses the read-only Customer No field; Edit Customer focuses Customer Name; Product Add/Edit focus Description. In Add Customer, Tab moved from Cancel to the Search field behind the dialog. After closing, focus landed on the page body rather than the opener. | Users can tab behind a modal; initial and return focus are inconsistent. | Focus the first useful field, keep Tab/Shift+Tab inside the dialog, and restore focus to the opener. | Medium | code | `../../src/features/customer/CustomerFormDialog.tsx`; `../../src/features/products/ProductFormDialog.tsx` |
| UX-05 | Add forms | Superadmin | **Observed:** empty Customer Save displayed `Enter a customer name.`, `Enter an address.`, `Select COD, 30D, or 45D for Pay Terms.`, and `Please correct the highlighted fields.` Empty Product Save displayed `Enter a product description.` After Customer validation, focus was on the page body, not the first invalid field. | Users hear or see errors but are not taken to the first field that needs correction. | Move focus to the first invalid field after validation fails. | Medium | code | `../../src/features/customer/CustomerFormDialog.tsx`; `../../src/features/products/ProductFormDialog.tsx` |
| UX-06 | Customer delete confirmation | Superadmin | **Observed:** the confirmation copy is `C0001 Globus Medical, Inc will be marked inactive. An Admin can restore it later.` Focus remained on the Delete trigger; Cancel was not the focused default. The delete action was not confirmed. | A destructive confirmation should make the safe action easiest to choose. | Move focus into the dialog and default it to Cancel. Confirm Escape behavior from inside the dialog. | Medium | code | `../../src/features/customer/CustomerStatusAction.tsx` |
| UX-07 | Sidebar / app shell | Superadmin | **Observed:** at 1440 and 1024px the sidebar is persistent; at 768 and 375px it becomes a menu button and an overlay drawer. At 375px the open drawer covers part of the page. The design system calls for a reduced sidebar at tablet width and horizontal navigation below 720px. | Navigation behavior differs from the responsive design reference. The closed drawer remains in the accessibility tree; keyboard reachability while closed is **to confirm**. | Align responsive navigation with the approved breakpoints and remove a closed drawer from keyboard navigation. | Medium | code | `../../src/features/app-shell/AppShellFrame.tsx` |
| UX-08 | Primary actions | Superadmin | **Observed:** Add and Apply filters buttons use Secondary Green (`#2F6B55`); the mockup’s primary buttons use Forest (`#173F35`). | Primary-action hierarchy differs from the approved design. | Use Forest for primary actions; keep Secondary Green for its defined interactive/hover use. | Medium | UI | `../../src/app/customer/page.tsx`; `../../src/app/product/page.tsx`; both form dialogs |
| UX-09 | Customer Add/Edit form | Superadmin | **Observed:** Customer Name and Address labels have no visible required marker, although the fields are required. The mockup shows “(required)”. | Users cannot see the required-field expectation before submitting. | Add a visible required marker to both labels. | Medium | UI | `../../src/features/customer/CustomerFormDialog.tsx` |
| UX-10 | Customer and Product tables | Superadmin | **Observed:** Status appears as plain `Active` text, not the status chips shown in the mockups. No inactive rows were present to inspect. | The Status column has less visual distinction than the approved design. | Apply the status-chip treatment while keeping the visible text label. | Low | UI | `../../src/app/customer/page.tsx`; `../../src/app/product/page.tsx` |
| UX-11 | All reviewed screens | Superadmin | **Observed in the running app:** the typography appears consistent with the app’s Arial-first stack. The design system specifies Inter, then Segoe UI, then Arial. | Typography may differ from the approved screens on systems with Inter or Segoe UI. | Use the approved font stack and load Inter when available. | Low | UI | `../../src/app/globals.css` |
| UX-12 | Product list | Superadmin | **Observed:** AD0001’s Current price is `58.00`; the mockup shows `$58.00`. Confirm the intended currency formatting. | Users may not know which currency the price represents. | Confirm the currency convention and format consistently with the decision. | Low | UI | `../../src/app/product/page.tsx` |
| UX-13 | Customer/Product headings and Add buttons | Superadmin | **Observed:** the pages say “Customer” / “Product” and “+ Add Customer” / “+ Add Product”; the mockups say “Customers” / “Products” and “Add customer” / “Add product.” Supporting descriptions also differ. | Similar screens use different wording and capitalization. | Align page titles and action labels with the approved wording, or update the reference if the current wording is intentional. | Low | UI | `../../src/app/customer/page.tsx`; `../../src/app/product/page.tsx`; both form dialogs |
| UX-14 | Customer delete confirmation | Superadmin | **Code comparison:** the Delete customer action uses a solid Forest treatment; the mockup uses the outlined secondary treatment. The handoff has no destructive-action token. Visual styling is **to confirm**. | The destructive action may look more prominent than the approved soft-delete design. | Use the mockup’s secondary treatment or confirm a destructive style with the team. | Low | UI | `../../src/features/customer/CustomerStatusAction.tsx` |
| UX-15 | Customer/Product dialogs | Superadmin | **Observed:** the dialog backdrop visibly darkens the page. The handoff says the design system has no approved backdrop color or opacity. | The overlay treatment is not grounded in an approved token. | Confirm the overlay treatment with the design team; do not invent a token in this review. | Low | UI | `../../src/features/customer/CustomerFormDialog.tsx`; `../../src/features/customer/CustomerStatusAction.tsx`; `../../src/features/products/ProductFormDialog.tsx` |
| UX-16 | Product validation copy | Superadmin | **Code/mockup difference:** Product code uses `Product description must be 30 characters or fewer.` The S2-UIX-03 handoff says final product-description validation copy needs confirmation. | The implementation and handoff do not agree on whether this copy is approved. | Confirm the message with the product/design owner and update the handoff in a later task. | Low | UI | `../../src/lib/product-input.ts`; `S2-UIX-03-handoff-notes.md` |

## 5. Planned, not built yet

These are not defects in this review and are excluded from the severity counts:

- **Product Prices — S2-DEV-07:** the Product list currently has no Prices action or price-history dialog.
- **Product Delete and Restore — S2-DEV-06:** the Product list currently has no product Delete or Restore actions.

## 6. Things that work well

- The Superadmin can reach both Customer and Product from the sidebar; the lists display their seeded records and Product status tabs show counts.
- Search submits to the filtered result state. Both lists show a clear `No ... found.` message when there are no matches.
- Customer delete confirmation uses the approved soft-delete copy; no destructive action was completed during this review.
- Edit Customer initially focuses Customer Name. Product Add/Edit initially focus Description.
- Escape closes the Add/Edit forms when focus is inside the dialog.
- At 375px, the Product table’s 640px width is contained in a horizontally scrollable wrapper; the document itself does not overflow horizontally.
- At 375px, Customer and Product content reflows into a single column; the navigation drawer opens and keeps its labels visible.

## 7. Items not checked

- True Admin, Limited User, and User-with-no-action-rights behavior in the browser. The first account was Superadmin; the inspected tab remained at `/login` after the requested Limited User switch.
- Whether User pages hide inactive rows, Status, Stamp, and Restore; the role-specific visibility is therefore not verified in the browser.
- A truly empty dataset, inactive rows, Restore behavior, blocked Customer deletion, and Product no-price examples; the seed data showed 82 Customers and 57 active Products with no inactive rows.
- Product Prices, Delete, and Restore interactions; those features are listed as planned above.
- Successful Add/Edit, server/network save failures, and changes to records. No valid form was submitted and no data was modified.
- Screen-reader behavior, rendered contrast measurements, and closed-drawer keyboard reachability.
- Customer and Product dialog height/scroll behavior at all four viewport widths; visual checks were performed, but the browser screenshot view did not expose the full dialog height at once.

## 8. Suggested order for follow-up tasks

1. **Dialog accessibility:** trap focus, focus a useful field or Cancel on open, restore focus on close, and focus the first invalid field.
2. **List navigation:** add result counts/paging, distinguish filtered-empty from truly empty, and align Customer status selection with the mockup.
3. **Responsive navigation:** align tablet/mobile behavior with the design system and confirm closed-drawer keyboard behavior.
4. **Visual consistency:** align primary button colors, status chips, typography, required markers, headings, and price formatting.
5. **Design decisions:** confirm destructive-action styling, backdrop treatment, and Product validation copy.

Product Prices, Delete, and Restore remain separate planned implementation work, not review fixes.
