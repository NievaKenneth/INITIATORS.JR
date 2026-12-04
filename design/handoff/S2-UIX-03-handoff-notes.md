# S2-UIX-03 Customer and Product Hi-Fi Handoff

Visual handoff for the Customer and Product module screens in [S2-UIX-03-hifi-mockups.html](../html/S2-UIX-03-hifi-mockups.html). The mockup is a static reference; it does not connect to application data or implement interactions.

## 1. Screen map

| Screen | Role / state | Main contents |
| --- | --- | --- |
| Customer list | Admin / Superadmin | Status tabs and counts, search, active and inactive rows, Status, Stamp, Actions, pager |
| Customer list | User | Active rows, search, no status tabs, Status, or Stamp; actions only when granted |
| Add / edit customer | Authorized user | Locked customer number, name, address, pay terms, field error |
| Confirm delete customer | Authorized user | Soft-delete confirmation copy and Cancel / Delete customer |
| Product list | Admin / Superadmin | Status tabs and counts, search, unit filter, active/inactive/No price examples, Status, Stamp, Actions, pager |
| Product list | User | Active products, search, unit filter, no status tabs, Status, or Stamp; actions only when granted |
| Add / edit product | Authorized user | Locked product code, description, unit, field error |
| Price history | Admin / Superadmin | Product and unit, status tabs, newest-first records, current tag, Status, Stamp, Actions |
| Add / edit price | Authorized user | Locked product, effective date, unit price, duplicate-date error |
| Confirm delete product | Authorized user / blocked | Product identity, exact blocked message, disabled Delete product action |

The Admin list examples show a combined status view so active and inactive row treatments can be compared. Product `ZZ0001` is a design-only No price example. The Add product preview `NB0006` follows the seeded `NB0001`–`NB0005` prefix. Customer and product status values in the examples illustrate the UI states and are not a claim about the seeded records' current status.

## 2. Design tokens

Values below are copied from `design/html/UIX-01-design-system.html`. The mockup uses no remote assets, libraries, or JavaScript.

| Token | Exact value |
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
| H1 | `700 32px/1.2` |
| H2 | `600 24px/1.3` |
| H3 | `600 18px/1.4` |
| Body | `400 14px/1.55` |
| Caption | `400 12px/1.45` |
| Spacing scale | `4px, 8px, 12px, 16px, 20px, 24px, 32px, 40px, 48px` |
| Radius | `6px, 10px, 16px, 999px` |
| Card shadow | `0 2px 10px rgb(20 45 39 / 5%)` |
| Focus ring | `0 0 0 3px rgb(47 107 85 / 24%)` |

### Contrast checks

Calculated contrast ratios for the principal foreground/background pairs used in the mockup:

| Pair | Ratio | WCAG AA |
| --- | ---: | --- |
| White / Forest | 11.67:1 | Pass |
| White / Sidebar | 14.64:1 | Pass |
| White / Secondary Green | 6.26:1 | Pass |
| Sidebar / Gold | 6.16:1 | Pass |
| Forest / Sage | 9.26:1 | Pass |
| Ink / White | 14.63:1 | Pass |
| Ink / Ivory | 13.42:1 | Pass |

These are token-pair calculations, not a browser-based contrast audit. Verify actual rendered pairs, focus indicators, zoom/reflow, and non-text contrast in S2-UIX-04 and implementation testing.

## 3. Screen and behavior specifications

### 3.1 Customer list — Admin and Superadmin

- **Components:** sidebar, top bar/profile, page heading, Add customer button, Active / Inactive / All tabs with counts, search input, filter button, data table, status chips, action buttons, pager.
- **Columns:** Cust No, Customer Name, Address, Pay Terms, Status, Stamp, Actions.
- **Rows/states:** active customer; shaded inactive customer; Admin/Superadmin can see both when the selected status allows it.
- **Stamp:** display action, readable profile name, and timestamp (for example `EDIT Maria Santos 2026-12-01 10:15 AM`). The name replaces the UUID for display only.
- **Actions:** Add customer requires `customer.add`; Edit requires `customer.edit`; Delete requires `customer.delete`. Admin and Superadmin bypass action-right checks according to the existing application pattern. Restore is Admin/Superadmin-only.
- **Data limits:** Cust No is 5 characters; Customer Name is required, max 20; Address is required, max 50; Pay Terms is COD, 30D, or 45D.

### 3.2 Customer list — User

- **Components:** sidebar, top bar/profile, page heading, conditional Add customer button, search input, filter button, active-only table, conditional Edit button.
- **Columns:** Cust No, Customer Name, Address, Pay Terms, Actions (only if an action button is available).
- **Visibility:** only active rows; no status tabs/counts, Status or Stamp columns, inactive rows, or Restore. User never sees inactive rows or a Restore button.
- **Actions:** Add requires `customer.add`; Edit requires `customer.edit`; Delete requires `customer.delete`. Omit each action when its right is absent. Server-side checks remain required.

