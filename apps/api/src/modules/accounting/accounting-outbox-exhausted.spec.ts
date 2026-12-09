import { AccountingOutboxStatus } from '@prisma/client';
import { AccountingOutboxService } from './accounting-outbox.service';

describe('AccountingOutboxService.countExhausted', () => {
  it('logs an alert per tenant for events that used up their retries and returns the total', async () => {
    const groupBy = jest.fn().mockResolvedValue([
      { tenantId: 'tenant-a', _count: { _all: 11 }, _min: { createdAt: new Date('2026-09-01T00:00:00Z') } },
      { tenantId: 'tenant-b', _count: { _all: 2 }, _min: { createdAt: new Date('2026-10-01T00:00:00Z') } },
    ]);
    const service = new AccountingOutboxService({ accountingOutboxEvent: { groupBy } } as never, {} as never);
    const error = jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);

    await expect(service.countExhausted(10)).resolves.toBe(13);

    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: AccountingOutboxStatus.FAILED, attempts: { gte: 10 } } }),
    );
    expect(error).toHaveBeenCalledTimes(2);
    expect(String(error.mock.calls[0][0])).toContain('ACCOUNTING ALERT');
    expect(String(error.mock.calls[0][0])).toContain('tenant-a');
  });

  it('is silent when nothing is stuck', async () => {
    const service = new AccountingOutboxService({ accountingOutboxEvent: { groupBy: jest.fn().mockResolvedValue([]) } } as never, {} as never);
    const error = jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);
    await expect(service.countExhausted()).resolves.toBe(0);
    expect(error).not.toHaveBeenCalled();
  });
});
