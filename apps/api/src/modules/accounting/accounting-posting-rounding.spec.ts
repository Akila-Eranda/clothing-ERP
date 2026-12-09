import { AccountingPostingService } from './accounting-posting.service';

/**
 * post(): the debit/credit tolerance must match the journal validator (0.009). A wider tolerance left 1-5 cent
 * differences un-adjusted, so journals.create rejected them and the sale stayed FAILED after 10 retries.
 */
describe('AccountingPostingService.post balancing', () => {
  function setup() {
    const create = jest.fn(async (_t: string, _b: string, _u: string, _r: unknown, dto: { glLines: { side: string; amount: number }[] }) => ({
      id: 'j1',
      entryNumber: 'JE-1',
      dto,
    }));
    const prisma = { journalEntry: { findFirst: jest.fn().mockResolvedValue(null) } };
    const service = new AccountingPostingService(prisma as never, { create } as never, undefined as never);
    const post = (lines: { accountId: string; side: 'DEBIT' | 'CREDIT'; amount: number }[]) =>
      (service as any).post('t1', 'b1', 'u1', {
        description: 'test',
        date: '2026-12-01',
        referenceType: 'SALE',
        referenceId: 's1',
        lines,
      });
    const sums = () => {
      const dto = create.mock.calls[0][4];
      const s = (side: string) => Math.round(dto.glLines.filter((l) => l.side === side).reduce((n, l) => n + l.amount, 0) * 100) / 100;
      return { debit: s('DEBIT'), credit: s('CREDIT') };
    };
    return { post, create, sums };
  }

  it.each([0.01, 0.03, 0.05])('balances a %s difference instead of sending an unbalanced journal', async (gap) => {
    const { post, create, sums } = setup();
    const r = await post([
      { accountId: 'cash', side: 'DEBIT', amount: 100 },
      { accountId: 'rev', side: 'CREDIT', amount: Math.round((100 - gap) * 100) / 100 },
    ]);
    expect(r.skipped).toBe(false);
    expect(create).toHaveBeenCalledTimes(1);
    const { debit, credit } = sums();
    expect(Math.abs(debit - credit)).toBeLessThanOrEqual(0.009);
  });

  it('leaves an already balanced journal untouched', async () => {
    const { post, create, sums } = setup();
    await post([
      { accountId: 'cash', side: 'DEBIT', amount: 100 },
      { accountId: 'rev', side: 'CREDIT', amount: 100 },
    ]);
    expect(create).toHaveBeenCalledTimes(1);
    expect(sums()).toEqual({ debit: 100, credit: 100 });
  });

  it('throws (so the outbox event is FAILED, not SKIPPED) when a document is unbalanced by more than 1.00', async () => {
    const { post, create } = setup();
    await expect(
      post([
        { accountId: 'cash', side: 'DEBIT', amount: 100 },
        { accountId: 'rev', side: 'CREDIT', amount: 90 },
      ]),
    ).rejects.toThrow(/Unbalanced SALE\/s1/);
    expect(create).not.toHaveBeenCalled();
  });

  it('does not post twice for the same reference (idempotent)', async () => {
    const create = jest.fn();
    const prisma = { journalEntry: { findFirst: jest.fn().mockResolvedValue({ id: 'j0', entryNumber: 'JE-0' }) } };
    const service = new AccountingPostingService(prisma as never, { create } as never, undefined as never);
    const r = await (service as any).post('t1', 'b1', 'u1', {
      description: 'x', date: '2026-12-01', referenceType: 'SALE', referenceId: 's1',
      lines: [{ accountId: 'a', side: 'DEBIT', amount: 5 }, { accountId: 'b', side: 'CREDIT', amount: 5 }],
    });
    expect(r).toMatchObject({ skipped: true, journalId: 'j0' });
    expect(create).not.toHaveBeenCalled();
  });
});
