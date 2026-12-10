import {
  canVoidAcrossBranches,
  existingVoid,
  SaleVoidError,
  voidReasonError,
  voidReturnItems,
  withVoidRecord,
} from './sale-void.helper';

const record = {
  reason: 'Wrong customer billed',
  voidedBy: 'u1',
  voidedAt: '2026-12-10T10:00:00.000Z',
  returnId: 'r1',
  returnNumber: 'RET-1',
  clientRequestId: 'void-abc12345',
  refundAmount: 100,
};

describe('voidReasonError', () => {
  it('requires a real reason', () => {
    expect(voidReasonError('')).toMatch(/at least 5/);
    expect(voidReasonError('   ab  ')).toMatch(/at least 5/);
    expect(voidReasonError(undefined)).toMatch(/at least 5/);
    expect(voidReasonError('x'.repeat(301))).toMatch(/too long/);
    expect(voidReasonError('Customer cancelled')).toBeNull();
  });
});

describe('voidReturnItems', () => {
  it('returns everything still on the bill, merging repeated lines', () => {
    expect(voidReturnItems([{ variantId: 'a', quantity: 2 }, { variantId: 'b', quantity: 1 }, { variantId: 'a', quantity: 1 }], []))
      .toEqual([{ variantId: 'a', quantity: 3 }, { variantId: 'b', quantity: 1 }]);
  });

  it('only returns the remainder of a partly returned bill', () => {
    expect(voidReturnItems([{ variantId: 'a', quantity: 3 }, { variantId: 'b', quantity: 1 }], [{ variantId: 'a', quantity: 2 }, { variantId: 'b', quantity: 1 }]))
      .toEqual([{ variantId: 'a', quantity: 1 }]);
  });

  it('keeps weighed quantities exact to 3 decimals', () => {
    expect(voidReturnItems([{ variantId: 'w', quantity: 1.25 }], [{ variantId: 'w', quantity: 0.375 }]))
      .toEqual([{ variantId: 'w', quantity: 0.875 }]);
  });

  it('refuses a fully returned bill (a second void cannot refund again)', () => {
    expect(() => voidReturnItems([{ variantId: 'a', quantity: 1 }], [{ variantId: 'a', quantity: 1 }])).toThrow(SaleVoidError);
  });

  it('refuses bills with Demo / bill-only lines instead of silently skipping them', () => {
    expect(() => voidReturnItems([{ variantId: 'a', quantity: 1 }, { variantId: null, quantity: 1 }], [])).toThrow(/Demo/);
  });
});

describe('void record on sale metadata', () => {
  it('reads a stored void and ignores anything malformed', () => {
    expect(existingVoid({ void: record })).toEqual(record);
    expect(existingVoid({ void: { reason: 'x' } })).toBeNull();
    expect(existingVoid(null)).toBeNull();
    expect(existingVoid([])).toBeNull();
  });

  it('keeps the other metadata keys', () => {
    expect(withVoidRecord({ tierDiscount: 5, paymentSummary: 'CASH' }, record)).toEqual({ tierDiscount: 5, paymentSummary: 'CASH', void: record });
    expect(withVoidRecord(null, record)).toEqual({ void: record });
  });
});

describe('canVoidAcrossBranches', () => {
  it('lets only admins void another branch', () => {
    expect(canVoidAcrossBranches(['TENANT_ADMIN'])).toBe(true);
    expect(canVoidAcrossBranches(['SUPER_ADMIN'])).toBe(true);
    expect(canVoidAcrossBranches(['BRANCH_MANAGER', 'CASHIER'])).toBe(false);
  });
});
