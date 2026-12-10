import { blindResponse, isBlindCountExempt, isOpenShiftDayEndReport, redactDrawerFigures, resolveBlindCashCount, routeDrawerKeys } from './blind-cash-count.helper';

describe('resolveBlindCashCount', () => {
  it('is on unless the shop turns it off', () => {
    expect(resolveBlindCashCount(undefined)).toBe(true);
    expect(resolveBlindCashCount({ pos: {} })).toBe(true);
    expect(resolveBlindCashCount({ pos: { blindCashCount: true } })).toBe(true);
    expect(resolveBlindCashCount({ pos: { blindCashCount: false } })).toBe(false);
  });
});

describe('isBlindCountExempt', () => {
  it('managers, admins and accountants see the figures; cashiers and custom roles do not', () => {
    for (const r of ['SUPER_ADMIN', 'TENANT_ADMIN', 'BRANCH_MANAGER', 'ACCOUNTANT', 'branch_manager']) expect(isBlindCountExempt([r])).toBe(true);
    for (const r of ['CASHIER', 'CUSTOM', 'VIEWER', 'INVENTORY_MANAGER']) expect(isBlindCountExempt([r])).toBe(false);
    expect(isBlindCountExempt([])).toBe(false);
  });
});

describe('redactDrawerFigures', () => {
  it('hides expected amounts, their parts and variances at any depth, keeps everything else', () => {
    const body = {
      id: 'reg1',
      openingCash: 5000,
      status: 'OPEN',
      summary: { expectedCash: 12500, cashSales: 8000, cashExpenses: 500, cashRefunds: 0, salesCount: 12 },
      shifts: [{ cashierName: 'A', expectedClosingCash: 9000, actualClosingCash: 8900, difference: -100 }],
      totals: { variance: -100, totalSales: 20000 },
    };
    expect(redactDrawerFigures(body)).toEqual({
      id: 'reg1',
      openingCash: 5000,
      status: 'OPEN',
      summary: { expectedCash: null, cashSales: null, cashExpenses: null, cashRefunds: null, salesCount: 12 },
      shifts: [{ cashierName: 'A', expectedClosingCash: null, actualClosingCash: 8900, difference: null }],
      totals: { variance: null, totalSales: 20000 },
    });
  });

  it('does not touch a non-number value under a hidden key (e.g. a nested object)', () => {
    expect(redactDrawerFigures({ expected: { label: 'x' } })).toEqual({ expected: { label: 'x' } });
  });

  it('keeps dates and does not change the input', () => {
    const d = new Date('2026-12-10T00:00:00Z');
    const body = { openingTime: d, variance: 5 };
    expect(redactDrawerFigures(body)).toEqual({ openingTime: d, variance: null });
    expect(body.variance).toBe(5);
  });
});

describe('blindResponse', () => {
  it('marks objects and redacts arrays; leaves null and scalars', () => {
    expect(blindResponse({ expectedCash: 1 })).toEqual({ expectedCash: null, blindCount: true });
    expect(blindResponse([{ variance: 2 }])).toEqual([{ variance: null }]);
    expect(blindResponse(null)).toBeNull();
    expect(blindResponse(5)).toBe(5);
  });
});

describe('non-JSON bodies', () => {
  it('leaves buffers and class instances untouched', () => {
    const buf = Buffer.from('pdf');
    expect(redactDrawerFigures(buf)).toBe(buf);
    class File { variance = 5; }
    const f = new File();
    expect(redactDrawerFigures(f)).toBe(f);
  });
});

describe('route-specific drawer fields', () => {
  it('hides the wallet balances of a handover preview, but not amounts elsewhere', () => {
    const preview = { required: true, expectedCash: 4000, wallets: [{ registerId: 'r', cashierName: 'A', amount: 4000 }] };
    expect(blindResponse(preview, routeDrawerKeys('/api/v1/cash/handover-preview?counterId=c1'))).toEqual({
      required: true, expectedCash: null, wallets: [{ registerId: 'r', cashierName: 'A', amount: null }], blindCount: true,
    });
    expect(routeDrawerKeys('/api/v1/cash/active')).toEqual([]);
    expect(blindResponse({ movements: [{ amount: 50 }] }, routeDrawerKeys('/api/v1/cash/active'))).toEqual({ movements: [{ amount: 50 }], blindCount: true });
  });

  it('hides the amount left to clear on wallets', () => {
    expect(redactDrawerFigures({ amountToClear: 900 })).toEqual({ amountToClear: null });
  });
});

describe('isOpenShiftDayEndReport', () => {
  it('flags a day-end report that still covers an open shift', () => {
    expect(isOpenShiftDayEndReport('/api/v1/cash/r1/day-end-report', { shifts: [{ status: 'OPEN' }] })).toBe(true);
    expect(isOpenShiftDayEndReport('/api/v1/cash/day-end-report?date=2026-12-10', { shifts: [{ status: 'CLOSED' }, { status: 'OPEN' }] })).toBe(true);
  });
  it('lets closed-shift reports and other routes through', () => {
    expect(isOpenShiftDayEndReport('/api/v1/cash/r1/day-end-report', { shifts: [{ status: 'CLOSED' }] })).toBe(false);
    expect(isOpenShiftDayEndReport('/api/v1/cash/active', { shifts: [{ status: 'OPEN' }] })).toBe(false);
    expect(isOpenShiftDayEndReport('/api/v1/cash/r1/day-end-report', null)).toBe(false);
  });
});
