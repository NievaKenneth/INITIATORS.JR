# S2-UIX-04 — Empty, error, and confirm-delete states

## Overview

This handoff specifies the Customer and Product list empty states, price-history empty state, validation and request errors, and soft-delete/restore confirmations. The companion HTML is a static reference only: [S2-UIX-04-states.html](../html/S2-UIX-04-states.html). No application code or design-system tokens are changed by this task.

Use the existing design system in [UIX-01-design-system.html](../html/UIX-01-design-system.html) and the existing Customer/Product patterns in [S2-UIX-03-hifi-mockups.html](../html/S2-UIX-03-hifi-mockups.html). Do not surface raw database errors. A failed operation must preserve entered values and keep the user informed.

## 1. State and message inventory

The strings below are copied from built UI/API behavior unless marked **No message**. “Proposed” means a visual interaction to confirm, not an existing implementation claim.

| State | Exact text / message | Where it appears | Who sees it | Component and design-system treatment |
|---|---|---|---|---|
| Customer table truly empty | `No customers found.` | Customer results area | Admin, Superadmin, User | Customer list empty row; table and body text |
| Customer search with no match | `No customers found.`; action `Clear search` | Customer results area and filter toolbar | Admin, Superadmin, User | Search-filter empty row; secondary button |
| Customer Inactive tab empty | `No customers found.` | Customer results area | Admin, Superadmin | Inactive-tab empty row with status tabs |
| Customer User has no rows | `No customers found.` | Customer results area | User | Active-only table; no tabs, Status, Stamp, or Restore |
| Product table truly empty | `No products found.` | Product results area | Admin, Superadmin, User | Product list empty row; table and body text |
| Product search/filter with no match | `No products found.`; action `Clear search` | Product results area and filter toolbar | Admin, Superadmin, User | Filter empty row; secondary button |
| Product Inactive tab empty | `No products found.` | Product results area | Admin, Superadmin | Inactive-tab empty row with status tabs |
| Product User has no rows | `No products found.` | Product results area | User | Active-only table; no tabs, Status, Stamp, or Restore |
| No current product price | `No price` | Product list Current price cell | All roles with Product access | Table cell; plain body text |
| Price history has no rows | `No prices found.` | Price history table | Admin, Superadmin, User | Table empty row; Admin/Superadmin also see status tabs and Add price when authorized |
| List loading | `Loading customers...` / `Loading products...` | Customer or Product results area | All authorized roles | Status message in results area |
| Price history loading | `Loading prices...` | Price history dialog | All roles with Product module access | Status message in dialog |
| Product module unavailable | **No message**; redirect `/product` → `/user-dashboard` | Page navigation | User without Product module access | Redirect; do not invent a toast or inline error |
| Customer module unavailable | **No message**; redirect to `/user-dashboard` | Page navigation | User without Customer module access | Redirect; do not invent a toast or inline error |
| Required customer name | `Enter a customer name.` | Customer Name field | User submitting Add/Edit | Field error under input; `aria-invalid` and `aria-describedby` |
| Customer name too long | `Customer Name must be 20 characters or fewer.` | Customer Name field | User submitting Add/Edit | Field error under input |
| Required address | `Enter an address.` | Address field | User submitting Add/Edit | Field error under input |
| Address too long | `Address must be 50 characters or fewer.` | Address field | User submitting Add/Edit | Field error under input |
| Invalid address | `Enter a valid address.` | Address field | User submitting Add/Edit | Field error under input |
| Missing/invalid pay terms | `Select COD, 30D, or 45D for Pay Terms.` | Pay Terms field | User submitting Add/Edit | Field error under select |
| Required product description | `Enter a product description.` | Product description field | User submitting Add/Edit | Field error under input |
| Product description too long | `Product description must be 30 characters or fewer.` | Product description field | User submitting Add/Edit | Field error under input |
| Missing/invalid unit | `Select a valid unit.` | Unit field | User submitting Add/Edit | Field error under select |
| Invalid effective date | `Enter a valid effective date.` | Effective date field | User adding price | Field error under date input |
| Zero, negative, or >2 decimal places | `Enter a unit price greater than 0 with no more than 2 decimal places.` | Unit price field | User adding or editing price | Field error under input |
| Active duplicate effective date | `This product already has a price for that date.` | Effective date field | User adding price | Field error; preserve form values |
| Inactive duplicate effective date | `An inactive price already exists for that date. Ask an Admin to restore it.` | Effective date field | User adding price | Field error; never overwrite the existing key |
| Customer save network failure | `Unable to save customer. Please try again.` | Customer form dialog | User adding or editing customer | Form alert; keep typed values; offer **Try again** (proposed control) |
| Customer save server failure | `Unable to add customer. Please try again.` / `Unable to update customer. Please try again.` | Customer form dialog | User adding or editing customer | Form alert; keep typed values |
| Product save network failure | `Unable to save product. Please try again.` | Product form dialog | User adding or editing product | Form alert; keep typed values; offer **Try again** (proposed control) |
| Product save server failure | `Unable to add product. Please try again.` / `Unable to update product. Please try again.` | Product form dialog | User adding or editing product | Form alert; keep typed values |
| Price add network/server failure | `Unable to add price. Please try again.` | Price form dialog | User adding a price | Form alert; keep typed values |
| Price edit network/server failure | `Unable to update price. Please try again.` | Price form dialog | User editing a price | Form alert; keep typed values |
| Price server validation | `Check the effective date and unit price and try again.` | Price form dialog | User adding or editing price | Form alert; preserve typed values |
| Customer action 403 | `You do not have permission to perform this customer action.` | Customer dialog/action response | User whose request lacks permission | Dialog alert; server response remains authoritative |
| Product action 403 | `You do not have permission to perform this product action.` | Product dialog/action response | User whose request lacks permission | Dialog alert; server response remains authoritative |
| Price-add 403 | `You are not authorized to add prices.` | Price form dialog | User whose request lacks the right | Dialog alert |
| Price restore role denial | `Only Admin or Superadmin can restore prices.` | Price status dialog | User role `User` if request reaches API | Dialog alert |
| Customer number collision after retries | `Unable to assign a unique customer number after 5 attempts. Please try again.` | Customer form dialog | User adding customer | Form alert; retain values and allow retry |
| Product code collision after retries | `Unable to assign a unique product code. Please try again.` | Product form dialog | User adding product | Form alert; retain values and allow retry |
| Product delete confirmation | `AD0001 Toshiba Canvio 1 TB will be marked inactive. An Admin can restore it later.` | Delete product dialog | Admin/Superadmin, or User with `product.delete` | Confirmation copy; secondary Cancel + action button |
| Customer delete confirmation | `C0001 Globus Medical, Inc will be marked inactive. An Admin can restore it later.` | Delete customer dialog | Admin/Superadmin, or User with `customer.delete` | Confirmation copy; secondary Cancel + action button |
| Price delete confirmation | `AD0001 · Toshiba Canvio 1 TB · $58.00 effective 2010-08-16 will be marked inactive.` | Delete price dialog | Admin/Superadmin, or User with `product.price.delete` | Confirmation copy; secondary Cancel + action button |
| Customer blocked delete | `This customer still has active sales and cannot be deleted.` | Customer delete dialog | Authorized deleter when server blocks delete | Alert in dialog; keep safe Cancel available |
| Product blocked delete heading | `Deletion blocked` | Product delete dialog | Authorized deleter when server blocks delete | Alert heading, bold |
| Product blocked delete detail | `This product still has active prices or sales. Remove them first.` | Product delete dialog | Authorized deleter when server blocks delete | Alert; do not show database detail |
| Customer delete request failure | `Unable to delete customer. Please try again.` | Customer delete dialog | Authorized deleter after network/server failure | Alert; preserve confirmation and allow retry |
| Product delete request failure | `Unable to delete product. Please try again.` | Product delete dialog | Authorized deleter after network/server failure | Alert; preserve confirmation and allow retry |
| Price delete request failure | `Unable to delete price. Please try again.` | Price delete dialog | Authorized deleter after network/server failure | Alert; preserve confirmation and allow retry |
| Busy form/status action | `Saving...` | Form or status-action button | User while request is pending | Disabled button using existing disabled treatment |
| Customer restore confirmation | `Restore C0002 RF Industries, Inc? It will become active again.` | Restore customer dialog | Admin/Superadmin | Confirmation dialog; no restore right code |
| Product restore confirmation | `Restore AD0002 WD Ultra 1TB? It will become active again.` | Restore product dialog | Admin/Superadmin | Confirmation dialog; no restore right code |
| Price restore confirmation | `Restore the price effective 2026-12-01? It will become active again.` | Restore price dialog | Admin/Superadmin | Confirmation dialog; no restore right code |
| Customer restore error | `Unable to restore customer. Please try again.` | Restore customer dialog | Admin/Superadmin after failure | Alert in dialog |
| Product restore error | `Unable to restore product. Please try again.` | Restore product dialog | Admin/Superadmin after failure | Alert in dialog |
| Price restore error | `Unable to restore price. Please try again.` | Restore price dialog | Admin/Superadmin after failure | Alert in dialog |
| Customer restore success | `Customer restored.` | Proposed success status after action | Admin/Superadmin | `role="status"`; close dialog and refresh list |
| Product restore success | `Product restored.` | Proposed success status after action | Admin/Superadmin | `role="status"`; close dialog and refresh list |
| Price restore success | `Price restored.` | Price history dialog status | Admin/Superadmin | `role="status"`; refresh history and Product current price |
| Price delete success | `Price marked inactive.` | Price history dialog status | Authorized deleter | `role="status"`; refresh history and Product current price |

