import {
  Controller, Get, Post, Put, Body, Param, Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TransferStatus } from '@prisma/client';
import { PaginationDto } from '@/common/dto/pagination.dto';
import { CurrentUser, IAuthUser } from '@/common/decorators/current-user.decorator';
import { RequirePermissions } from '@/common/decorators/permissions.decorator';
import { InventoryService } from './inventory.service';
import {
  AdjustStockDto,
  CreateStockCountDto,
  CreateTransferDto,
  LotAdjustDto,
  PostStockCountDto,
  SaveStockCountLinesDto,
  TransferStatusDto,
  WriteOffExpiredDto,
} from './inventory.dto';
import { bypassesWorkflowApproval } from '@/shared/workflow-bypass.helper';
import { OptionalNotesDto } from '@/common/dto/notes.dto';

@ApiTags('Inventory')
@ApiBearerAuth('access-token')
@Controller({ path: 'inventory', version: '1' })
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Get stock levels for a branch' })
  getStock(@CurrentUser() user: IAuthUser, @Query() query: PaginationDto & { lowStock?: boolean }) {
    const branchId = user.branchId ?? '';
    return this.inventoryService.getStock(user.tenantId, branchId, query);
  }

  @Get('low-stock')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Get low stock items' })
  getLowStock(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.getLowStock(user.tenantId, user.branchId ?? '');
  }

  @Post('adjust')
  @RequirePermissions('inventory:update')
  @ApiOperation({ summary: 'Adjust stock quantity' })
  adjustStock(@CurrentUser() user: IAuthUser, @Body() dto: AdjustStockDto) {
    return this.inventoryService.adjustStock(user.tenantId, user.branchId ?? '', user.id, dto);
  }

  @Post('zero-negatives')
  @RequirePermissions('inventory:update')
  @ApiOperation({ summary: 'Set all negative on-hand quantities to 0 (positives untouched)' })
  zeroNegatives(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.zeroNegativeStock(user.tenantId, user.branchId ?? '', user.id);
  }

  @Post('adjust/request')
  @RequirePermissions('inventory:update')
  @ApiOperation({ summary: 'Submit stock adjustment for approval workflow' })
  requestAdjustment(@CurrentUser() user: IAuthUser, @Body() dto: AdjustStockDto) {
    return this.inventoryService.requestAdjustmentApproval(
      user.tenantId,
      user.branchId ?? '',
      user.id,
      dto,
      user.roles,
    );
  }

  @Get('logs')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Get inventory movement logs (ledger)' })
  getLogs(@CurrentUser() user: IAuthUser, @Query() query: PaginationDto & { variantId?: string }) {
    return this.inventoryService.getInventoryLogs(user.tenantId, user.branchId ?? '', query.variantId, query);
  }

  @Get('ledger/summary')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Inventory ledger summary — on-hand, reserved, available, damaged' })
  ledgerSummary(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.getLedgerSummary(user.tenantId, user.branchId ?? '');
  }

  @Get('analytics/abc')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'ABC inventory analysis' })
  abcAnalysis(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.getAbcAnalysis(user.tenantId, user.branchId ?? '');
  }

  @Get('analytics/dead-stock')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Dead stock analysis' })
  deadStock(@CurrentUser() user: IAuthUser, @Query('days') days?: string) {
    return this.inventoryService.getDeadStock(user.tenantId, user.branchId ?? '', days ? parseInt(days, 10) : 90);
  }

  @Get('analytics/aging')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Stock aging analysis' })
  stockAging(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.getStockAging(user.tenantId, user.branchId ?? '');
  }

  @Get('reservations')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Active stock reservations' })
  reservations(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.getReservations(user.tenantId, user.branchId ?? '');
  }

  @Post('cycle-count')
  @RequirePermissions('inventory:create')
  @ApiOperation({ summary: 'Start a stock take (whole branch or one category); freezes the system quantities' })
  startCycleCount(@CurrentUser() user: IAuthUser, @Body() body: CreateStockCountDto) {
    return this.inventoryService.createStockCountSession(user.tenantId, user.branchId ?? '', user.id, body);
  }

  @Get('cycle-count')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Recent stock takes with progress' })
  listCycleCounts(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.getStockCountSessions(user.tenantId, user.branchId ?? '');
  }

  @Get('cycle-count/:id')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'One stock take with its lines (blind counts hide the system quantity from counters)' })
  getCycleCount(@CurrentUser() user: IAuthUser, @Param('id') id: string) {
    const roles = user.roles ?? [];
    const canSeeSystem = bypassesWorkflowApproval(roles) || roles.includes('BRANCH_MANAGER');
    return this.inventoryService.getStockCountSession(user.tenantId, user.branchId ?? '', id, canSeeSystem);
  }

  @Put('cycle-count/:id/lines')
  @RequirePermissions('inventory:create')
  @ApiOperation({ summary: 'Save counted quantities' })
  saveCycleCountLines(@CurrentUser() user: IAuthUser, @Param('id') id: string, @Body() body: SaveStockCountLinesDto) {
    return this.inventoryService.saveStockCountLines(user.tenantId, user.branchId ?? '', id, body.lines);
  }

  @Post('cycle-count/:id/post')
  @RequirePermissions('inventory:update')
  @ApiOperation({ summary: 'Post the stock take: apply every variance to the stock as an adjustment' })
  postCycleCount(@CurrentUser() user: IAuthUser, @Param('id') id: string, @Body() body: PostStockCountDto) {
    return this.inventoryService.postStockCount(user.tenantId, user.branchId ?? '', user.id, id, body);
  }

  @Post('cycle-count/:id/cancel')
  @RequirePermissions('inventory:create')
  @ApiOperation({ summary: 'Cancel an open stock take' })
  cancelCycleCount(@CurrentUser() user: IAuthUser, @Param('id') id: string) {
    return this.inventoryService.cancelStockCount(user.tenantId, user.branchId ?? '', user.id, id);
  }

  @Get('stock-balance')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Opening, movements and closing per item for a period, with items that do not balance' })
  stockBalance(
    @CurrentUser() user: IAuthUser,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('categoryId') categoryId?: string,
    @Query('search') search?: string,
    @Query('includeIdle') includeIdle?: string,
    @Query('onlyIssues') onlyIssues?: string,
  ) {
    return this.inventoryService.getStockBalance(user.tenantId, user.branchId ?? '', {
      from,
      to,
      categoryId: categoryId || undefined,
      search: search || undefined,
      includeIdle: includeIdle === '1' || includeIdle === 'true',
      onlyIssues: onlyIssues === '1' || onlyIssues === 'true',
    });
  }

  @Get('valuation')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Stock value at cost and at retail, by category' })
  valuation(@CurrentUser() user: IAuthUser, @Query('categoryId') categoryId?: string) {
    return this.inventoryService.getValuation(user.tenantId, user.branchId ?? '', categoryId || undefined);
  }

  @Get('reorder-plan')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'What to reorder and how much (stock, on order, sales speed, supplier lead time)' })
  reorderPlan(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.getReorderPlan(user.tenantId, user.branchId ?? '');
  }

  @Post('lots/write-off-expired')
  @RequirePermissions('inventory:update')
  @ApiOperation({ summary: 'Write off expired lots as damage (all of the branch, or the given lots)' })
  writeOffExpired(@CurrentUser() user: IAuthUser, @Body() body: WriteOffExpiredDto) {
    return this.inventoryService.writeOffExpired(user.tenantId, user.branchId ?? '', user.id, user.roles ?? [], body);
  }

  @Get('lots/expiry-dashboard')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Expiry dashboard summary + urgent lots' })
  expiryDashboard(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.getExpiryDashboard(user.tenantId, user.branchId ?? '');
  }

  @Get('lots/transactions')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Batch / lot transaction ledger' })
  batchTransactions(
    @CurrentUser() user: IAuthUser,
    @Query() query: PaginationDto & { lotId?: string; variantId?: string; batchNumber?: string },
  ) {
    return this.inventoryService.getBatchTransactions(user.tenantId, user.branchId ?? '', query);
  }

  @Get('lots/reconcile')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'Reconcile branch inventory qty vs sum of lot quantities' })
  reconcileLots(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.reconcileLots(user.tenantId, user.branchId ?? '');
  }

  @Post('lots/reconcile/sync-unlotted')
  @RequirePermissions('inventory:update')
  @ApiOperation({ summary: 'Create lots for unlotted inventory deltas (does not change on-hand)' })
  syncUnlotted(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.syncUnlottedToLots(user.tenantId, user.branchId ?? '', user.id);
  }

  @Get('lots')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'List inventory lots (batch / expiry)' })
  listLots(
    @CurrentUser() user: IAuthUser,
    @Query() query: PaginationDto & {
      variantId?: string;
      batchNumber?: string;
      expiringWithinDays?: string;
      expiredOnly?: string;
    },
  ) {
    return this.inventoryService.listLots(user.tenantId, user.branchId ?? '', {
      ...query,
      expiringWithinDays: query.expiringWithinDays ? parseInt(query.expiringWithinDays, 10) : undefined,
      expiredOnly: query.expiredOnly === 'true' || query.expiredOnly === '1',
    });
  }

  @Post('lots/adjust')
  @RequirePermissions('inventory:update')
  @ApiOperation({ summary: 'Adjust a specific inventory lot (batch)' })
  adjustLot(@CurrentUser() user: IAuthUser, @Body() dto: LotAdjustDto) {
    return this.inventoryService.adjustLot(
      user.tenantId,
      user.branchId ?? '',
      user.id,
      dto,
      user.roles,
    );
  }

  @Post('transfers')
  @RequirePermissions('inventory:create')
  @ApiOperation({ summary: 'Create stock transfer between branches' })
  createTransfer(@CurrentUser() user: IAuthUser, @Body() dto: CreateTransferDto) {
    return this.inventoryService.createTransfer(user.tenantId, user.branchId ?? '', user.id, dto, user.roles);
  }

  @Get('transfers')
  @RequirePermissions('inventory:read')
  @ApiOperation({ summary: 'List stock transfers' })
  getTransfers(@CurrentUser() user: IAuthUser) {
    return this.inventoryService.getTransfers(user.tenantId, user.branchId ?? '');
  }

  @Put('transfers/:id/status')
  @RequirePermissions('inventory:update')
  @ApiOperation({ summary: 'Update transfer status' })
  updateTransferStatus(
    @CurrentUser() user: IAuthUser,
    @Param('id') id: string,
    @Body() body: TransferStatusDto,
  ) {
    return this.inventoryService.updateTransferStatus(
      id,
      user.tenantId,
      body.status,
      user.id,
      user.roles,
      user.branchId,
    );
  }
}
