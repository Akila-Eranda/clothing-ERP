import { ForbiddenException, StreamableFile } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { BlindCashCountInterceptor } from './blind-cash-count.interceptor';

function run(opts: { roles: string[]; settings?: unknown; body: unknown; pinRoles?: string[] }) {
  const prisma = {
    tenant: { findUnique: jest.fn().mockResolvedValue({ settings: opts.settings ?? {} }) },
    userRole: { findMany: jest.fn().mockResolvedValue((opts.pinRoles ?? []).map((type) => ({ role: { type } }))) },
  };
  const interceptor = new BlindCashCountInterceptor(prisma as never);
  const ctx = {
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1', tenantId: 't1', roles: opts.roles }, headers: {} }) }),
  };
  return { prisma, result: lastValueFrom(interceptor.intercept(ctx as never, { handle: () => of(opts.body) })) };
}

describe('BlindCashCountInterceptor', () => {
  const body = { id: 'r1', openingCash: 1000, summary: { expectedCash: 3000, cashSales: 2000 } };

  it('hides drawer figures from a cashier by default', async () => {
    await expect(run({ roles: ['CASHIER'], body }).result).resolves.toEqual({
      id: 'r1', openingCash: 1000, summary: { expectedCash: null, cashSales: null }, blindCount: true,
    });
  });

  it('shows everything to a manager without reading settings', async () => {
    const { prisma, result } = run({ roles: ['BRANCH_MANAGER'], body });
    await expect(result).resolves.toBe(body);
    expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
  });

  it('shows everything when the shop turned blind counting off', async () => {
    await expect(run({ roles: ['CASHIER'], settings: { pos: { blindCashCount: false } }, body }).result).resolves.toBe(body);
  });

  it('refuses report files to a blinded cashier instead of leaking them', async () => {
    await expect(run({ roles: ['CASHIER'], body: new StreamableFile(Buffer.from('x')) }).result).rejects.toBeInstanceOf(ForbiddenException);
  });
});
