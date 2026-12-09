import { Module } from '@nestjs/common';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { CurrentUser, IAuthUser } from '@/common/decorators/current-user.decorator';
import { RequireAnyPermissions, RequirePermissions } from '@/common/decorators/permissions.decorator';
import { computeSupplierOutstanding } from '@/modules/suppliers/supplier-ap.helper';
import * as dayjs from 'dayjs';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(tenantId: string, branchId?: string) {
    const today = dayjs().startOf('day').toDate();
    const todayEnd = dayjs().endOf('day').toDate();
    const thisMonthStart = dayjs().startOf('month').toDate();
    const lastMonthStart = dayjs().subtract(1, 'month').startOf('month').toDate();
    const lastMonthEnd = dayjs().subtract(1, 'month').endOf('month').toDate();

    const saleWhere = { tenantId, ...(branchId && { branchId }) };

    const [
      todaySales, thisMonthSales, lastMonthSales,
      totalCustomers, newCustomersToday, newCustomersMonth,
      lowStockCount, pendingPOs, pendingReturns,
      totalProducts, customerReceivables, supplierRows,
    ] = await this.prisma.$transaction([
      this.prisma.sale.aggregate({ where: { ...saleWhere, invoiceDate: { gte: today, lte: todayEnd } }, _sum: { total: true }, _count: { id: true } }),
      this.prisma.sale.aggregate({ where: { ...saleWhere, invoiceDate: { gte: thisMonthStart } }, _sum: { total: true }, _count: { id: true } }),
      this.prisma.sale.aggregate({ where: { ...saleWhere, invoiceDate: { gte: lastMonthStart, lte: lastMonthEnd } }, _sum: { total: true } }),
      this.prisma.customer.count({ where: { tenantId } }),
      this.prisma.customer.count({ where: { tenantId, createdAt: { gte: today } } }),
      this.prisma.customer.count({ where: { tenantId, createdAt: { gte: thisMonthStart } } }),
      this.prisma.inventory.count({ where: { tenantId, ...(branchId && { branchId }), quantity: { lte: 5 } } }),
      this.prisma.purchaseOrder.count({ where: { tenantId, status: { in: ['DRAFT', 'SENT'] as any[] } } }),
      this.prisma.return.count({ where: { tenantId, status: 'INITIATED' as any } }),
      this.prisma.product.count({ where: { tenantId, status: { not: 'ARCHIVED' as any } } }),
      this.prisma.customer.aggregate({ where: { tenantId, creditBalance: { gt: 0 } }, _sum: { creditBalance: true }, _count: { id: true } }),
      this.prisma.supplier.findMany({ where: { tenantId }, select: { id: true } }),
    ]);

    let supplierPayablesSum = 0;
    let supplierPayableCount = 0;
    for (const s of supplierRows) {
      const { outstanding } = await computeSupplierOutstanding(this.prisma, tenantId, s.id);
      if (outstanding > 0.01) {
        supplierPayablesSum += outstanding;
        supplierPayableCount += 1;
      }
    }
    // Keep variable names used below compatible
    const supplierPayables = { _sum: { balance: supplierPayablesSum }, _count: { id: supplierPayableCount } };

    const monthlyRevenue = thisMonthSales._sum.total ?? 0;
    const lastMonthRevenue = lastMonthSales._sum.total ?? 0;
    const revenueGrowth = lastMonthRevenue > 0
      ? (((monthlyRevenue - lastMonthRevenue) / lastMonthRevenue) * 100).toFixed(1)
      : '0';

    return {
      today: {
        revenue: todaySales._sum.total ?? 0,
        transactions: todaySales._count.id,
        newCustomers: newCustomersToday,
      },
      cash: await this.getCashWidget(tenantId, branchId),
      thisMonth: { revenue: monthlyRevenue, transactions: thisMonthSales._count.id, newCustomers: newCustomersMonth },
      growth: { revenue: revenueGrowth },
      alerts: { lowStock: lowStockCount, pendingPOs, pendingReturns },
      totalCustomers,
      totalProducts,
      outstanding: {
        customerReceivables: customerReceivables._sum.creditBalance ?? 0,
        customerReceivableCount: customerReceivables._count.id,
        supplierPayables: supplierPayables._sum.balance ?? 0,
        supplierPayableCount: supplierPayables._count.id,
      },
    };
  }

  async getRevenueChart(tenantId: string, branchId?: string, days = 30) {
    const since = dayjs().subtract(days, 'day').startOf('day').toDate();
    return this.prisma.sale.findMany({
      where: { tenantId, ...(branchId && { branchId }), invoiceDate: { gte: since } },
      select: { invoiceDate: true, total: true, discountAmount: true, taxAmount: true },
      orderBy: { invoiceDate: 'asc' },
    });
  }

  async getTopProducts(tenantId: string, branchId?: string) {
    const since = dayjs().subtract(30, 'day').toDate();
    return this.prisma.saleItem.groupBy({
      by: ['productName', 'variantId', 'sku'],
      where: { sale: { tenantId, ...(branchId && { branchId }), invoiceDate: { gte: since } } },
      _sum: { quantity: true, total: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 10,
    });
  }

  async getTopCustomers(tenantId: string, branchId?: string) {
    // Branch-scoped users only see customers who bought at their branch.
    return this.prisma.customer.findMany({
      where: { tenantId, ...(branchId && { sales: { some: { branchId } } }) },
      orderBy: { totalSpent: 'desc' },
      take: 10,
      select: { id: true, firstName: true, lastName: true, phone: true, totalSpent: true, totalOrders: true, tier: true },
    });
  }

  async getSalesByCategory(tenantId: string, branchId?: string) {
    const since = dayjs().subtract(30, 'day').toDate();
    const items = await this.prisma.saleItem.findMany({
      where: { sale: { tenantId, ...(branchId && { branchId }), invoiceDate: { gte: since } } },
      include: { variant: { include: { product: { include: { category: true } } } } },
    });

    const byCategory: Record<string, { name: string; total: number; count: number }> = {};
    for (const item of items) {
      const catName = item.variant?.product?.category?.name ?? 'Uncategorized';
      const catId = item.variant?.product?.categoryId ?? 'uncategorized';
      if (!byCategory[catId]) byCategory[catId] = { name: catName, total: 0, count: 0 };
      byCategory[catId].total += item.total;
      byCategory[catId].count += item.quantity;
    }

    return Object.values(byCategory).sort((a, b) => b.total - a.total);
  }

  async getCashWidget(tenantId: string, branchId?: string) {
    const resolvedBranchId = branchId ?? (await this.prisma.branch.findFirst({
      where: { tenantId },
      select: { id: true },
    }))?.id;
    if (!resolvedBranchId) {
      return { expected: 0, actual: 0, difference: 0, openShifts: 0, pendingApproval: 0 };
    }

    const todayStart = dayjs().startOf('day').toDate();
    const todayEnd = dayjs().endOf('day').toDate();

    const [openRegs, closedToday] = await this.prisma.$transaction([
      this.prisma.cashRegister.findMany({
        where: {
          tenantId,
          branchId: resolvedBranchId,
          status: { in: ['OPEN', 'PENDING_APPROVAL'] },
        },
        include: { movements: true },
      }),
      this.prisma.cashRegister.findMany({
        where: {
          tenantId,
          branchId: resolvedBranchId,
          closingTime: { gte: todayStart, lte: todayEnd },
          status: 'CLOSED',
        },
      }),
    ]);

    let expected = 0;
    let actual = 0;
    for (const reg of openRegs) {
      let exp = reg.openingCash;
      for (const m of reg.movements) {
        if (['SALE', 'DEPOSIT', 'PAYMENT'].includes(m.type)) exp += m.amount;
        if (['EXPENSE', 'REFUND', 'WITHDRAWAL'].includes(m.type)) exp -= m.amount;
      }
      expected += exp;
    }
    for (const reg of closedToday) {
      expected += reg.expectedCash ?? 0;
      actual += reg.actualCash ?? 0;
    }

    return {
      expected: Math.round(expected * 100) / 100,
      actual: Math.round(actual * 100) / 100,
      difference: Math.round((actual - expected) * 100) / 100,
      openShifts: openRegs.length,
      pendingApproval: openRegs.filter((r) => r.status === 'PENDING_APPROVAL').length,
    };
  }
}

