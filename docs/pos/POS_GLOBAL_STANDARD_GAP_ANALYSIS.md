# POS: Gap Analysis Against Global Retail POS Standards

Date: 2026-12-10
Status: analysis, with build progress in section 0 (code not yet deployed).
Method: read of `apps/api/src/modules/pos`, `returns`, `cash-management`, `apps/web/src/components/pos`, plus keyword searches across the codebase. Items marked *(search only)* were found missing by keyword search and should be confirmed before building.
Benchmark: the features expected of a modern retail POS (Shopify POS, Lightspeed, Square for Retail, Oracle Xstore, LS Retail) and common retail controls (PCI DSS for cards, segregation of duties, full audit trail).

---

## 0. Progress (2026-12-10)

| Gap | Status |
|---|---|
| G1 Sale void | **Built.** `POST /returns/sales/:saleId/void` (permission `returns:update`, reason 5–300 chars, idempotent `clientRequestId`). Full return of the unreturned remainder through the return engine, then `sales.metadata.void` + `SALE_VOID` audit row. Sale keeps status `REFUNDED`. POS bill list shows **Void** to admins. Limits: bills with Demo / reload lines are refused; the cash part is refunded from the voiding user's open drawer (same as returns). No migration. |
| G2 Discount limits | **Built, off by default.** `settings.pos.discountPolicy` (`enabled`, `cashierMaxPercent`, `managerMaxPercent`, `reasonRequired`) enforced in `createSale`; optional `discountReason` stored in `sales.metadata`. Nothing changes until a shop turns it on. Settings screen: **Settings → POS controls**. When `reasonRequired` is on, the POS asks for a reason at checkout for any manual discount. |
| G4 Blind close | **Built, on by default** (`settings.pos.blindCashCount`, set `false` to turn off). `BlindCashCountInterceptor` on the whole `/cash` controller and `/pos/summary`, `/pos/shift-summary`, `/pos/day-end` replaces drawer figures (expected cash, cash sales / expenses / refunds, variances, differences, amount to clear; on `handover-preview` and `counters/cash` also the wallet `amount` / counter `total`) with `null` and marks the body `blindCount: true`, for anyone whose role is not Tenant / Super Admin, Branch Manager or Accountant (the PIN-unlocked cashier decides). PDF / CSV reports are refused to them. The close variance and manager approval on the server are unchanged. POS close, counter handover (count forced), counter list, sales report panel, transfer modal and the printed day-end report handle the hidden figures. The day-end report is refused to blinded users while any shift it covers is still open (it only becomes available once the count is submitted). **Known gap:** back-office cash pages show hidden figures as 0. |
| G3 No-sale | **Built.** POS sidebar **No sale (open drawer)** asks for a reason (3–200 chars), calls `POST /pos/no-sale` (permission `sales:create`, 20/min), which needs the cashier's own open shift and writes a `NO_SALE` audit row (cashier, branch, counter, terminal, reason, number within the shift). A "*** NO SALE ***" slip then prints on the receipt printer, whose driver opens the drawer as on a cash sale (logged as print type `TEST`, invoice `NO-SALE`, to avoid a schema migration). No money moves, so no cash movement. |
| Cashier switch | **Built.** Switching (button, shortcut, idle lock) now parks a non-empty cart as a held bill under the cashier who owns it before the token is cleared (if parking fails, the till is not locked), so the next cashier never inherits the bill. Idle auto-lock: `settings.pos.autoLockMinutes` (default 10, 0 = off), only on PIN tills with an empty cart and no checkout running. Every PIN sign-in (`POS_SIGN_IN`) and sign-out (`POS_SIGN_OUT`, reason switch / idle / close, new `POST /pos/pin/lock`) is an audit row with terminal, branch and counter. Settings `autoLockMinutes`, `blindCashCount`, `discountPolicy` are readable and saveable through `/tenants/pos-settings` (Settings → POS controls). On lock the unlock token is revoked server-side (SHA-256 of the token in Redis, in-memory fallback, until the token's own expiry); a global `PosUnlockRevocationGuard` answers 403 `POS_CASHIER_SIGNED_OUT` to a revoked token (not 401, which would sign the terminal out), and the POS then asks for a PIN again. |
| Receipt reprint | **Built.** Reprints carry "*** DUPLICATE COPY ***" with the reprint time; `POST /pos/sales/:id/reprint` writes a `RECEIPT_REPRINT` audit row with the copy number. |
| POS look and speed | **Started.** New default layout **Express** (shops that saved a layout keep it): Classic geometry with a flat neutral palette (`posExpressCssVars`: graphite / light grey, no navy tint, gradients become solid), small radii, no shadows / blur / press animations, tabular figures. All layouts: the cash keypad's fixed 500 / 1000 / 2000 / 5000 keys are now **Exact + the next notes above the bill** (`lib/pos-cash-tender.ts`, Ctrl+1 exact, Ctrl+2–4 notes). Cash received must still be entered (one tap on Exact). Next: review on a real till with screenshots and refine the cart and product grid. |
| Price check | **Built.** POS sidebar **Price check**: scan or type a barcode / SKU, `GET /pos/price-check/:code` shows price, MRP and stock per branch (never cost), nothing added to the cart. |

## 1. What is already at standard

| Area | What exists | Where |
|---|---|---|
| Checkout safety | Idempotent checkout (`clientRequestId` + fingerprint), checkout latch against double clicks | `pos-idempotency.helper.ts`, `pos-overlay.tsx` |
| Server price authority | Catalogue prices and cost come from the server; above-MRP / below-cost recorded as overrides | `pos-price-guard.helper.ts`, `pos-price-override.helper.ts` |
| Split / multi-tender payment | Cash, card, QR, bank, cheque, wallet, credit account, gift voucher, partial payment | `pos-payment-lines.helper.ts`, `pos-payment-panel.tsx` |
| Returns and exchanges | Row lock, cumulative quantity check, refund to original tender, stock and journal reversal, idempotent | `returns` module |
| Held bills | Hold / recall with stock and price refresh | `pos-hold.helper.ts` |
| Shifts and cash | Shift gate, cash in, fund transfer, cash close, day-end, shift summary | `pos-shift-gate.tsx`, `pos-cash-close.tsx`, `cash-management` |
| Operator switching | Per-cashier PIN unlock with lockout and throttling | `pos-pin.helper.ts`, `PinLockoutService` |
| Customers and loyalty | Customer lookup, tiers, loyalty points, wallet, credit limit | `pos-customer-account.helper.ts`, `pricing.helper.ts` |
| Promotions | Coupons, promotions, clearance / markdown campaigns | `promotions` module, `pos-promotions-panel.tsx` |
| Grocery specifics | Scale barcodes (price / weight mode), weighed items | `pos-scale-barcode.helper.ts` |
| Extras | Gift vouchers, mobile reload / recharge cards, warranty, quick GRN, quick expense, customer display, keyboard shortcuts, receipt reprint, WhatsApp bill | `components/pos/*` |
| Accounting | Every sale and return posts through the transactional outbox | `accounting-outbox.service.ts` |

The core sale path is in good shape. The gaps are mostly **controls, resilience and the less frequent flows**.

## 2. Gaps

Priority: **P0** = money or data risk, fix first. **P1** = expected by any modern POS. **P2** = competitive / nice to have.

### P0: controls and money risk

| # | Gap | Global standard | Today | Risk |
|---|---|---|---|---|
| G1 | **No sale void** | Void / cancel a completed bill with reason, permission and audit; reverses stock, payment and ledger | No endpoint. `SaleStatus.CANCELLED` exists but nothing sets it. Design ready in `SALE_VOID_IMPLEMENTATION.md` | Mistaken bills are fixed with ad-hoc returns, or not at all |
| G2 | **No discount limits on the server** | Per-role discount limits, reason codes, manager override recorded | Any discount up to 100% accepted; the 10% rule exists only in the web app and is switched off. Plan: `DISCOUNT_FLOW_PLAN.md` | Unlimited discounts, no reason, no approver |
| G3 | **No "no-sale" drawer control** *(search only)* | Opening the drawer without a sale needs a reason and is logged | Drawer opens only through the print server on cash sales; no logged no-sale action | Cash taken without a record cannot be detected |
| G4 | **Cash close not blind** *(to confirm)* | Cashier counts first, the system shows the expected amount only after (blind close) | The close screen works with the expected cash; no blind-count setting found | Cashier can match the count to the expected figure |
| G5 | **Card payments not integrated** | Amount sent to the card terminal; approval code saved on the sale; no manual entry of card data | Cashier types the card amount and the last 4 digits by hand | Card sales recorded that never went through; reconciliation by hand |
| G6 | **VAT base on bill discounts** | Discounts reduce the taxable amount on a VAT invoice | Bill discounts are taken off after tax; tax report uses a different base | VAT return may not match sales; needs accountant (see `DISCOUNT_FLOW_PLAN.md` G7) |

### P1: expected by any modern POS

| # | Gap | Global standard | Today |
|---|---|---|---|
| G7 | **No offline mode** *(search only)* | POS keeps selling when the internet drops; sales queue locally and sync later with idempotency | Browser app needs the API for every sale; no service worker or local queue found |
| G8 | **Paid-out and cash drop not standard** | Paid-out (petty cash from drawer, with reason), cash drop / pickup to the safe during the shift, both on the X/Z report | Quick expense and fund transfer exist; confirm they appear on the shift report as paid-out / drop |
| G9 | **No X-report / Z-report naming and lock** | X = mid-shift read, no reset; Z = end of day, numbered, cannot be reopened | Shift summary and day-end exist; check that the day-end is numbered and immutable once closed |
| G10 | **Digital receipt only by WhatsApp** | Print, email, SMS or no receipt, chosen at checkout | Print and WhatsApp; no email or SMS option *(search only)* |
| G11 | **Return without receipt** | Lookup by customer / card / date; limits and manager approval for no-receipt returns | Returns start from a sale; no receiptless flow *(search only)* |
| G12 | **Price check / stock check at other branches** | Scan an item to see price and stock, also at other branches, without adding to the cart | Not found as a POS action *(search only)* |
| G13 | **Tax-inclusive prices** | Shelf price includes VAT (normal in Sri Lanka and most of the world) and the receipt shows the VAT part | Prices are tax-exclusive; tax added per line *(search only, confirm with accountant)* |
| G14 | **Receipt print retry** | Failed prints queue and retry; reprint marked "COPY" | Dispatch and logs exist; no retry queue (see `POS_COMPLETION_SPEC.md` #17); confirm reprints are marked as copies |
| G15 | **Negative stock per shop type** | Grocery / perishables usually blocked; clothing allowed with warning | One tenant-wide flag, default ON (`POS_COMPLETION_SPEC.md` #16) |

### P2: competitive features

| # | Gap | Notes |
|---|---|---|
| G16 | Layaway / lay-by (deposit now, collect later) | Common in clothing; not present *(search only)* |
| G17 | Special orders / back orders from the POS | Not present (`POS_COMPLETION_SPEC.md` #8–10) |
| G18 | Branch price lists / price groups (wholesale, member) | Single selling price per variant plus price options |
| G19 | Training mode (sales that do not post to stock or ledger) | Not present *(search only)* |
| G20 | Age-restricted items (alcohol, tobacco) prompt | Not present; needed only for some grocery shops |
| G21 | Multi-currency cash (USD for tourists) | Currency fields exist elsewhere; not at the POS tender *(confirm)* |
| G22 | Performance targets | Not measured. Standard: scan-to-line under 300 ms, checkout under 2 s |

### Engineering items that affect all of the above

| # | Item | Why it matters |
|---|---|---|
| E1 | `pos.module.ts` is about 3,600 lines (DTOs, service and controller in one file); `pos-overlay.tsx` is over 6,000 lines | Every POS change is risky and slow to review. Split by flow (sale, hold, returns, cash, PIN, vouchers, reload) before adding large features. |
| E2 | Role checks by role type in code (`CASHIER`, `BRANCH_MANAGER`) next to the permission system | Custom roles break (the Demo Product bug fixed in `46458f8`). New POS controls should use permissions (`sales:void`, `sales:discount`, `cash:no_sale`), not role types. |
| E3 | Money stored as Float | Rounding drift in totals and ledger; long-term move to Decimal (see master plan). |
| E4 | No end-to-end POS test on a real browser in CI | Regressions like the Demo Product one reach the shop first. |

## 3. Recommended order

| Step | Work | Depends on | Migration |
|---|---|---|---|
| 1 | Permissions for POS controls: `sales:void`, `sales:discount`, `sales:discount_approve`, `cash:no_sale` (granted to existing roles so nobody loses access) | E2 | Seed / catalogue only |
| 2 | Sale void (G1), design in `SALE_VOID_IMPLEMENTATION.md` | 1 | Yes: `sale_voids` table, additive |
| 3 | Discount policy on the server (G2), steps 1–3 of `DISCOUNT_FLOW_PLAN.md`, approval off by default | 1 | No |
| 4 | No-sale with reason, blind close setting, paid-out / drop on the shift report (G3, G4, G8, G9) | 1 | Maybe: cash movement type |
| 5 | Split `pos.module.ts` into files per flow without behaviour change (E1) | – | No |
| 6 | Receipt print retry, reprint marked COPY, email receipt (G10, G14) | – | No |
| 7 | Negative stock default per shop type (G15) | – | No |
| 8 | Return without receipt, price / stock check (G11, G12) | 1 | No |
| 9 | Offline mode (G7): local queue in the browser, sync with the existing idempotent checkout | 5 | No |
| 10 | Card terminal integration (G5) with a chosen Sri Lankan acquirer | Owner choice | Maybe |
| 11 | VAT-inclusive pricing and discount tax base (G6, G13) | Accountant sign-off | Maybe |
| 12 | P2 items by demand | – | Varies |

Steps 1–4 close the money-control gaps and can ship in about two to three weeks of focused work. Offline mode and card integration are the largest items.

## 4. Decisions needed from the owner

1. Who may void a bill, and until when (same shift, same day, any time before period close)?
2. Discount limits per role and whether approval is turned on (see `DISCOUNT_FLOW_PLAN.md` section 5).
3. Blind cash close: on for all branches?
4. Card terminal: which bank or acquirer do the shops use?
5. Prices with VAT included or excluded? (accountant)
6. Is offline selling needed (how often does the shop internet fail)?
7. Which P2 features matter for the shops you sell to (layaway for clothing, age check for grocery)?