### Loading, errors, and submission behavior

- List loading uses the built `Loading customers...`, `Loading products...`, and `Loading prices...` copy rather than a new skeleton pattern.
- Form-level errors and blocked-delete responses use `role="alert"`; field-level messages are associated by `aria-describedby` and accompanied by `aria-invalid="true"`.
- On submit, move focus to the first invalid field. Keep the form dialog and typed values open after a server/network failure, and offer a retry. The current forms retain their values, but do not expose a dedicated **Try again** button.
- Disable the submit/status action while busy and use the exact built label `Saving...`.
- For 403s, display the server message even when the action was hidden client-side; hidden buttons are not authorization.
- Do not show raw database or SQL errors.

## 2. Confirmation and restore behavior

The HTML shows default, busy, error, and success variants for customer/product/price status dialogs. For all confirmation dialogs:

1. Initial focus goes to **Cancel**; it is the safe default for destructive actions.
2. Keep focus inside the modal while it is open. `Escape` closes when no request is pending. Clicking outside may close only when no request is pending.
3. Return focus to the exact button that opened the dialog after close.
4. During a request, disable both controls, set `aria-busy="true"` on the dialog/action region, and announce `Saving...`.
5. On an error, keep the dialog open, announce the exact error with `role="alert"`, and allow retry unless the action is specifically blocked.
6. On success, close the status dialog, refresh the list/counts, then announce the result with `role="status"`. Price mutations also refresh the Product list's Current price cell.
7. Product delete is disabled after the active-price/active-sales block response. The customer component currently keeps its Delete button enabled after its blocked response; see “Differences and decisions.”