@ApiTags('Dashboard')
@ApiBearerAuth('access-token')
@Controller({ path: 'dashboard', version: '1' })
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('overview')
  @RequireAnyPermissions('reports:read', 'sales:read')
  @ApiOperation({ summary: 'Get dashboard overview KPIs' })
  getOverview(@CurrentUser() user: IAuthUser) {
    return this.dashboardService.getOverview(user.tenantId, user.branchId);
  }

  @Get('revenue-chart')
  @RequireAnyPermissions('reports:read', 'sales:read')
  @ApiOperation({ summary: 'Get revenue chart data' })
  getRevenueChart(@CurrentUser() user: IAuthUser, @Query('days') days?: number) {
    return this.dashboardService.getRevenueChart(user.tenantId, user.branchId, days);
  }

  @Get('top-products')
  @RequireAnyPermissions('reports:read', 'sales:read')
  @ApiOperation({ summary: 'Get top selling products' })
  getTopProducts(@CurrentUser() user: IAuthUser) {
    return this.dashboardService.getTopProducts(user.tenantId, user.branchId);
  }

  @Get('top-customers')
  @RequireAnyPermissions('reports:read', 'sales:read')
  @ApiOperation({ summary: 'Get top customers by spend' })
  getTopCustomers(@CurrentUser() user: IAuthUser) {
    return this.dashboardService.getTopCustomers(user.tenantId, user.branchId);
  }

  @Get('sales-by-category')
  @RequireAnyPermissions('reports:read', 'sales:read')
  @ApiOperation({ summary: 'Get sales breakdown by category' })
  getSalesByCategory(@CurrentUser() user: IAuthUser) {
    return this.dashboardService.getSalesByCategory(user.tenantId, user.branchId);
  }
}

@Module({
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
