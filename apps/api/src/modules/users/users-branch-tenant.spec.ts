import { BadRequestException } from '@nestjs/common';
import { UsersService } from './users.service';

describe('UsersService — branch must belong to the tenant', () => {
  const make = (branch: unknown) => {
    const prisma = {
      branch: { findFirst: jest.fn().mockResolvedValue(branch) },
      user: { update: jest.fn().mockResolvedValue({ id: 'u1', firstName: 'A', lastName: 'B' }), findFirst: jest.fn().mockResolvedValue({ id: 'u1' }) },
    };
    const service = new UsersService(prisma as never, undefined as never, { updateKcUser: jest.fn() } as never);
    jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'u1' } as never);
    return { service, prisma };
  };

  it('rejects a branch from another tenant on update', async () => {
    const { service, prisma } = make(null);
    await expect(service.update('u1', 't1', { branchId: 'foreign' } as never)).rejects.toThrow(BadRequestException);
    expect(prisma.branch.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'foreign', tenantId: 't1' } }));
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('accepts a branch of the same tenant', async () => {
    const { service, prisma } = make({ id: 'b1' });
    await service.update('u1', 't1', { branchId: 'b1' } as never);
    expect(prisma.user.update).toHaveBeenCalled();
  });
});
