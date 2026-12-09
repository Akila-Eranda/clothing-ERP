import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { textSearch } from '@/shared/search.helper';
import { PrismaService } from '@/prisma/prisma.service';
import { AuthService } from '@/modules/auth/auth.service';
import { KeycloakAdminService } from '@/modules/auth/keycloak-admin.service';
import { CreateUserDto, UpdateUserDto } from './dto/create-user.dto';
import { PaginationDto } from '@/common/dto/pagination.dto';
import { paginate, getPaginationArgs } from '@/shared/pagination.helper';
import { UserStatus } from '@prisma/client';
import { isPlatformRoleType } from '@/shared/platform-admin-roles';
import { SAFE_SESSION_SELECT } from '@/shared/security/session-token';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly kcAdmin: KeycloakAdminService,
  ) {}

  async create(tenantId: string, dto: CreateUserDto) {
    const existing = await this.prisma.user.findFirst({
      where: { email: dto.email.toLowerCase(), tenantId },
    });
    if (existing) throw new ConflictException('Email already in use');

    if (dto.roleIds?.length) {
      await this.assertRolesBelongToTenant(tenantId, dto.roleIds);
    }

    const passwordHash = await this.authService.hashPassword(dto.password);

    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (tenant) {
      const userCount = await this.prisma.user.count({ where: { tenantId } });
      if (userCount >= tenant.maxUsers) {
        throw new ForbiddenException(`User limit reached (${tenant.maxUsers}). Upgrade your plan.`);
      }
    }

    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({ where: { id: dto.branchId, tenantId }, select: { id: true } });
      if (!branch) throw new BadRequestException('Branch not found for this shop');
    }
    const user = await this.prisma.user.create({
      data: {
        tenantId,
        email: dto.email.toLowerCase(),
        firstName: dto.firstName,
        lastName: dto.lastName,
        passwordHash,
        phone: dto.phone,
        gender: dto.gender,
        branchId: dto.branchId,
        status: UserStatus.ACTIVE,
        emailVerified: true,
        ...(dto.roleIds && {
          roles: {
            create: dto.roleIds.map((roleId) => ({ roleId })),
          },
        }),
      },
      include: {
        roles: { include: { role: true } },
        branch: true,
      },
    });

    // ── Sync to Keycloak (fire-and-forget) ───────────────────
    if (tenant) {
      const groupId = await this.kcAdmin.createOrGetGroup(tenant.subdomain, tenant.name);
      this.kcAdmin.createKcUser({
        dbUserId: user.id,
        tenantId,
        tenantSlug: tenant.subdomain,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: dto.roleIds?.[0] ?? 'CASHIER',
        password: dto.password,
        groupId,
      });
    }

    return user;
  }

  async findAllPlatform(query: PaginationDto, tenantIdOrSlug?: string) {
    const { skip, take } = getPaginationArgs(query.page, query.limit);

    let tenantId = tenantIdOrSlug;
    if (tenantIdOrSlug) {
      const tenant = await this.prisma.tenant.findFirst({
        where: {
          OR: [
            { id: tenantIdOrSlug },
            { subdomain: tenantIdOrSlug.toLowerCase() },
          ],
        },
        select: { id: true },
      });
      tenantId = tenant?.id;
    }

    const where = {
      ...(tenantId && { tenantId }),
      ...textSearch(query.search, ['firstName', 'lastName', 'email']),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          roles: { include: { role: true } },
          branch: true,
          tenant: { select: { id: true, name: true, plan: true, subdomain: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return paginate(data, total, query.page ?? 1, query.limit ?? 20);
  }

  async findAll(tenantId: string, query: PaginationDto) {
    const { skip, take } = getPaginationArgs(query.page, query.limit);
    const where = {
      tenantId,
      ...textSearch(query.search, ['firstName', 'lastName', 'email']),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { roles: { include: { role: true } }, branch: true },
      }),
      this.prisma.user.count({ where }),
    ]);

    return paginate(data, total, query.page ?? 1, query.limit ?? 20);
  }

  async findOne(id: string, tenantId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, tenantId },
      include: {
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
        branch: true,
        sessions: { where: { isActive: true }, take: 5, orderBy: { createdAt: 'desc' }, select: SAFE_SESSION_SELECT },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async update(id: string, tenantId: string, dto: UpdateUserDto) {
    await this.findOne(id, tenantId);
    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({ where: { id: dto.branchId, tenantId }, select: { id: true } });
      if (!branch) throw new BadRequestException('Branch not found for this shop');
    }
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
        ...(dto.branchId !== undefined ? { branchId: dto.branchId || null } : {}),
        ...(dto.avatar !== undefined ? { avatar: dto.avatar } : {}),
      },
      include: { roles: { include: { role: true } }, branch: true },
    });
    if (dto.firstName !== undefined || dto.lastName !== undefined) {
      this.kcAdmin.updateKcUser(id, { firstName: user.firstName, lastName: user.lastName });
    }
    return user;
  }

  async updateStatus(id: string, tenantId: string, status: UserStatus) {
    await this.findOne(id, tenantId);
    const user = await this.prisma.user.update({ where: { id }, data: { status } });
    this.kcAdmin.updateKcUser(id, { isActive: status === UserStatus.ACTIVE });
    return user;
  }

  async updateStatusPlatform(id: string, status: UserStatus) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return this.updateStatus(id, user.tenantId, status);
  }

  async removePlatform(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return this.remove(id, user.tenantId);
  }

  async assignRoles(id: string, tenantId: string, roleIds: string[]) {
    await this.findOne(id, tenantId);
    await this.assertRolesBelongToTenant(tenantId, roleIds);
    await this.prisma.userRole.deleteMany({ where: { userId: id } });
    return this.prisma.userRole.createMany({
      data: roleIds.map((roleId) => ({ userId: id, roleId })),
    });
  }

  private async assertRolesBelongToTenant(tenantId: string, roleIds: string[]) {
    if (!roleIds.length) return;
    const unique = [...new Set(roleIds)];
    const roles = await this.prisma.role.findMany({
      where: { id: { in: unique }, tenantId },
      select: { id: true, type: true },
    });
    if (roles.length !== unique.length) {
      throw new ForbiddenException('One or more roles do not belong to this tenant');
    }
    // Platform roles bypass tenant isolation — only the Platform Admin console may grant them.
    if (roles.some((r) => isPlatformRoleType(r.type))) {
      throw new ForbiddenException('Platform roles cannot be assigned from shop user management');
    }
  }

  async remove(id: string, tenantId: string) {
    await this.findOne(id, tenantId);
    this.kcAdmin.deleteKcUser(id);
    return this.prisma.user.delete({ where: { id } });
  }

  async getActivityLogs(id: string, tenantId: string) {
    await this.findOne(id, tenantId);
    return this.prisma.activityLog.findMany({
      where: { userId: id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