### 3.3 Add / edit customer dialog

- **Components:** dialog, labeled fields, read-only number field, field-level error, Cancel and Save customer buttons.
- **Fields:** Customer no (server-generated preview on Add; locked on Edit), Customer name (required, max 20), Address (required, max 50), Pay terms (select: COD / 30D / 45D). The Add preview is `C0083`, following the 82 customer records in the seed data.
- **Rights:** Add uses `customer.add`; Edit uses `customer.edit`.
- **Displayed validation example:** `Enter a customer name.` The existing validation also uses `Customer Name must be 20 characters or fewer.`, `Enter an address.`, and `Address must be 50 characters or fewer.` Invalid controls use `aria-invalid` and connect their message with `aria-describedby`.
- **Save failure example from the current app:** `Unable to save customer. Please try again.`

### 3.4 Confirm delete customer dialog

- **Components:** confirmation dialog, Cancel and Delete customer buttons.
- **Confirmation copy:** `C0001 Globus Medical, Inc will be marked inactive. An Admin can restore it later.`
- **Right:** `customer.delete`; Admin/Superadmin bypass as in the application.
- **Server outcomes:** reject an already inactive customer. If active sales prevent deletion, show `This customer still has active sales and cannot be deleted.` Do not show raw database errors. Delete is soft delete, not a hard delete.
- **Restore:** Admin/Superadmin-only; reject restoring an already active customer.

### 3.5 Product list — Admin and Superadmin

- **Components:** sidebar, top bar/profile, page heading, Add product button, Active / Inactive / All tabs with counts, search, unit filter, filter button, table, status chips, action buttons, pager.
- **Columns:** Code, Description, Unit, Current price, Status, Stamp, Actions.
- **Rows/states:** priced active product, `No price`, and shaded inactive product. Stamp displays action, profile name, and timestamp rather than the stored UUID.
- **Current price:** latest active price with an effective date that is not in the future; display to 2 decimals. Show `No price` when no qualifying price exists.
- **Actions:** Add requires `product.add`; Edit requires `product.edit`; Delete requires `product.delete`. The Prices entry opens price history; price mutation actions use their specific price rights below. Admin and Superadmin bypass rights as defined by the application.
- **Data limits:** Code is 2 letters + 4 digits (max 6); Description is required, max 30; Unit is pc / ea / mtr / pkg / ltr.
- **Restore:** Admin and Superadmin only. A User never sees inactive rows or a Restore button, matching Customer. The rights catalog has no separate product-restore right; enforce Restore through the Admin/Superadmin role check and do not invent a right code.

### 3.6 Product list — User

- **Components:** sidebar, top bar/profile, page heading, conditional Add product button, search, unit filter, filter button, active-only table, conditional actions.
- **Columns:** Code, Description, Unit, Current price, Actions only when an action is available.
- **Visibility:** active rows only; no status tabs/counts, Status or Stamp, inactive rows, or Restore.
- **Actions:** Add uses `product.add`; Edit uses `product.edit`; Delete uses `product.delete`. Price-history availability follows the existing Product module access; do not invent a separate view-right code. Hide any action the User does not have permission to perform.

### 3.7 Add / edit product dialog

- **Components:** dialog, labeled fields, read-only code field, field-level error, Cancel and Save product buttons.
- **Fields:** Product code (server-generated preview on Add, locked on Edit; 2 letters + 4 digits, max 6), Description (required, max 30), Unit (select: pc / ea / mtr / pkg / ltr).
- **Rights:** Add uses `product.add`; Edit uses `product.edit`.
- **Displayed validation example:** `Enter a product description.` Product dialog behavior and final validation copy are not implemented in the current app and should be confirmed with the product implementation task.

### 3.8 Price history dialog

- **Components:** dialog, product/unit subtitle, Active / Inactive / All tabs, Add price button, newest-first table, current chip, action buttons.
- **Admin columns:** Effective date, Unit price, Status, Stamp, Actions.
- **User columns:** Effective date, Unit price, Actions only when permitted; hide Status and Stamp.
- **Current price:** tag the latest effective price whose date is not in the future. Rows sort by effective date descending.
- **Rights:** Add price uses `product.price.add`; Edit uses `product.price.edit`; Delete uses `product.price.delete`. The Prices action's view/access policy must follow Product module access; there is no separate price-view right in the action-right list.

### 3.9 Add / edit price dialog

