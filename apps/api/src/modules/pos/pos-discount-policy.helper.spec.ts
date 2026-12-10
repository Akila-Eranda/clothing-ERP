import {
  DEFAULT_DISCOUNT_POLICY,
  manualDiscountRejection,
  maxManualDiscountPercent,
  resolveDiscountPolicy,
} from './pos-discount-policy.helper';

const on = { enabled: true, cashierMaxPercent: 10, managerMaxPercent: 25, reasonRequired: false };

describe('resolveDiscountPolicy', () => {
  it('is off by default (current owner decision: no discount limits)', () => {
    expect(resolveDiscountPolicy(undefined)).toEqual(DEFAULT_DISCOUNT_POLICY);
    expect(resolveDiscountPolicy({ pos: {} })).toEqual(DEFAULT_DISCOUNT_POLICY);
    expect(DEFAULT_DISCOUNT_POLICY.enabled).toBe(false);
  });

  it('reads the shop setting and ignores invalid numbers', () => {
    expect(resolveDiscountPolicy({ pos: { discountPolicy: { enabled: true, cashierMaxPercent: 5, managerMaxPercent: '30', reasonRequired: true } } }))
      .toEqual({ enabled: true, cashierMaxPercent: 5, managerMaxPercent: 30, reasonRequired: true });
    expect(resolveDiscountPolicy({ pos: { discountPolicy: { enabled: 'yes', cashierMaxPercent: 150, managerMaxPercent: -1 } } }))
      .toEqual(DEFAULT_DISCOUNT_POLICY);
  });
});

describe('maxManualDiscountPercent', () => {
  it('admins unlimited, managers their limit, everyone else the cashier limit', () => {
    expect(maxManualDiscountPercent(['TENANT_ADMIN'], on)).toBe(100);
    expect(maxManualDiscountPercent(['BRANCH_MANAGER'], on)).toBe(25);
    expect(maxManualDiscountPercent(['CASHIER'], on)).toBe(10);
    expect(maxManualDiscountPercent(['CUSTOM'], on)).toBe(10);
    expect(maxManualDiscountPercent(['CASHIER', 'BRANCH_MANAGER'], on)).toBe(25);
  });
});

describe('manualDiscountRejection', () => {
  const base = { grossAmount: 1000, lineDiscountTotal: 0, billDiscount: 0, roles: ['CASHIER'] };

  it('never blocks while the policy is off', () => {
    expect(manualDiscountRejection({ ...base, billDiscount: 1000 }, DEFAULT_DISCOUNT_POLICY)).toBeNull();
  });

  it('allows up to the limit and refuses above it, line and bill discounts together', () => {
    expect(manualDiscountRejection({ ...base, billDiscount: 100 }, on)).toBeNull();
    expect(manualDiscountRejection({ ...base, lineDiscountTotal: 60, billDiscount: 50 }, on)).toMatch(/11\.0% is above your limit of 10%/);
  });

  it('lets a manager and an admin go further', () => {
    expect(manualDiscountRejection({ ...base, billDiscount: 200, roles: ['BRANCH_MANAGER'] }, on)).toBeNull();
    expect(manualDiscountRejection({ ...base, billDiscount: 300, roles: ['BRANCH_MANAGER'] }, on)).toMatch(/limit of 25%/);
    expect(manualDiscountRejection({ ...base, billDiscount: 900, roles: ['TENANT_ADMIN'] }, on)).toBeNull();
  });

  it('requires a reason when the shop asks for one', () => {
    const withReason = { ...on, reasonRequired: true };
    expect(manualDiscountRejection({ ...base, billDiscount: 50 }, withReason)).toMatch(/reason/);
    expect(manualDiscountRejection({ ...base, billDiscount: 50, reason: 'Regular customer' }, withReason)).toBeNull();
    expect(manualDiscountRejection({ ...base }, withReason)).toBeNull();
  });

  it('treats a discount on a zero-value bill as 100%', () => {
    expect(manualDiscountRejection({ ...base, grossAmount: 0, billDiscount: 1 }, on)).toMatch(/100\.0%/);
  });
});