Customer and Product restore are Admin/Superadmin-only. A User must not see inactive records or Restore controls. Price restore is also Admin/Superadmin-only. No hard-delete action is represented.

## 3. Focus, keyboard, and ARIA

| Element/state | Required behavior |
|---|---|
| Dialog | `role="dialog"`, `aria-modal="true"`, and `aria-labelledby` referencing the visible title |
| Open dialog | Move focus into dialog; for confirm-delete, focus **Cancel** |
| Close dialog | `Escape` closes when not busy; return focus to the triggering control |
| Modal tab order | Keep Tab/Shift+Tab inside the dialog until closed |
| Invalid field | Set `aria-invalid="true"` and point `aria-describedby` to its exact field error |
| Field/form error | Use `role="alert"`; avoid announcing the same text twice |
| Blocked delete | Use `role="alert"` and keep Cancel available; product block disables Delete |
| Successful mutation | Announce the exact success message via `role="status"` |
| Busy action | Disable duplicate submits; announce `Saving...`; do not dismiss mid-request |
| Empty result | Keep the message in the labeled results/table region; do not rely on color or icon alone |
| Filter clear | Clear filters and return focus to the search/filter control |

The static HTML styles a focus preview on Cancel and the first invalid product field. Production focus trapping/restoration remains implementation behavior to confirm; this design task does not change application code.