- **Components:** dialog, locked Product field, date input, numeric Unit price field, field-level error, Cancel and Save price buttons.
- **Fields/rules:** Product is locked; Effective date uses a date picker and is locked on Edit; Unit price must be greater than 0. Permit one price per product per effective date.
- **Displayed duplicate-date error:** `This product already has a price for that date`
- **Rights:** Add uses `product.price.add`; Edit uses `product.price.edit`.
- Product and price dialogs are design references only; corresponding app interactions are not part of the current Product list implementation.

### 3.10 Confirm delete product — blocked

- **Components:** confirmation dialog, alert/callout, Cancel and disabled Delete product button.
- **Right:** `product.delete`.
- **Exact blocked message:** `This product still has active prices or sales. Remove them first.`
- Keep raw database errors out of the UI; do not permit the delete while an active price or active sales line remains.

## 4. States and exact messages

| State | Customer | Product / price |
| --- | --- | --- |
| Empty list | `No customers found.` | `No products found.` |
| Loading | `Loading customers...` | `Loading products...` |
| Field validation | `Enter a customer name.`; `Enter an address.`; `Customer Name must be 20 characters or fewer.`; `Address must be 50 characters or fewer.` | `This product already has a price for that date` (duplicate effective date); product-description validation copy remains to be finalized |
| Save/network error | `Unable to save customer. Please try again.` | A generic product/price save-failure message has not been specified |
| Blocked delete | `This customer still has active sales and cannot be deleted.` | `This product still has active prices or sales. Remove them first.` |
| No current price | Not applicable | `No price` |

Empty and loading copy above is already present in the relevant list pages. Final empty/error layouts and product mutation messages are reserved for S2-UIX-04 and implementation; do not treat unspecified copy as approved.

## 5. Accessibility and interaction notes

- Use semantic headings, landmarks, table captions or accessible names, column headers with `scope="col"`, native controls, and a visible label for every input.
- Associate each field error with the field using `aria-describedby`; set `aria-invalid="true"` and retain a visible text message so color is not the only signal.
- Preserve keyboard operation and the design-system focus treatment. Initial focus should move to the dialog's first meaningful control; keep Tab / Shift+Tab within an open dialog.
- Escape closes a dismissible dialog. On close, return focus to the control that opened it. Confirmation actions should not be activated by Escape.
- Announce async field errors, save failures, and action results with an appropriate live region; refresh the list after successful mutations.
- Do not rely on shaded rows alone to convey inactivity: retain the visible `Inactive` label.
- Validate WCAG AA contrast on rendered states, including muted text, focus indicators, borders, hover/selected states, and disabled controls. Support zoom and narrow reflow; keep horizontally scrollable tables usable on small screens.

## 6. Gaps and decisions to confirm

1. **Destructive action style:** the design system has no dedicated danger/destructive button token. The mockup uses the existing secondary button treatment rather than adding an undocumented red. Confirm the production delete button style.
2. **Dialog backdrop:** the design system defines no modal overlay color or opacity. The static dialogs use the ivory stage without inventing a backdrop token. Confirm whether to add an approved overlay token for S2-UIX-04.
3. **Error text color:** the system specifies a Forest outline with Gold accent and explicit message, but no dedicated error-text color. The mockup uses Ink for readable error copy. Confirm whether to add a semantic error token.
4. **Product restore:** Restore is Admin/Superadmin-only; Users never see inactive rows or Restore. The catalog has no separate product-restore right, so enforce this with the role check rather than inventing a code.
5. **Product action readiness:** the current Product implementation is a list; product and price dialogs/actions still need application implementation and server-side authorization.
6. **Component coverage:** the system defines buttons, fields, status chips, cards, and tables, but not a dedicated date-picker, tab, pager, or dialog-backdrop component. Confirm reusable implementations and appearance for these in S2-UIX-04.
7. **Error copy:** product-description, product save-failure, and price save-failure messages need product-owner approval. The duplicate-price and blocked-delete strings in this handoff are fixed by the task.

## 7. Source references

- Design tokens and components: `design/html/UIX-01-design-system.html`
- Customer structure and examples: `design/html/S2-UIX-01-customer-wireframes.html`
- Product and price-history structure: `design/html/S2-UIX-02-product-wireframes.html`
- Built Customer list and dialogs: `src/app/customer/page.tsx`, `src/features/customer/CustomerFormDialog.tsx`, `src/features/customer/CustomerStatusAction.tsx`
- Built Product list: `src/app/product/page.tsx`
- Customer validation messages: `src/lib/customer-input.ts`
- Existing rights and role patterns: `src/lib/rights.ts`, `design/handoff/UIX-04-developer-handoff.md`
- Rights catalog checked for this handoff: `supabase/migrations/20261125120000_rights_dialog_and_audit.sql`
