import { ForbiddenException } from '@nestjs/common';
import { RoleType } from '@prisma/client';
import { UsersController } from './users.controller';

describe('UsersController.update — self-service protection', () => {
  const dto = { firstName: 'New', branchId: 'other-branch' } as any;
  const make = (roles: string[], permissions: string[] = []) => {
    const service = { update: jest.fn().mockResolvedValue({ id: 'u1' }) };
    const controller = new UsersController(service as never);
    const user = { id: 'u1', tenantId: 't1', roles, permissions } as any;
    return { controller, service, user };
  };

  it('lets a cashier edit their own profile but never their own branch', async () => {
    const { controller, service, user } = make([RoleType.CASHIER]);
    await controller.update(user, 'u1', dto);
    expect(service.update).toHaveBeenCalledWith('u1', 't1', expect.objectContaining({ firstName: 'New', branchId: undefined }));
  });

  it('rejects a cashier editing someone else', () => {
    const { controller, service, user } = make([RoleType.CASHIER]);
    expect(() => controller.update(user, 'u2', dto)).toThrow(ForbiddenException);
    expect(service.update).not.toHaveBeenCalled();
  });

  it('lets a user with users:update change another user\'s branch', async () => {
    const { controller, service, user } = make([RoleType.BRANCH_MANAGER], ['users:update']);
    await controller.update(user, 'u2', dto);
    expect(service.update).toHaveBeenCalledWith('u2', 't1', expect.objectContaining({ branchId: 'other-branch' }));
  });

  it('lets a tenant admin change their own branch', async () => {
    const { controller, service, user } = make([RoleType.TENANT_ADMIN]);
    await controller.update(user, 'u1', dto);
    expect(service.update).toHaveBeenCalledWith('u1', 't1', expect.objectContaining({ branchId: 'other-branch' }));
  });
});
