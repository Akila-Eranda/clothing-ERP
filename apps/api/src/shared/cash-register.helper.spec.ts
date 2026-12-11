import { PaymentMethod } from '@prisma/client';
import { netCashFromSalePayments } from './cash-register.helper';

describe('netCashFromSalePayments', () => {
  const cash = [{ method: PaymentMethod.CASH, amount: 200 }];

  it('keeps saved change in the till instead of treating it as cash returned', () => {
    expect(netCashFromSalePayments(cash, 71, 71)).toBe(200);
  });

  it('subtracts only the cash change actually handed back', () => {
    expect(netCashFromSalePayments(cash, 71, 20)).toBe(149);
  });

  it('preserves the existing cash calculation when no change is saved', () => {
    expect(netCashFromSalePayments(cash, 71)).toBe(129);
  });
});

describe('allocateRefundAcrossWallets (refund from a shared counter drawer)', () => {
  const { allocateRefundAcrossWallets } = require('./cash-register.helper');
  it('pays from the till cashier wallet when it holds enough', () => {
    expect(allocateRefundAcrossWallets(300, [{ id: 'b', available: 500 }, { id: 'a', available: 900 }])).toEqual([{ walletId: 'b', amount: 300 }]);
  });
  it('draws the rest from the other wallet on the same drawer', () => {
    expect(allocateRefundAcrossWallets(300, [{ id: 'b', available: 100 }, { id: 'a', available: 900 }]))
      .toEqual([{ walletId: 'b', amount: 100 }, { walletId: 'a', amount: 200 }]);
  });
  it('never takes a wallet below zero and refuses when the drawer is short', () => {
    expect(allocateRefundAcrossWallets(300, [{ id: 'b', available: -50 }, { id: 'a', available: 250 }])).toBeNull();
    expect(allocateRefundAcrossWallets(0.1 + 0.2, [{ id: 'b', available: 0.3 }])).toEqual([{ walletId: 'b', amount: 0.3 }]);
  });
});