## 4. Components and existing token use

| UI | Existing component pattern/tokens |
|---|---|
| Empty rows and filter panels | White card/table, `--hope-border`, `--hope-sage` table headings, body text in `--hope-ink` |
| Active/selected tabs | Existing button/input styling, `--hope-sage` selected state, `--hope-forest` text, `--radius-sm` |
| Field validation | Existing input with `aria-invalid`; forest border and gold inset already demonstrated in the system; message uses Ink on Ivory with Gold left rule |
| Form/server error | Existing callout composition: Ivory background, Gold left border, Ink text; `role="alert"` |
| Confirm dialog | White card, border, `--radius-md`, existing shadow; primary Forest action and secondary Cancel |
| Delete action | Existing secondary button styling in the static reference; do not introduce a new color in this file |
| Restore success | Existing Sage/Forest status-chip color treatment; `role="status"` |
| Backdrop | Sidebar color `#142D27` with 48% alpha; dialog remains white |
| Spacing/type | Existing space scale, Inter/Segoe UI/Arial stack, body/caption/heading styles, and radius scale |

## 5. Contrast checks

Contrast ratios use the existing sRGB design-system values and WCAG relative luminance:

| Pair/use | Ratio | Result |
|---|---:|---|
| Forest `#173F35` text on White `#FFFFFF` | 11.67:1 | Passes WCAG AA for normal text |
| Ink `#202B26` text on White `#FFFFFF` | 14.63:1 | Passes WCAG AA for normal text |
| Ink `#202B26` text on Ivory `#F7F5EE` | 13.42:1 | Passes WCAG AA for normal text |
| Forest `#173F35` text on Sage `#DCE8DF` | 9.26:1 | Passes WCAG AA for normal text |
| White `#FFFFFF` text on Green-2 `#2F6B55` | 6.26:1 | Passes WCAG AA for normal text |
| Gold `#C5A45B` used as a border/accent only | Not a text pair | Do not use Gold alone for text or meaning |
| Backdrop | `rgb(20 45 39 / 48%)` from existing Sidebar color | No text is placed on the overlay; maintain the dialog's existing text/background contrast and verify modal boundary visibility in browser |

## 6. Proposal for team decision — missing semantic tokens/components

**Proposal for team decision only. Do not add these to the design-system file as part of S2-UIX-04.** The HTML uses only existing palette colors and component patterns. The proposed colors below are for review, not applied in the mockup.

