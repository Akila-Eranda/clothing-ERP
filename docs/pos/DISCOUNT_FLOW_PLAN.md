# POS Register Discount Flow: Plan

Status: PLAN ONLY. No code has been changed for this plan.
Date: 2026-12-10
Scope: discounts given at the POS register (line, bill, coupon/promotion, customer tier, loyalty), the approval of large discounts, and how discounts are recorded, reported and posted.

---

## 1. How it works today (from the code)

| Discount kind | Where it is entered | Server check today | Stored on the sale |
|---|---|---|---|
| Line discount (FIXED or PERCENTAGE per item) | Cart line | Below-cost check exists (`pos-price-guard.helper.ts`), but per the owner decision it is recorded as an override, not blocked | `sale_items.discount`, `discountType` |
| Bill (manual) discount | Cart totals footer | Cap only: it cannot exceed the bill (`pos-bill-discount.helper.ts`) | Part of `sales.discountAmount`; `metadata.manualDiscountApprovedBy` = the cashier |
| Coupon / promotion | Promotions panel, coupon code | `computePromotionDiscount` (min order, max discount, usage limit) | `couponCode`, `couponDiscount` |
| Customer tier discount | Automatic when a customer is attached | `tierDiscountAmount` | `metadata.tierDiscount` |
| Loyalty points | Payment step | Limited to the points the customer has | `pointsRedeemed`, `loyaltyDiscount` |

Calculation order (`pricing.helper.ts` `calculateCartTotals`):

1. Line total = unit price x qty, minus the line discount, gives the taxable amount.
2. Tax is calculated per line on that amount.
3. Order discounts (manual + coupon + tier) are taken off **subtotal + tax**.
4. Round-off to the whole rupee.
5. Loyalty is taken off last, giving the amount due.

Approval today:

- Owner decision recorded in code: **no manager approval for POS discounts** (`pos.module.ts:396`, `pos-overlay.tsx:780`, `needsApproval = false`).
- A full approval path still exists but is switched off: the UI threshold is 10% (`DISCOUNT_APPROVAL_THRESHOLD_PCT`, web only), `POST /workflows/discount-request`, a `discount_request` workflow with one step (BRANCH_MANAGER), and the POS polls the request status.

## 2. Gaps found

| # | Gap | Risk |
|---|---|---|
| G1 | The approval threshold lives only in the web app. The server accepts any discount up to 100% of the bill. | A modified client or a direct API call skips any rule. |
| G2 | An approved discount request is not linked to the sale. The sale does not carry the approval id, and the server does not check that the amount matches what was approved or that the approval is used only once. | One approval could cover many bills, or a larger amount. |
| G3 | No discount reason is captured for manual line or bill discounts. | Discounts cannot be explained in an audit. |
| G4 | There is no dedicated permission such as `sales:discount`. Any user who can create a sale can discount. | Cannot stop a trainee or helper from giving discounts. |
| G5 | There is no limit on line discounts apart from the below-cost record. | 100% line discount is possible without a trace other than the line value. |
| G6 | `manualDiscountApprovedBy` stores the cashier, so it does not show who approved. | Misleading audit field. |
| G7 | Bill discounts are taken off the **tax-inclusive** total, so the VAT on the bill is calculated before the discount. `tax.service.ts` reports taxable sales as `subtotal − discountAmount`, which may not match the stored `taxAmount`. | VAT return may differ from the sale records. Needs the accountant's rule. |
| G8 | Reconciliation marks "discount = journal" as not checked, pending a decision on how discounts are shown in the SALE journal (gross revenue + contra account 4300 Sales Discounts, or net revenue). | Discount totals in the ledger cannot be reconciled. |
| G9 | No report of discounts per cashier, per branch, per reason. | Owner cannot see who gives how much. |

## 3. Target flow

```
Cashier enters discount (line or bill, % or LKR)
        |
        v
Server-side discount policy check  (same helper used by the UI preview and by sale creation)
        |
        +-- within the cashier's limit ----------------> apply, reason required above a small amount
        |
        +-- above the limit, user is manager/admin ----> apply, record "self-approved by role"
        |
        +-- above the limit, user is a cashier
                 |
                 +-- Option A: manager PIN at the register (fast, recommended)
                 |       manager enters POS PIN -> server returns a one-time discount token
                 |
                 +-- Option B: workflow request (remote manager)
                         POST /workflows/discount-request -> manager approves -> one-time token
        |
        v
Sale is created with the token -> server checks token: same tenant, branch, cashier,
amount <= approved, not expired, not used -> marks token used in the same transaction
        |
        v
Sale stores: discount reason, approver id, approval method (NONE / ROLE / PIN / WORKFLOW), token id
        |
        v
Accounting outbox -> SALE journal (rule decided in section 5) -> discount report
```

## 4. Discount policy (settings per tenant, editable by admin)

Proposed setting `pos.discountPolicy`:

| Setting | Proposed default | Notes |
|---|---|---|
| `approvalEnabled` | `false` | Keeps today's owner decision until the owner switches it on. |
| `cashierMaxPercent` | 10 | Matches the current UI threshold. Applies to the whole bill: line + bill discounts together, as % of the gross bill. |
| `cashierMaxAmount` | none | Optional LKR cap per bill. |
| `reasonRequiredAbovePercent` | 0 | Reason required for every manual discount. Reasons come from a fixed list plus "Other". |
| `managerMaxPercent` | 100 | BRANCH_MANAGER limit; above this only TENANT_ADMIN. |
| `allowBelowCost` | `true` | `false` would block below-cost net prices unless approved. |
| `approvalTokenMinutes` | 10 | How long an approval can be used. |
| `combineCouponWithManual` | `true` | Whether a manual discount may be added on top of a coupon or promotion. |

Coupon, promotion, tier and loyalty discounts are rule-based and are **not** counted against the cashier limit. Only manual (line + bill) discounts are.

## 5. Decisions needed from the owner / accountant

1. Switch approval on? If yes, what is the cashier limit (10% as in the UI?) and an LKR cap?
2. Approval method at the register: manager PIN, workflow request, or both?
3. Is a reason mandatory for every manual discount, or only above a limit? Which reason list?
4. Should a new permission `sales:discount` be added and given to the Cashier role by default? (Keeps current behaviour for existing roles.)
5. VAT: should the bill discount reduce the VAT base (discount before tax), as is usual for VAT invoices in Sri Lanka, or stay as today (after tax)? This changes the totals of new bills, so it needs the accountant.
6. SALE journal: post revenue gross with discounts in 4300 Sales Discounts, or post net revenue?
7. Below-cost sales: keep allowed and recorded, or require approval?

## 6. Implementation steps (after the decisions)

| Step | Work | Files | Migration |
|---|---|---|---|
| 1 | Pure helper `pos-discount-policy.helper.ts`: given cart, roles and policy, returns allowed / needs approval / rejected, with the reason. Unit tests. | `apps/api/src/modules/pos/` | No |
| 2 | Tenant setting `pos.discountPolicy` with defaults above; read in `createSale`. Default keeps today's behaviour. | tenants settings | No (JSON setting) |
| 3 | Add `discountReason` and `discountApproval` to the sale DTO; store reason, approver, method and token in `sales.metadata` and on lines. Fix `manualDiscountApprovedBy` to hold the real approver. | `pos.module.ts` | No |
| 4 | Approval token table `pos_discount_approvals` (tenant, branch, cashier, max amount, method, approver, expiresAt, usedAt, saleId UNIQUE). Consumed with a conditional update inside the sale transaction. | schema + migration | **Yes**: new table only, additive |
| 5 | Manager PIN endpoint `POST /pos/discount-approval/pin` (reuses POS PIN hashing and lockout; throttled). Workflow approval creates the same token. | `pos.module.ts`, `workflow` | No |
| 6 | Permission `sales:discount` (+ `sales:discount_approve`), added to the catalogue and default roles so no existing user loses access. | `default-system-roles.ts`, permission catalogue | Seed only |
| 7 | Web: replace `needsApproval = false` with the server policy (preview endpoint), manager PIN dialog, reason picker; keep the workflow polling path. | `pos-overlay.tsx`, `pos-cart-totals-footer.tsx` | No |
| 8 | Discount report: per cashier, branch, day, reason, approver; manual vs coupon vs tier vs loyalty. | `reports` module + web page | No |
| 9 | VAT base and journal rule as decided in section 5 (only after accountant sign-off; affects new sales only, no change to posted journals). | `pricing.helper.ts`, accounting posting | No |
| 10 | Returns: refund uses the discounted line price (check `returns-pricing.helper.ts` prorates bill discounts correctly against the new rules). | returns | No |

Order: 1 → 2 → 3 → 6 → 4 → 5 → 7 → 8, then 9 and 10 after sign-off. Steps 1–3 and 6 can ship with approval still off, so nothing changes for cashiers until the owner turns it on.

## 7. Tests to add

- Policy helper: below limit, at limit, above limit for cashier / manager / admin; line + bill combined; coupon not counted; percentage and fixed.
- Server rejects a direct API sale above the limit without a token (G1).
- Token: wrong branch, wrong cashier, expired, amount larger than approved, used twice (second sale refused), concurrent use (only one wins).
- Reason required when the policy says so.
- Existing tests stay green: `pos-bill-discount`, price override, pricing helper, returns pricing.
- Route authorization coverage spec includes the new endpoints.

## 8. Rollout

1. Deploy steps 1–3 and 6 with `approvalEnabled = false`: no visible change; reasons start being recorded once the UI step ships.
2. Turn on for one branch, watch the discount report and cashier feedback for a week.
3. Turn on for all branches.
4. Rollback: set `approvalEnabled = false`. The token table stays; nothing else depends on it.
