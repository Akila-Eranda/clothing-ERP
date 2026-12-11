import {
  canVoidAcrossBranches,
  existingVoid,
  SaleVoidError,
  voidReasonError,
  voidApprovalGiven,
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
      .toEqual({ items: [{ variantId: 'a', quantity: 3 }, { variantId: 'b', quantity: 1 }], hasBillOnly: false });
  });

  it('only returns the remainder of a partly returned bill', () => {
    expect(voidReturnItems([{ variantId: 'a', quantity: 3 }, { variantId: 'b', quantity: 1 }], [{ variantId: 'a', quantity: 2 }, { variantId: 'b', quantity: 1 }]))
      .toEqual({ items: [{ variantId: 'a', quantity: 1 }], hasBillOnly: false });
  });

  it('keeps bill-only (Demo) lines out of the return lines and flags them', () => {
    expect(voidReturnItems([{ variantId: 'a', quantity: 1 }, { variantId: null, quantity: 2 }], []))
      .toEqual({ items: [{ variantId: 'a', quantity: 1 }], hasBillOnly: true });
  });

  it('a bill of only Demo lines can still be voided; once refunded there is nothing left', () => {
    expect(voidReturnItems([{ variantId: null, quantity: 1 }], [])).toEqual({ items: [], hasBillOnly: true });
    expect(() => voidReturnItems([{ variantId: null, quantity: 1 }], [], true)).toThrow(SaleVoidError);
  });

  it('refuses a bill with nothing left', () => {
    expect(() => voidReturnItems([{ variantId: 'a', quantity: 1 }], [{ variantId: 'a', quantity: 1 }])).toThrow(SaleVoidError);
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

describe('voidApprovalGiven', () => {
  it('needs a manager approval token whose manager is the recorded authoriser', () => {
    expect(voidApprovalGiven('m1', 'm1')).toBe(true);
    expect(voidApprovalGiven(null, 'm1')).toBe(false); // acting manager alone: no
    expect(voidApprovalGiven('m1', 'c1')).toBe(false); // token manager no longer an active manager
    expect(voidApprovalGiven(null, null)).toBe(false);
  });
});