| Proposed token/component | Suggested value or rule | Contrast check |
|---|---|---|
| `--hope-danger` for destructive action background | `#8A1C1C`; white button label | White on `#8A1C1C`: **9.28:1**, WCAG AA pass |
| `--hope-error-text` for error text | `#8A1C1C` on White or Ivory | On White: **9.28:1**; on Ivory: **8.50:1**, WCAG AA pass |
| `--hope-dialog-backdrop` | `rgb(20 45 39 / 48%)`, derived from existing Sidebar `#142D27` | No text on the backdrop; composite over Ivory is `#8A958E`. Verify the white dialog boundary remains perceptible and all dialog text remains AA compliant |
| Date picker component | Native date control with existing input size/border/focus treatment; preserve server validation | No new color; use existing input contrast and focus ring |
| Tabs component | Existing secondary button pattern; selected tab uses Sage/Forest and `aria-current="page"` | Forest on Sage is **9.26:1** |
| Pager component | Existing secondary buttons; disabled state uses system disabled treatment; expose current page textually | Forest on White is **11.67:1**; disabled controls must not be the only source of status |

Decide whether destructive buttons and error text should receive dedicated semantic tokens, and whether the date picker, tabs, pager, and backdrop should be standardized as design-system components/tokens. Keep this proposal separate from the current token file until approved.

## 7. Differences between built behavior and earlier handoff notes

Do not silently edit either source. The UIX-03 handoff/mockup and built implementation currently differ in these ways:

1. **Active duplicate price punctuation:** UIX-03 mockup text omits the final period (`This product already has a price for that date`); the built API message includes it: `This product already has a price for that date.` This file uses the built message.
2. **Inactive duplicate price:** Built code now returns `An inactive price already exists for that date. Ask an Admin to restore it.` UIX-03 did not include that text.
3. **Product save failure:** UIX-03 handoff said Product save-failure copy was unspecified; built code has the client network message `Unable to save product. Please try again.` and server messages `Unable to add product. Please try again.` / `Unable to update product. Please try again.`
4. **Price save failure:** Built code has `Unable to add price. Please try again.` and `Unable to update price. Please try again.`; the earlier handoff does not list both.
5. **Customer/Product restore success:** APIs return `Customer restored.` and `Product restored.`, but their status-action components close and refresh without showing those messages. The HTML shows them as intended success states; this is a design proposal, not current UI behavior.
6. **Customer/Product delete success:** APIs return `Customer marked inactive.` and `Product marked inactive.`, but current status-action components do not display those responses. Product/Customer list refresh occurs after success.
7. **Price success:** Price status actions display `Price marked inactive.` and `Price restored.` in the Price history dialog.
8. **Try again control:** Forms retain values on failure, but there is no dedicated Try again control today. It is proposed in the state reference.
9. **Blocked customer action:** Customer UI displays `This customer still has active sales and cannot be deleted.` but does not disable Delete after the error. Product UI disables Delete on the blocked state and adds `Deletion blocked` before the exact message.
10. **Error color:** Built field/form errors use `text-red-800`, while the existing design system has no error-text token. This static design uses only existing colors and shows an Ivory/Gold/Ink callout pending team decision.
11. **Backdrop:** Built dialogs currently use black at 40% opacity; the design-system file has no backdrop token. This static reference uses the existing Sidebar color at 48% alpha to avoid introducing an unapproved palette color.
12. **No-access messaging:** Pages redirect an unauthorized User to `/user-dashboard`; no redirect message is shown.

## 8. Decisions for product/design review

- Approve or revise the proposed destructive/error/backdrop tokens and contrast values before adding them to the shared design system.
- Confirm whether delete should have a dedicated destructive color or remain the existing secondary-button treatment.
- Confirm whether to add a persistent success status for Customer and Product delete/restore (their API messages are not surfaced today).
- Confirm whether to add a visible **Try again** control to form network/server errors.
- Confirm whether the Customer blocked-delete button should become disabled, matching Product behavior.
- Confirm whether the backdrop should use Sidebar color/48% alpha or another approved treatment.
- Confirm the proposed native date-picker, reusable tabs, and pager patterns.

## Validation note

The requested HTML is self-contained and has no external assets, libraries, or JavaScript. The browser review should confirm each labeled section is present and responsive; compare the result against this message matrix before implementation.
