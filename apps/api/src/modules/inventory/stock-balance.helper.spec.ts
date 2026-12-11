import { buildBalanceRows, movementBucket, parseDayRange, summarizeBalance } from './stock-balance.helper';

const base = { approximate: false, includeIdle: false };

describe('movementBucket', () => {
  it('maps every movement type to a column', () => {
    expect(movementBucket('PURCHASE')).toBe('received');
    expect(movementBucket('OPENING_STOCK')).toBe('received');
    expect(movementBucket('SALE')).toBe('sold');
    expect(movementBucket('RETURN')).toBe('returned');
    expect(movementBucket('TRANSFER_IN')).toBe('transferIn');
    expect(movementBucket('TRANSFER_OUT')).toBe('transferOut');
    expect(movementBucket('DAMAGE')).toBe('damaged');
    expect(movementBucket('ADJUSTMENT')).toBe('adjusted');
    expect(movementBucket('STOCK_COUNT')).toBe('adjusted');
  });
});

describe('buildBalanceRows', () => {
  it('opening + movements = closing balances', () => {
    // opened with 10, received 20, sold 8 (negative), 1 damaged => 21
    const [r] = buildBalanceRows({
      ...base,
      sums: [
        { variantId: 'a', movementType: 'PURCHASE', qty: 20 },
        { variantId: 'a', movementType: 'SALE', qty: -8 },
        { variantId: 'a', movementType: 'DAMAGE', qty: -1 },
      ],
      firsts: [{ variantId: 'a', quantityBefore: 10 }],
      lasts: [{ variantId: 'a', quantityAfter: 21 }],
      current: new Map([['a', 21]]),
    });
    expect(r).toMatchObject({ opening: 10, received: 20, sold: -8, damaged: -1, closing: 21, status: 'OK', difference: 0 });
  });

  it('a hole in the ledger chain is a GAP', () => {
    const [r] = buildBalanceRows({
      ...base,
      sums: [{ variantId: 'a', movementType: 'SALE', qty: -3 }],
      firsts: [{ variantId: 'a', quantityBefore: 10 }],
      lasts: [{ variantId: 'a', quantityAfter: 5 }], // 10 - 3 = 7, ledger says 5
      current: null,
    });
    expect(r.status).toBe('GAP');
    expect(r.difference).toBe(-2);
  });

  it('stock that differs from where the ledger ended changed outside the ledger', () => {
    const [r] = buildBalanceRows({
      ...base,
      sums: [{ variantId: 'a', movementType: 'SALE', qty: -3 }],
      firsts: [{ variantId: 'a', quantityBefore: 10 }],
      lasts: [{ variantId: 'a', quantityAfter: 7 }],
      current: new Map([['a', 9]]), // shelf says 9, ledger ended on 7
    });
    expect(r.status).toBe('OUTSIDE_LEDGER');
    expect(r.difference).toBe(2);
    expect(r.closing).toBe(9);
  });

  it('a past period closes on the ledger, not on today\'s stock', () => {
    const [r] = buildBalanceRows({
      ...base,
      sums: [{ variantId: 'a', movementType: 'PURCHASE', qty: 5 }],
      firsts: [{ variantId: 'a', quantityBefore: 1 }],
      lasts: [{ variantId: 'a', quantityAfter: 6 }],
      current: null,
    });
    expect(r.closing).toBe(6);
    expect(r.status).toBe('OK');
  });

  it('idle items only appear when asked for, with opening = closing = on hand', () => {
    const current = new Map([['idle', 12]]);
    expect(buildBalanceRows({ ...base, sums: [], firsts: [], lasts: [], current })).toHaveLength(0);
    const rows = buildBalanceRows({ ...base, includeIdle: true, sums: [], firsts: [], lasts: [], current });
    expect(rows[0]).toMatchObject({ variantId: 'idle', opening: 12, closing: 12, moved: false, status: 'OK' });
  });

  it('several warehouses: arithmetic is not checked (approximate)', () => {
    const [r] = buildBalanceRows({
      approximate: true,
      includeIdle: false,
      sums: [{ variantId: 'a', movementType: 'SALE', qty: -3 }],
      firsts: [{ variantId: 'a', quantityBefore: 10 }],
      lasts: [{ variantId: 'a', quantityAfter: 1 }],
      current: null,
    });
    expect(r.status).toBe('OK');
  });

  it('weighed quantities keep three decimals', () => {
    const [r] = buildBalanceRows({
      ...base,
      sums: [{ variantId: 'a', movementType: 'SALE', qty: -0.375 }],
      firsts: [{ variantId: 'a', quantityBefore: 5 }],
      lasts: [{ variantId: 'a', quantityAfter: 4.625 }],
      current: new Map([['a', 4.625]]),
    });
    expect(r.status).toBe('OK');
    expect(r.closing).toBe(4.625);
  });
});

describe('summarizeBalance', () => {
  it('adds the columns and counts what is out of balance', () => {
    const rows = buildBalanceRows({
      ...base,
      sums: [
        { variantId: 'a', movementType: 'PURCHASE', qty: 10 },
        { variantId: 'b', movementType: 'SALE', qty: -2 },
      ],
      firsts: [{ variantId: 'a', quantityBefore: 0 }, { variantId: 'b', quantityBefore: 5 }],
      lasts: [{ variantId: 'a', quantityAfter: 10 }, { variantId: 'b', quantityAfter: 1 }], // b: 5 - 2 = 3 != 1
      current: null,
    });
    const t = summarizeBalance(rows);
    expect(t).toMatchObject({ items: 2, moved: 2, received: 10, sold: -2, outOfBalance: 1 });
  });
});

describe('parseDayRange', () => {
  it('turns inclusive dates into [start, end+1day)', () => {
    const r = parseDayRange('2026-12-01', '2026-12-03')!;
    expect(r.start.getDate()).toBe(1);
    expect(r.endExclusive.getDate()).toBe(4);
  });
  it('refuses bad, reversed or too long ranges', () => {
    expect(parseDayRange('x', '2026-12-03')).toBeNull();
    expect(parseDayRange('2026-12-05', '2026-12-03')).toBeNull();
    expect(parseDayRange('2024-01-01', '2026-12-03')).toBeNull();
  });
});
