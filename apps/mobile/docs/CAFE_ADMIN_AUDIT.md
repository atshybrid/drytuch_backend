# Gumasta Cafe — Mobile / Web / Backend audit (manager expansion)

**Date:** 2026-03-18  
**Rule:** Bottom tabs max 2; More = business control center for manager.

## EXISTING — Backend (`/api/v1/cafe/*`)

| Area | API | Permission (typical) |
|------|-----|----------------------|
| Auth | POST `auth/login` | public |
| Dashboard | GET `dashboard` | cafe.read |
| Settings | GET/PUT `settings` | read / cafe.manage |
| Menu | GET `menu`, GET `menu/manage`, POST categories, PUT `menu/categories/:id`, POST/PUT items | manage for write |
| Tables | GET/POST `tables` | billing / manage |
| Orders/POS | orders, kot, settle, print | cafe.billing |
| KOT | GET/PUT `kots` | cafe.read |
| Passes | plans, assign, lookup, OTP, share, list, update | passes / billing |
| Customers | GET/POST, lookup | billing |
| Delivery | locations, queue, status | billing |
| Team | roles, users, invite | identity.* / cafe.manage nav |
| Inventory | materials CRUD, movements (`PURCHASE`/`CONSUMPTION`/`ADJUSTMENT`/`OPENING`; no `WASTAGE` type — use CONSUMPTION + notes), `?includeInactive=true` (manage) | cafe.inventory |
| Staff HRM | staff CRUD, attendance, payroll runs | cafe.staff |
| Reports | kitchen-day, analytics, profit-loss, insights, bills | cafe.read |
| GST | accounting/gst/summary | accounting.gstr1.read |
| TV slides | CRUD | cafe.manage |
| Cash / finance | GET `cash/pending-counts`, PUT `cash/sessions`, handover preview/submit/list/approve, deposits CRUD workflow, expenses CRUD/submit/approve | cafe.cash.* / cafe.expense.* |

**Prisma cafe schema:** purchases (Phase 9); cash/expenses (Phase 11): `CafeCashSession`, `CafeCashHandover`, `CafeBankDeposit`, `CafeExpense`. Still missing: `CafeDocument`, `CafeShift`, `CafeLeave`, `CafeAuditLog`.

## EXISTING — Web (`apps/web` cafe)

| Page | Mobile equivalent |
|------|-------------------|
| `/cafe` dashboard | Desk (partial) |
| `/cafe/counter` | Bill + Pass checkout |
| `/cafe/menu` | **Hub added** (menu admin) |
| `/cafe/inventory` | Raw use + **inventory hub** |
| `/cafe/passes` | Pass sale + **passes list hub** |
| `/cafe/customers` | **Customers hub** |
| `/cafe/staff` | Staff screen |
| `/cafe/team` | Team screen |
| `/cafe/reports` | Today + **bills hub** |
| `/cafe/settings` | Brand settings |
| `/cafe/kitchen` | Kitchen tab / More |
| tables, delivery, accounting, tv | Not on mobile yet |

## EXISTING — Mobile screens

| Screen | Roles |
|--------|-------|
| CafeHomeScreen | Desk — biller/manager |
| CafeSalesScreen | Bill |
| CafeKitchenScreen | Kitchen / More |
| CafeRawStockScreen | Kitchen / More |
| CafePassCheckoutScreen | Bill flow |
| CafePassSaleScreen | More |
| CafeMorningScreen | More |
| CafeStaffScreen | More |
| CafeTeamScreen | More |
| CafeBusinessSettingsScreen | More |
| CafePrinterSettingsScreen | More |
| CafeMoreScreen | All |

## MISSING — Requires new backend (do not fake on mobile)

- Employee documents, shifts, leave workflows (cafe-specific)
- Employee documents, shifts, leave workflows
- Approval center, audit log API
- Full document center
- Variants/add-ons/combos on menu (schema limited)

## Phase plan (implementation order)

1. ✅ Audit (this doc) + sectioned More menu  
2. Manager hubs wired to real APIs (menu, inventory, passes, customers, bills)  
3. Desk dashboard quick actions  
4. ✅ Menu admin mobile — categories (create/edit/active/reorder), items (list/search/filter/create/edit/price/availability) via `menu/manage`  
5. ✅ Inventory admin mobile — list/low/out, material detail, create/edit, purchase/consumption/wastage/adjust-up, movement history (`includeInactive` for `cafe.manage`)  
6. ✅ Staff/HR hub — employees, attendance, payroll runs (draft → approve → paid)  
7. ✅ Customers detail, passes admin (incl. expired), bills range/search/detail  
8. ✅ Manager desk — today cash/UPI/passes, low stock & draft payroll alerts, quick actions  
9. ✅ Cafe purchases backend — suppliers, PO workflow, receiving → stock (`cafe.purchase.*`)  
10. ✅ Purchase mobile — hub, suppliers, PO draft→approve→receive→invoice/payment  
11. ✅ Cash & expenses — backend (`cafe-cash.service`) + mobile finance hub (handover, deposits, expenses), desk pending counts & quick actions  

## RISK

- Financial: only use server totals; no client-side profit beyond existing reports  
- Permissions: hide UI + backend `RequirePermissions`  
- Do not remove 2-tab navigation or working POS/pass/KOT flows  
