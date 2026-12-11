import { textSearch } from '@/shared/search.helper';
import { Injectable, NotFoundException, BadRequestException, ConflictException, Inject, forwardRef } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma, StockMovementType, TransferStatus, InventoryReservationStatus, StockCountStatus, WorkflowStatus, ProductKind } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { PaginationDto } from '@/common/dto/pagination.dto';
import { paginate, getPaginationArgs } from '@/shared/pagination.helper';
import { WorkflowService } from '@/modules/workflow/workflow.module';
import { bypassesWorkflowApproval } from '@/shared/workflow-bypass.helper';
import { randomUUID } from 'crypto';
import { adjustRequestFingerprint, decideAdjustReplay } from './inventory-idempotency.helper';
import { assertVariantsInTenant } from './tenant-ownership.helper';
import { assertTransferClaimed } from './transfer-claim.helper';
import { assertTransferBranchAccess } from './transfer-branch-scope.helper';
import { isClientRequestIdConflict, normalizeClientRequestId } from '@/modules/pos/pos-idempotency.helper';
import {
  addToLot,
  applyOutboundLots,
  availableQtyOnLots,
  classifyExpiry,
  daysUntilExpiry,
  filterSellableLots,
  isInboundMovement,
  isLotExpired,
  isOutboundMovement,
  normalizeBlockExpired,
  normalizeLotStrategy,
  planLotAllocation,
  reconcileLotTotals,
  releaseLotReservations,
  reserveLots,
  roundQty,
  startOfLocalDay,
  type LotAllocationStrategy,
} from './inventory-lots.helper';
import {
  assertSufficientStock,
  computeStockDelta,
  type OpeningStockSeed,
} from './inventory-engine.helper';
import {
  AdjustStockDto,
  CreateTransferDto,
  LotAdjustDto,
} from './inventory.dto';
import { formatShelfLocationLabel } from '@/modules/clothing/clothing.helpers';
import {
  countEntryError, isOpenCount, lineVariance, plannedAdjustment, round3, summarizeCount, type CountEntry,
} from './stock-count.helper';
import { buildValuation, type ValuationRow } from './inventory-valuation.helper';
import { reorderVerdict } from './inventory-reorder.helper';
import { buildBalanceRows, parseDayRange, summarizeBalance } from './stock-balance.helper';

type DbClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => WorkflowService))
    private readonly workflowService: WorkflowService,
  ) {}

  /** Resolve FEFO vs FIFO from tenant.settings.lotAllocation (default FEFO). */
  private async resolveLotStrategy(tenantId: string, db: DbClient = this.prisma): Promise<LotAllocationStrategy> {
    const tenant = await db.tenant.findUnique({
      where: { id: tenantId },
      select: { settings: true },
    });
    const settings = (tenant?.settings ?? {}) as Record<string, unknown>;
    return normalizeLotStrategy(settings.lotAllocation ?? settings.inventoryLotStrategy);
  }

  /** POS Block Expired — default ON; tenant.settings.posBlockExpired / blockExpiredLots can disable. */
  private async resolveBlockExpired(tenantId: string, db: DbClient = this.prisma): Promise<boolean> {
    const tenant = await db.tenant.findUnique({
      where: { id: tenantId },
      select: { settings: true },
    });
    const settings = (tenant?.settings ?? {}) as Record<string, unknown>;
    return normalizeBlockExpired(settings.posBlockExpired ?? settings.blockExpiredLots);
  }

  /** Allow selling below zero stock — tenant.settings.pos.allowNegativeStock (default ON). */
  private async resolveAllowNegativeStock(tenantId: string, db: DbClient = this.prisma): Promise<boolean> {
    const tenant = await db.tenant.findUnique({
      where: { id: tenantId },
      select: { settings: true },
    });
    const settings = (tenant?.settings ?? {}) as Record<string, unknown>;
    const pos = (settings.pos as Record<string, unknown>) ?? {};
    const v = pos.allowNegativeStock ?? settings.allowNegativeStock ?? settings.negativeStock;
    return typeof v === 'boolean' ? v : true;
  }

  private async resolveTenantLotSettings(tenantId: string, db: DbClient = this.prisma) {
    const tenant = await db.tenant.findUnique({
      where: { id: tenantId },
      select: { settings: true },
    });
    const settings = (tenant?.settings ?? {}) as Record<string, unknown>;
    const pos = (settings.pos as Record<string, unknown>) ?? {};
    const neg = pos.allowNegativeStock ?? settings.allowNegativeStock ?? settings.negativeStock;
    return {
      strategy: normalizeLotStrategy(settings.lotAllocation ?? settings.inventoryLotStrategy),
      blockExpired: normalizeBlockExpired(settings.posBlockExpired ?? settings.blockExpiredLots),
      allowNegativeStock: typeof neg === 'boolean' ? neg : true,
    };
  }

  /** Default warehouse for a branch (creates MAIN if missing). POS uses this location. */
  async ensureDefaultWarehouse(tenantId: string, branchId: string, db: DbClient = this.prisma) {
    const existing = await db.warehouse.findFirst({
      where: { tenantId, branchId, isDefault: true, isActive: true },
    });
    if (existing) return existing;

    const branch = await db.branch.findFirst({ where: { id: branchId, tenantId } });
    if (!branch) throw new NotFoundException('Branch not found');

    const codeBase = `${branch.code}-MAIN`.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
    let code = codeBase;
    let n = 1;
    while (await db.warehouse.findFirst({ where: { tenantId, code } })) {
      code = `${codeBase}-${n++}`.slice(0, 24);
    }

    return db.warehouse.create({
      data: {
        tenantId,
        branchId,
        name: `${branch.name} Main`,
        code,
        isDefault: true,
        isActive: true,
      },
    });
  }

  async resolveWarehouseId(tenantId: string, branchId: string, warehouseId?: string | null, db: DbClient = this.prisma) {
    if (warehouseId) {
      const wh = await db.warehouse.findFirst({
        where: { id: warehouseId, tenantId, branchId, isActive: true },
      });
      if (!wh) {
        throw new NotFoundException('Warehouse not found for this branch');
      }
      return wh.id;
    }
    const def = await this.ensureDefaultWarehouse(tenantId, branchId, db);
    return def.id;
  }

  async getStock(tenantId: string, branchId: string, query: PaginationDto & { lowStock?: boolean }) {
    const { skip, take } = getPaginationArgs(query.page, query.limit);
    const where = {
      tenantId,
      ...(branchId && { branchId }),
      ...textSearch(query.search, ['variant.name', 'variant.sku', 'variant.barcode', 'variant.product.name', 'variant.product.sku', 'variant.product.barcode', 'variant.product.category.name']),
    };

    // Low stock: quantity <= reorderPoint (fallback threshold 5 when reorderPoint unset)
    // F-21: query strings arrive as text, so `lowStock=true` is the string "true" (was never applied).
    const lowStock = query.lowStock === true || String(query.lowStock).toLowerCase() === 'true';
    if (lowStock) {
      const all = await this.prisma.inventory.findMany({
        where,
        include: {
          variant: { include: { product: { include: { category: true } } } },
        },
        orderBy: { quantity: 'asc' },
      });
      const low = all.filter((r) => {
        const threshold = r.reorderPoint > 0 ? r.reorderPoint : 5;
        return r.quantity <= threshold;
      });
      const page = low.slice(skip, skip + take);
      const enriched = await this.enrichStockLotMeta(tenantId, branchId, page);
      const withLoc = await this.enrichStockLocationLabels(tenantId, branchId, enriched);
      return paginate(withLoc, low.length, query.page ?? 1, query.limit ?? 20);
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.inventory.findMany({
        where,
        skip,
        take,
        include: {
          variant: { include: { product: { include: { category: true } } } },
        },
        orderBy: { quantity: 'asc' },
      }),
      this.prisma.inventory.count({ where }),
    ]);

    const enriched = await this.enrichStockLotMeta(tenantId, branchId, data);
    const withLoc = await this.enrichStockLocationLabels(tenantId, branchId, enriched);
    return paginate(withLoc, total, query.page ?? 1, query.limit ?? 20);
  }

  private async enrichStockLotMeta<
    T extends { variantId: string },
  >(tenantId: string, branchId: string, data: T[]) {
    const variantIds = data.map((row) => row.variantId);
    const lotMeta = new Map<string, { batchNumber: string | null; expiryDate: Date | null; lotCount: number }>();
    if (variantIds.length) {
      const lots = await this.prisma.inventoryLot.findMany({
        where: {
          tenantId,
          ...(branchId && { branchId }),
          variantId: { in: variantIds },
          isActive: true,
          quantity: { gt: 0 },
        },
        orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { receivedAt: 'asc' }],
        select: { variantId: true, batchNumber: true, expiryDate: true },
      });
      for (const lot of lots) {
        const existing = lotMeta.get(lot.variantId);
        if (!existing) {
          lotMeta.set(lot.variantId, {
            batchNumber: lot.batchNumber,
            expiryDate: lot.expiryDate,
            lotCount: 1,
          });
        } else {
          existing.lotCount += 1;
        }
      }
    }

    return data.map((row) => {
      const meta = lotMeta.get(row.variantId);
      return {
        ...row,
        latestBatch: meta?.batchNumber ?? null,
        latestExpiry: meta?.expiryDate ?? null,
        activeLotCount: meta?.lotCount ?? 0,
      };
    });
  }

  private async enrichStockLocationLabels<
    T extends { variantId: string },
  >(tenantId: string, branchId: string, data: T[]) {
    if (!branchId || !data.length) {
      return data.map((row) => ({ ...row, locationLabel: null as string | null }));
    }
    const variantIds = data.map((row) => row.variantId);
    const locs = await this.prisma.variantShelfLocation.findMany({
      where: { tenantId, branchId, variantId: { in: variantIds } },
      include: {
        shelf: {
          include: {
            rack: { include: { section: { include: { floor: true } } } },
          },
        },
      },
    });
    const byVariant = new Map(
      locs.map((l) => [l.variantId, formatShelfLocationLabel(l)]),
    );
    return data.map((row) => ({
      ...row,
      locationLabel: byVariant.get(row.variantId) ?? null,
    }));
  }

  async getLowStock(tenantId: string, branchId: string) {
    const rows = await this.prisma.inventory.findMany({
      where: {
        tenantId,
        ...(branchId && { branchId }),
      },
      include: { variant: { include: { product: true } } },
      orderBy: { quantity: 'asc' },
      take: 500,
    });
    return rows
      .filter((r) => {
        const threshold = r.reorderPoint > 0 ? r.reorderPoint : 5;
        return r.quantity <= threshold;
      })
      .slice(0, 100);
  }

  async requestAdjustmentApproval(
    tenantId: string,
    branchId: string,
    userId: string,
    dto: AdjustStockDto,
    userRoles: string[] = [],
  ) {
    if (bypassesWorkflowApproval(userRoles)) {
      await this.adjustStock(tenantId, branchId, userId, dto);
      return {
        id: randomUUID(),
        status: 'applied',
        message: 'Stock adjusted (admin — no approval required)',
      };
    }

    const effectiveBranch = await this.resolveBranchId(tenantId, branchId);
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: dto.variantId, product: { tenantId } },
      include: { product: { select: { name: true } } },
    });
    if (!variant) throw new NotFoundException('Product variant not found');

    const requestId = randomUUID();
    const reference = `ADJ-${requestId.slice(0, 8).toUpperCase()}`;

    await this.workflowService.start(tenantId, userId, {
      key: 'stock_adjustment',
      entityType: 'StockAdjustment',
      entityId: requestId,
      metadata: {
        ...dto,
        branchId: effectiveBranch,
        reference,
        productName: variant.product.name,
        variantName: variant.name,
        sku: variant.sku,
      },
    });

    return {
      id: requestId,
      reference,
      status: 'pending_approval',
      message: 'Stock adjustment submitted for manager approval',
    };
  }

  /**
   * Expand BUNDLE (outfit) sale lines into component variant qty for stock checks/mutations.
   * Non-bundle items pass through unchanged. Safe for all shop types.
   */
  async expandSaleStockItems(
    tenantId: string,
    items: { variantId: string; quantity: number }[],
    tx?: Prisma.TransactionClient,
  ): Promise<{ variantId: string; quantity: number }[]> {
    if (!items.length) return [];
    const client = tx ?? this.prisma;
    const variantIds = [...new Set(items.map((i) => i.variantId))];
    const variants = await client.productVariant.findMany({
      where: { id: { in: variantIds }, product: { tenantId } },
      select: {
        id: true,
        product: {
          select: {
            productKind: true,
            bundleComponents: {
              select: { componentVariantId: true, quantity: true },
            },
          },
        },
      },
    });
    const byId = new Map(variants.map((v) => [v.id, v]));
    const expanded: { variantId: string; quantity: number }[] = [];

    for (const item of items) {
      const v = byId.get(item.variantId);
      const components = v?.product.bundleComponents ?? [];
      if (v?.product.productKind === ProductKind.BUNDLE && components.length > 0) {
        for (const c of components) {
          expanded.push({
            variantId: c.componentVariantId,
            quantity: item.quantity * Math.max(1, c.quantity),
          });
        }
      } else {
        expanded.push(item);
      }
    }

    const merged = new Map<string, number>();
    for (const row of expanded) {
      merged.set(row.variantId, (merged.get(row.variantId) ?? 0) + row.quantity);
    }
    return [...merged.entries()].map(([variantId, quantity]) => ({ variantId, quantity }));
  }

  async assertSaleStockAvailable(
    tenantId: string,
    branchId: string,
    items: { variantId: string; quantity: number }[],
    heldBillId?: string,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;
    const allowNegative = await this.resolveAllowNegativeStock(tenantId, client);
    if (allowNegative) return;

    const blockExpired = await this.resolveBlockExpired(tenantId, client);
    const warehouseId = await this.resolveWarehouseId(tenantId, branchId, undefined, client);
    const heldByVariant = new Map<string, number>();
    if (heldBillId) {
      const reservations = await client.inventoryReservation.findMany({
        where: {
          tenantId,
          sourceType: 'HELD_BILL',
          sourceId: heldBillId,
          status: InventoryReservationStatus.ACTIVE,
        },
      });
      for (const r of reservations) {
        heldByVariant.set(r.variantId, (heldByVariant.get(r.variantId) ?? 0) + r.quantity);
      }
    }

    const stockItems = await this.expandSaleStockItems(tenantId, items, tx);

    for (const item of stockItems) {
      const inv = await client.inventory.findFirst({
        where: { tenantId, warehouseId, variantId: item.variantId },
      });
      const onHand = inv?.quantity ?? 0;
      const reserved = inv?.reservedQty ?? 0;
      const heldForBill = heldByVariant.get(item.variantId) ?? 0;
      const available = roundQty(onHand - reserved + heldForBill);
      if (available < roundQty(item.quantity)) {
        const variant = await client.productVariant.findFirst({
          where: { id: item.variantId, product: { tenantId } },
          select: { sku: true, name: true, product: { select: { name: true } } },
        });
        const label = variant ? `${variant.product.name} — ${variant.name}` : item.variantId;
        throw new BadRequestException(
          `Insufficient stock for ${label}: ${Math.max(0, available)} available, ${item.quantity} requested`,
        );
      }

      if (!blockExpired) continue;

      const lots = await client.inventoryLot.findMany({
        where: {
          tenantId,
          branchId,
          variantId: item.variantId,
          isActive: true,
          quantity: { gt: 0 },
          OR: [{ warehouseId }, { warehouseId: null }],
        },
      });
      if (!lots.length) continue;

      const sellable = filterSellableLots(lots, true);
      const sellableQty = availableQtyOnLots(sellable);
      const lotQty = roundQty(lots.reduce((s, l) => s + l.quantity, 0));
      const unlotted = roundQty(Math.max(0, onHand - lotQty));
      const sellableAvailable = roundQty(sellableQty + unlotted + heldForBill);
      if (sellableAvailable < roundQty(item.quantity)) {
        const variant = await client.productVariant.findFirst({
          where: { id: item.variantId, product: { tenantId } },
          select: { sku: true, name: true, product: { select: { name: true } } },
        });
        const label = variant ? `${variant.product.name} — ${variant.name}` : item.variantId;
        throw new BadRequestException(
          `Insufficient non-expired stock for ${label}: ${Math.max(0, sellableAvailable)} sellable, ${item.quantity} requested (POS Block Expired)`,
        );
      }
    }
  }

  async adjustStock(
    tenantId: string,
    branchId: string,
    userId: string,
    dto: AdjustStockDto,
    tx?: Prisma.TransactionClient,
  ) {
    const effectiveBranch = branchId || await this.resolveBranchId(tenantId, branchId);
    // Inside a caller's transaction EVERY lookup uses that transaction's connection. Using the root client here
    // would borrow a SECOND pooled connection while the first is held: with N concurrent checkouts >= pool size all
    // connections are held and every request waits for another one (pool timeout) - a self-inflicted deadlock.
    const db: DbClient = tx ?? this.prisma;
    const { strategy, blockExpired: tenantBlockExpired, allowNegativeStock } = await this.resolveTenantLotSettings(tenantId, db);
    const warehouseId = await this.resolveWarehouseId(tenantId, effectiveBranch, dto.warehouseId, db);

    const clientRequestId = normalizeClientRequestId(dto.clientRequestId);
    const fingerprint = adjustRequestFingerprint({ ...dto, warehouseId });

    const execute = async (client: Prisma.TransactionClient) => {
      // The variant must be a product of this tenant before any stock, lot or cost row is written (S-F8).
      await assertVariantsInTenant(client, tenantId, [dto.variantId]);
      await client.$queryRaw<{ locked: number }[]>`
        WITH lock_acquired AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(
            hashtext(${`inventory-adjust:${tenantId}:${warehouseId}:${dto.variantId}`})
          )
        )
        SELECT 1::int AS locked FROM lock_acquired
      `;
      // The advisory lock also serializes first writes, when no inventory row exists to lock yet.
      // Row lock to reduce concurrent oversell under multi-cashier load
      const locked = await client.$queryRaw<{ id: string }[]>`
        SELECT id FROM inventory
        WHERE "tenantId" = ${tenantId}
          AND "warehouseId" = ${warehouseId}
          AND "variantId" = ${dto.variantId}
        FOR UPDATE
      `;
      const inventory = locked[0]
        ? await client.inventory.findUnique({ where: { id: locked[0].id } })
        : await client.inventory.findFirst({
            where: { tenantId, warehouseId, variantId: dto.variantId },
          });

      // Check after both locks so a retry sees the winning request's log row.
      if (clientRequestId && inventory) {
        const prior = await client.inventoryLog.findFirst({ where: { tenantId, clientRequestId } });
        if (prior) {
          const decision = decideAdjustReplay(prior, { variantId: dto.variantId, branchId: effectiveBranch, fingerprint });
          if (decision.kind === 'CONFLICT') throw new ConflictException(decision.reason);
          return Object.assign(inventory, { _lotAllocations: [] as never[], _lotId: prior.lotId ?? null, _replayed: true as const });
        }
      }

      const currentQty = inventory?.quantity ?? 0;
      const currentReserved = inventory?.reservedQty ?? 0;
      const currentDamaged = inventory?.damagedQty ?? 0;
      const currentReturned = inventory?.returnedQty ?? 0;
      const qty = Math.abs(dto.quantity);
      const allowNegSale =
        allowNegativeStock && dto.movementType === StockMovementType.SALE;

      const computed = computeStockDelta({
        movementType: dto.movementType,
        quantity: dto.quantity,
        currentQty,
        currentDamaged,
        currentReturned,
        allowNegativeSale: allowNegSale,
      });
      try {
        assertSufficientStock(computed, {
          movementType: dto.movementType,
          quantity: dto.quantity,
          currentQty,
          currentDamaged,
          currentReturned,
          allowNegativeSale: allowNegSale,
        });
      } catch (e) {
        throw new BadRequestException((e as Error).message);
      }

      const { delta, newDamaged, newReturned, finalQty } = computed;
      const expiry = dto.expiryDate ? new Date(dto.expiryDate) : null;
      const manufacture = dto.manufactureDate ? new Date(dto.manufactureDate) : null;

      // --- Lot layer (additive; legacy stock without lots still works) ---
      let primaryLotId: string | undefined = dto.lotId;
      let primaryBatch = dto.batchNumber ?? null;
      let primaryExpiry = expiry;
      let outboundAllocations: { lotId: string; quantity: number; batchNumber: string | null; expiryDate: Date | null; manufactureDate?: Date | null }[] = [];

      if (dto.movementType === StockMovementType.ADJUSTMENT) {
        const adjDelta = finalQty - currentQty;
        if (adjDelta > 0) {
          const lot = await addToLot(client, {
            tenantId,
            branchId: effectiveBranch,
            variantId: dto.variantId,
            quantity: adjDelta,
            batchNumber: dto.batchNumber,
            expiryDate: expiry,
            manufactureDate: manufacture,
            unitCost: dto.unitCost,
            referenceType: dto.referenceType,
            referenceId: dto.referenceId,
            notes: dto.notes,
            lotId: dto.lotId,
            warehouseId,
          });
          primaryLotId = lot?.id;
          primaryBatch = lot?.batchNumber ?? primaryBatch;
          primaryExpiry = lot?.expiryDate ?? primaryExpiry;
        } else if (adjDelta < 0) {
          outboundAllocations = await planLotAllocation(
            client, tenantId, effectiveBranch, dto.variantId, Math.abs(adjDelta), dto.lotId, strategy,
            { blockExpired: false, warehouseId },
          );
          await applyOutboundLots(client, outboundAllocations);
          if (outboundAllocations[0]) {
            primaryLotId = outboundAllocations[0].lotId;
            primaryBatch = outboundAllocations[0].batchNumber;
            primaryExpiry = outboundAllocations[0].expiryDate;
          }
        }
      } else if (isInboundMovement(dto.movementType)) {
        const lot = await addToLot(client, {
          tenantId,
          branchId: effectiveBranch,
          variantId: dto.variantId,
          quantity: qty,
          batchNumber: dto.batchNumber,
          expiryDate: expiry,
          manufactureDate: manufacture,
          unitCost: dto.unitCost,
          referenceType: dto.referenceType,
          referenceId: dto.referenceId,
          notes: dto.notes,
          lotId: dto.lotId,
          warehouseId,
        });
        primaryLotId = lot?.id;
        primaryBatch = lot?.batchNumber ?? primaryBatch;
        primaryExpiry = lot?.expiryDate ?? primaryExpiry;
      } else if (isOutboundMovement(dto.movementType)) {
        // POS Block Expired applies to SALE only; DAMAGE/TRANSFER may still move expired lots.
        const blockExpired = dto.movementType === StockMovementType.SALE && tenantBlockExpired;
        outboundAllocations = await planLotAllocation(
          client, tenantId, effectiveBranch, dto.variantId, qty, dto.lotId, strategy,
          { blockExpired, warehouseId },
        );
        await applyOutboundLots(client, outboundAllocations);
        if (outboundAllocations[0]) {
          primaryLotId = outboundAllocations[0].lotId;
          primaryBatch = outboundAllocations[0].batchNumber;
          primaryExpiry = outboundAllocations[0].expiryDate;
        }
      }

      const updated = inventory
        ? await client.inventory.update({
            where: { id: inventory.id },
            data: {
              quantity: finalQty,
              damagedQty: newDamaged,
              returnedQty: newReturned,
              ...(dto.unitCost != null && dto.unitCost > 0 && isInboundMovement(dto.movementType)
                ? {
                    lastCost: dto.unitCost,
                    avgCost: inventory.quantity > 0
                      ? ((inventory.avgCost * inventory.quantity) + (dto.unitCost * qty)) / (inventory.quantity + qty)
                      : dto.unitCost,
                  }
                : {}),
            },
          })
        : await client.inventory.create({
            data: {
              tenantId,
              branchId: effectiveBranch,
              warehouseId,
              variantId: dto.variantId,
              quantity: finalQty,
              returnedQty: dto.movementType === StockMovementType.RETURN ? qty : 0,
              ...(dto.unitCost != null ? { lastCost: dto.unitCost, avgCost: dto.unitCost } : {}),
            },
          });

      // Keep variant master cost in sync with latest GRN/PO inward cost.
      if (
        dto.movementType === StockMovementType.PURCHASE
        && dto.unitCost != null
        && dto.unitCost > 0
      ) {
        await client.productVariant.updateMany({
          where: { id: dto.variantId, product: { tenantId } },
          data: { costPrice: dto.unitCost },
        });
      }

      // Aggregate ledger row (branch stock)
      await client.inventoryLog.create({
        data: {
          tenantId,
          branchId: effectiveBranch,
          variantId: dto.variantId,
          movementType: dto.movementType,
          quantityChange: roundQty(finalQty - currentQty),
          quantityBefore: currentQty,
          quantityAfter: finalQty,
          reservedBefore: currentReserved,
          reservedAfter: currentReserved,
          damagedBefore: currentDamaged,
          damagedAfter: newDamaged,
          notes: dto.notes,
          referenceId: dto.referenceId,
          referenceType: dto.referenceType,
          batchNumber: primaryBatch ?? undefined,
          expiryDate: primaryExpiry ?? undefined,
          // Avoid double-counting: lot splits get their own LOT_ALLOCATION rows
          lotId: outboundAllocations.length ? undefined : primaryLotId,
          unitCost: dto.unitCost,
          performedBy: userId,
          correlationId: dto.referenceId ?? undefined,
          clientRequestId: clientRequestId ?? undefined,
          requestFingerprint: clientRequestId ? fingerprint : undefined,
        },
      });

      // Per-lot audit rows for FEFO (filter notes=LOT_ALLOCATION in reports if needed)
      for (const a of outboundAllocations) {
        await client.inventoryLog.create({
          data: {
            tenantId,
            branchId: effectiveBranch,
            variantId: dto.variantId,
            movementType: dto.movementType,
            quantityChange: -a.quantity,
            quantityBefore: currentQty,
            quantityAfter: finalQty,
            reservedBefore: currentReserved,
            reservedAfter: currentReserved,
            damagedBefore: currentDamaged,
            damagedAfter: newDamaged,
            notes: 'LOT_ALLOCATION',
            referenceId: dto.referenceId,
            referenceType: dto.referenceType,
            batchNumber: a.batchNumber ?? undefined,
            expiryDate: a.expiryDate ?? undefined,
            lotId: a.lotId,
            performedBy: userId,
            correlationId: dto.referenceId ?? undefined,
          },
        });
      }

      return Object.assign(updated, { _lotAllocations: outboundAllocations, _lotId: primaryLotId ?? null, _replayed: false as const });
    };

    let result: Awaited<ReturnType<typeof execute>>;
    if (tx) {
      result = await execute(tx);
    } else {
      try {
        result = await this.prisma.$transaction(execute);
      } catch (e) {
        if (!(clientRequestId && isClientRequestIdConflict(e))) throw e;
        // Lost a race against the same key: the winner committed, so replay its result.
        result = await this.prisma.$transaction(execute);
      }
    }
    if (result._replayed) return result;

    if (result.quantity <= (result.reorderPoint > 0 ? result.reorderPoint : result.minStockLevel > 0 ? result.minStockLevel : 5)) {
      this.eventEmitter.emit('inventory.low-stock', {
        tenantId,
        branchId: effectiveBranch,
        variantId: dto.variantId,
        quantity: result.quantity,
        reorderPoint: result.reorderPoint,
        minStockLevel: result.minStockLevel,
        reservedQty: result.reservedQty,
      });
    }

    return result;
  }

  async getInventoryLogs(tenantId: string, branchId: string, variantId?: string, query?: PaginationDto) {
    const { skip, take } = getPaginationArgs(query?.page, query?.limit);
    const where = {
      tenantId,
      ...(branchId && { branchId }),
      ...(variantId && { variantId }),
      NOT: { notes: 'LOT_ALLOCATION' },
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.inventoryLog.findMany({
        where,
        skip,
        take,
        include: { variant: { include: { product: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.inventoryLog.count({ where }),
    ]);

    return paginate(data, total, query?.page ?? 1, query?.limit ?? 20);
  }

  async reserveStock(
    tenantId: string,
    branchId: string,
    variantId: string,
    quantity: number,
    sourceType: string,
    sourceId: string,
    userId?: string,
    tx?: Prisma.TransactionClient,
  ) {
    if (quantity <= 0) return;
    const effectiveBranch = branchId || await this.resolveBranchId(tenantId, branchId);
    const { strategy, blockExpired } = await this.resolveTenantLotSettings(tenantId);
    const warehouseId = await this.resolveWarehouseId(tenantId, effectiveBranch);

    const execute = async (client: Prisma.TransactionClient) => {
      const inventory = await client.inventory.findFirst({
        where: { tenantId, warehouseId, variantId },
      });
      const onHand = inventory?.quantity ?? 0;
      const reserved = inventory?.reservedQty ?? 0;
      const available = onHand - reserved;
      if (available < quantity) {
        throw new BadRequestException(`Insufficient available stock (${available} available, ${quantity} requested)`);
      }

      const updated = inventory
        ? await client.inventory.update({
            where: { id: inventory.id },
            data: { reservedQty: { increment: quantity } },
          })
        : await client.inventory.create({
            data: {
              tenantId,
              branchId: effectiveBranch,
              warehouseId,
              variantId,
              quantity: 0,
              reservedQty: quantity,
            },
          });

      await client.inventoryReservation.create({
        data: {
          tenantId,
          branchId: effectiveBranch,
          variantId,
          quantity,
          sourceType,
          sourceId,
          createdBy: userId,
        },
      });

      await reserveLots(
        client, tenantId, effectiveBranch, variantId, quantity, sourceType, sourceId, strategy,
        { blockExpired },
      );

      await client.inventoryLog.create({
        data: {
          tenantId,
          branchId: effectiveBranch,
          variantId,
          movementType: StockMovementType.ADJUSTMENT,
          quantityChange: 0,
          quantityBefore: onHand,
          quantityAfter: onHand,
          reservedBefore: reserved,
          reservedAfter: reserved + quantity,
          damagedBefore: inventory?.damagedQty ?? 0,
          damagedAfter: inventory?.damagedQty ?? 0,
          referenceType: sourceType,
          referenceId: sourceId,
          notes: `Reserved ${quantity} units`,
          performedBy: userId,
        },
      });

      return updated;
    };

    return tx ? execute(tx) : this.prisma.$transaction(execute);
  }

  async releaseReservations(
    tenantId: string,
    sourceType: string,
    sourceId: string,
    consume = false,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;
    const reservations = await client.inventoryReservation.findMany({
      where: { tenantId, sourceType, sourceId, status: InventoryReservationStatus.ACTIVE },
    });
    if (!reservations.length) return { released: 0 };

    const execute = async (c: Prisma.TransactionClient) => {
      for (const r of reservations) {
        // Prefer the warehouse that holds this reservation's stock (default branch warehouse)
        const warehouseId = await this.resolveWarehouseId(tenantId, r.branchId);
        const inv = await c.inventory.findFirst({
          where: { tenantId, warehouseId, variantId: r.variantId },
        }) ?? await c.inventory.findFirst({
          where: { tenantId, branchId: r.branchId, variantId: r.variantId },
        });
        if (inv) {
          await c.inventory.update({
            where: { id: inv.id },
            data: { reservedQty: { decrement: Math.min(r.quantity, inv.reservedQty) } },
          });
        }
        await c.inventoryReservation.update({
          where: { id: r.id },
          data: {
            status: consume ? InventoryReservationStatus.CONSUMED : InventoryReservationStatus.RELEASED,
            releasedAt: new Date(),
          },
        });
      }
      await releaseLotReservations(c, tenantId, sourceType, sourceId, consume);
    };

    if (tx) {
      await execute(tx);
    } else {
      await this.prisma.$transaction(execute);
    }
    return { released: reservations.length };
  }

  async getLedgerSummary(tenantId: string, branchId: string) {
    const rows = await this.prisma.inventory.findMany({
      where: { tenantId, ...(branchId && { branchId }) },
      include: { variant: { include: { product: true } } },
    });
    const totals = rows.reduce(
      (acc, r) => {
        acc.onHand += r.quantity;
        acc.reserved += r.reservedQty;
        acc.damaged += r.damagedQty;
        acc.returned += r.returnedQty;
        acc.available += Math.max(0, r.quantity - r.reservedQty);
        acc.value += r.quantity * (r.avgCost || r.variant.costPrice || 0);
        return acc;
      },
      { onHand: 0, reserved: 0, available: 0, damaged: 0, returned: 0, value: 0, skuCount: rows.length },
    );
    return totals;
  }

  async getAbcAnalysis(tenantId: string, branchId: string) {
    const items = await this.prisma.inventory.findMany({
      where: { tenantId, ...(branchId && { branchId }) },
      include: { variant: { include: { product: true, saleItems: { take: 100, orderBy: { createdAt: 'desc' } } } } },
    });
    const scored = items.map((item) => {
      const revenue = item.variant.saleItems.reduce((s, si) => s + si.total, 0);
      const qty = item.quantity;
      return {
        variantId: item.variantId,
        sku: item.variant.sku,
        name: `${item.variant.product.name} — ${item.variant.name}`,
        quantity: qty,
        revenue,
        value: qty * (item.avgCost || item.variant.costPrice || 0),
      };
    }).sort((a, b) => b.revenue - a.revenue);

    const totalRevenue = scored.reduce((s, i) => s + i.revenue, 0) || 1;
    let cumulative = 0;
    return scored.map((item) => {
      cumulative += item.revenue;
      const pct = (cumulative / totalRevenue) * 100;
      const grade = pct <= 80 ? 'A' : pct <= 95 ? 'B' : 'C';
      return { ...item, cumulativePct: Math.round(pct * 10) / 10, grade };
    });
  }

  async getDeadStock(tenantId: string, branchId: string, days = 90) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const items = await this.prisma.inventory.findMany({
      where: { tenantId, ...(branchId && { branchId }), quantity: { gt: 0 } },
      include: {
        variant: {
          include: {
            product: true,
            saleItems: { where: { createdAt: { gte: cutoff } }, take: 1 },
          },
        },
      },
    });
    return items
      .filter((i) => i.variant.saleItems.length === 0)
      .map((i) => ({
        variantId: i.variantId,
        sku: i.variant.sku,
        name: `${i.variant.product.name} — ${i.variant.name}`,
        quantity: i.quantity,
        value: i.quantity * (i.avgCost || i.variant.costPrice || 0),
        daysIdle: days,
      }))
      .sort((a, b) => b.value - a.value);
  }

  async getStockAging(tenantId: string, branchId: string) {
    const logs = await this.prisma.inventoryLog.findMany({
      where: {
        tenantId,
        ...(branchId && { branchId }),
        movementType: { in: [StockMovementType.PURCHASE, StockMovementType.OPENING_STOCK] },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: { variant: { include: { product: true } } },
    });
    const now = Date.now();
    const buckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
    const details: { name: string; sku: string; ageDays: number; qty: number }[] = [];

    for (const log of logs) {
      const ageDays = Math.floor((now - log.createdAt.getTime()) / 86400000);
      const qty = log.quantityAfter;
      if (ageDays <= 30) buckets['0-30'] += qty;
      else if (ageDays <= 60) buckets['31-60'] += qty;
      else if (ageDays <= 90) buckets['61-90'] += qty;
      else buckets['90+'] += qty;
      details.push({
        name: `${log.variant.product.name} — ${log.variant.name}`,
        sku: log.variant.sku,
        ageDays,
        qty,
      });
    }
    return { buckets, details: details.slice(0, 50) };
  }

  async getReservations(tenantId: string, branchId: string) {
    return this.prisma.inventoryReservation.findMany({
      where: {
        tenantId,
        ...(branchId && { branchId }),
        status: InventoryReservationStatus.ACTIVE,
      },
      include: { variant: { include: { product: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ───────────────────────── Stock take (cycle count) ─────────────────────────

  /**
   * Starts a count: freezes the system quantity (and cost) of every item in scope (the whole branch, or one
   * category / aisle). Nothing is counted yet, so no item looks "counted" by accident.
   */
  async createStockCountSession(
    tenantId: string,
    branchId: string,
    userId: string,
    opts: { notes?: string; blind?: boolean; categoryId?: string } = {},
  ) {
    const effectiveBranch = branchId || (await this.resolveBranchId(tenantId, branchId));
    const warehouseId = await this.resolveWarehouseId(tenantId, effectiveBranch, undefined, this.prisma);
    const open = await this.prisma.stockCountSession.count({
      where: { tenantId, branchId: effectiveBranch, status: StockCountStatus.IN_PROGRESS, categoryId: opts.categoryId ?? null },
    });
    if (open > 0) {
      throw new ConflictException(
        opts.categoryId
          ? 'A count for this category is already in progress. Finish or cancel it first.'
          : 'A full count is already in progress. Finish or cancel it first.',
      );
    }
    const stock = await this.prisma.inventory.findMany({
      where: {
        tenantId,
        branchId: effectiveBranch,
        warehouseId,
        ...(opts.categoryId ? { variant: { product: { categoryId: opts.categoryId } } } : {}),
      },
      select: {
        variantId: true,
        quantity: true,
        avgCost: true,
        lastCost: true,
        variant: { select: { costPrice: true } },
      },
    });
    if (!stock.length) throw new BadRequestException('There is no stock in this scope to count.');
    return this.prisma.stockCountSession.create({
      data: {
        tenantId,
        branchId: effectiveBranch,
        warehouseId,
        countedBy: userId,
        notes: opts.notes?.trim() || undefined,
        blind: !!opts.blind,
        categoryId: opts.categoryId || undefined,
        status: StockCountStatus.IN_PROGRESS,
        lines: {
          create: stock.map((s) => ({
            variantId: s.variantId,
            systemQty: s.quantity,
            countedQty: 0,
            counted: false,
            variance: 0,
            unitCost: s.avgCost > 0 ? s.avgCost : s.lastCost > 0 ? s.lastCost : (s.variant?.costPrice ?? 0),
          })),
        },
      },
      select: { id: true, status: true, blind: true, categoryId: true, notes: true, createdAt: true },
    });
  }

  /** Recent counts with their progress (no lines: a full-shop count can have thousands). */
  async getStockCountSessions(tenantId: string, branchId: string) {
    const effectiveBranch = branchId || (await this.resolveBranchId(tenantId, branchId));
    const sessions = await this.prisma.stockCountSession.findMany({
      where: { tenantId, branchId: effectiveBranch },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    if (!sessions.length) return [];
    const grouped = await this.prisma.stockCountLine.groupBy({
      by: ['sessionId', 'counted'],
      where: { sessionId: { in: sessions.map((s) => s.id) } },
      _count: { _all: true },
    });
    const categories = sessions.some((s) => s.categoryId)
      ? await this.prisma.category.findMany({
          where: { tenantId, id: { in: sessions.map((s) => s.categoryId).filter((x): x is string => !!x) } },
          select: { id: true, name: true },
        })
      : [];
    const catName = new Map(categories.map((c) => [c.id, c.name]));
    return sessions.map((s) => {
      const total = grouped.filter((g) => g.sessionId === s.id).reduce((a, g) => a + g._count._all, 0);
      const counted = grouped.find((g) => g.sessionId === s.id && g.counted)?._count._all ?? 0;
      return {
        id: s.id,
        status: s.status,
        blind: s.blind,
        notes: s.notes,
        categoryName: s.categoryId ? catName.get(s.categoryId) ?? 'Category' : null,
        createdAt: s.createdAt,
        postedAt: s.postedAt,
        lines: total,
        counted,
        progressPercent: total ? Math.round((counted / total) * 100) : 0,
      };
    });
  }

  /**
   * One count with every line. A blind count that is still open hides the system quantity and the variance
   * from people who may not see them (counters count what is on the shelf, not what the system expects).
   */
  async getStockCountSession(tenantId: string, branchId: string, id: string, canSeeSystem: boolean) {
    const session = await this.prisma.stockCountSession.findFirst({
      where: { id, tenantId, ...(branchId ? { branchId } : {}) },
      include: {
        lines: {
          include: {
            variant: {
              select: {
                sku: true,
                barcode: true,
                name: true,
                product: { select: { name: true, unit: true, category: { select: { name: true } } } },
              },
            },
          },
        },
      },
    });
    if (!session) throw new NotFoundException('Stock count not found');
    const hide = session.blind && session.status === StockCountStatus.IN_PROGRESS && !canSeeSystem;
    const rows = session.lines
      .map((l) => ({
        id: l.id,
        variantId: l.variantId,
        productName: l.variant.product?.name ?? l.variant.name,
        variantName: l.variant.name,
        sku: l.variant.sku,
        barcode: l.variant.barcode,
        unit: l.variant.product?.unit ?? null,
        categoryName: l.variant.product?.category?.name ?? null,
        systemQty: hide ? null : l.systemQty,
        countedQty: l.counted ? l.countedQty : null,
        counted: l.counted,
        variance: hide ? null : l.counted ? lineVariance(l.systemQty, l.countedQty) : null,
        unitCost: hide ? null : l.unitCost,
        note: l.note,
      }))
      .sort((a, b) => a.productName.localeCompare(b.productName));
    return {
      id: session.id,
      status: session.status,
      blind: session.blind,
      hidden: hide,
      notes: session.notes,
      createdAt: session.createdAt,
      postedAt: session.postedAt,
      summary: hide
        ? null
        : summarizeCount(session.lines.map((l) => ({ systemQty: l.systemQty, countedQty: l.countedQty, counted: l.counted, unitCost: l.unitCost }))),
      progress: {
        lines: session.lines.length,
        counted: session.lines.filter((l) => l.counted).length,
      },
      lines: rows,
    };
  }

  /** Saves counted quantities (a scan / keystroke at a time or in a batch). Only an open count takes counts. */
  async saveStockCountLines(tenantId: string, branchId: string, id: string, entries: CountEntry[]) {
    const session = await this.prisma.stockCountSession.findFirst({
      where: { id, tenantId, ...(branchId ? { branchId } : {}) },
      select: { id: true, status: true },
    });
    if (!session) throw new NotFoundException('Stock count not found');
    if (!isOpenCount(session.status)) throw new BadRequestException('This count is closed.');
    if (!entries.length) return { saved: 0 };
    if (entries.length > 500) throw new BadRequestException('Send at most 500 counts at a time.');
    for (const e of entries) {
      const err = countEntryError(e);
      if (err) throw new BadRequestException(err);
    }
    // The last value for an item in this request wins.
    const byVariant = new Map(entries.map((e) => [e.variantId, e]));
    let saved = 0;
    await this.prisma.$transaction(async (tx) => {
      for (const e of byVariant.values()) {
        const line = await tx.stockCountLine.findFirst({ where: { sessionId: id, variantId: e.variantId }, select: { id: true, systemQty: true } });
        if (!line) throw new BadRequestException('An item is not part of this count.');
        await tx.stockCountLine.update({
          where: { id: line.id },
          data: {
            countedQty: round3(e.countedQty),
            counted: true,
            variance: lineVariance(line.systemQty, e.countedQty),
            ...(e.note !== undefined ? { note: e.note?.trim() || null } : {}),
          },
        });
        saved += 1;
      }
    });
    return { saved };
  }

  /**
   * Posts the count: every variance is applied to the stock as an ADJUSTMENT referenced to this count (so the ledger
   * shows who / which count / why), relative to what is on hand now. Needs the count to be open; posting twice is
   * refused, and each line's adjustment is idempotent so a retry after a timeout cannot adjust twice.
   */
  async postStockCount(
    tenantId: string,
    branchId: string,
    userId: string,
    id: string,
    opts: { uncountedAsZero?: boolean; note?: string } = {},
  ) {
    const session = await this.prisma.stockCountSession.findFirst({
      where: { id, tenantId, ...(branchId ? { branchId } : {}) },
      include: { lines: true },
    });
    if (!session) throw new NotFoundException('Stock count not found');
    if (!isOpenCount(session.status)) throw new BadRequestException('This count is already closed.');
    const uncountedAsZero = !!opts.uncountedAsZero;
    if (!uncountedAsZero && !session.lines.some((l) => l.counted)) {
      throw new BadRequestException('Nothing has been counted yet.');
    }
    const warehouseId = session.warehouseId ?? (await this.resolveWarehouseId(tenantId, session.branchId, undefined, this.prisma));
    const summary = summarizeCount(
      session.lines.map((l) => ({ systemQty: l.systemQty, countedQty: l.countedQty, counted: l.counted, unitCost: l.unitCost })),
      uncountedAsZero,
    );

    const result = await this.prisma.$transaction(
      async (tx) => {
        // Claim the count: a second post (double click, two managers) finds it closed and stops here.
        const claimed = await tx.stockCountSession.updateMany({
          where: { id, tenantId, status: { in: [StockCountStatus.IN_PROGRESS, StockCountStatus.DRAFT] } },
          data: { status: StockCountStatus.POSTED, postedAt: new Date(), postedBy: userId },
        });
        if (claimed.count !== 1) throw new ConflictException('This count was already posted.');
        let adjusted = 0;
        for (const l of session.lines) {
          const current = await tx.inventory.findFirst({ where: { tenantId, warehouseId, variantId: l.variantId }, select: { quantity: true } });
          const plan = plannedAdjustment(
            { systemQty: l.systemQty, countedQty: l.countedQty, counted: l.counted, unitCost: l.unitCost },
            current?.quantity ?? 0,
            uncountedAsZero,
          );
          if (!plan) continue;
          await this.adjustStock(
            tenantId,
            session.branchId,
            userId,
            {
              variantId: l.variantId,
              quantity: plan.newQty,
              movementType: StockMovementType.ADJUSTMENT,
              referenceType: 'StockCount',
              referenceId: session.id,
              notes: `Stock take${opts.note?.trim() ? `: ${opts.note.trim()}` : ''}${l.note ? ` (${l.note})` : ''}`.slice(0, 250),
              warehouseId,
              clientRequestId: `sc-${session.id}-${l.id}`.slice(0, 64),
            },
            tx,
          );
          adjusted += 1;
        }
        await tx.auditLog.create({
          data: {
            tenantId,
            userId,
            action: 'STOCK_COUNT_POSTED',
            resource: 'stock_count',
            resourceId: session.id,
            newData: { adjustedLines: adjusted, uncountedAsZero, ...summary, note: opts.note ?? null } as Prisma.InputJsonValue,
          },
        });
        return { adjusted };
      },
      { timeout: 300_000, maxWait: 15_000 },
    );
    return { id: session.id, status: StockCountStatus.POSTED, adjustedLines: result.adjusted, summary };
  }

  async cancelStockCount(tenantId: string, branchId: string, userId: string, id: string) {
    const claimed = await this.prisma.stockCountSession.updateMany({
      where: { id, tenantId, ...(branchId ? { branchId } : {}), status: { in: [StockCountStatus.IN_PROGRESS, StockCountStatus.DRAFT] } },
      data: { status: StockCountStatus.CANCELLED },
    });
    if (claimed.count !== 1) throw new BadRequestException('Only a count that is still open can be cancelled.');
    await this.prisma.auditLog.create({
      data: { tenantId, userId, action: 'STOCK_COUNT_CANCELLED', resource: 'stock_count', resourceId: id },
    });
    return { id, status: StockCountStatus.CANCELLED };
  }

  // ───────────────────────── Valuation, reorder plan, expired write-off ─────────────────────────

  /** Stock value at cost and at retail for the branch (by category, with the biggest items). */
  async getValuation(tenantId: string, branchId: string, categoryId?: string) {
    const effectiveBranch = branchId || (await this.resolveBranchId(tenantId, branchId));
    const rows = await this.prisma.inventory.findMany({
      where: {
        tenantId,
        branchId: effectiveBranch,
        ...(categoryId ? { variant: { product: { categoryId } } } : {}),
      },
      select: {
        variantId: true,
        quantity: true,
        avgCost: true,
        lastCost: true,
        variant: {
          select: {
            sku: true,
            costPrice: true,
            sellingPrice: true,
            product: { select: { name: true, categoryId: true, category: { select: { name: true } } } },
          },
        },
      },
      take: 50_000,
    });
    // The same item can sit in several warehouses of the branch: value it once, quantities added up.
    const byVariant = new Map<string, ValuationRow>();
    for (const r of rows) {
      const cur = byVariant.get(r.variantId);
      if (cur) {
        cur.quantity += r.quantity;
        if (r.avgCost > 0 && cur.avgCost <= 0) cur.avgCost = r.avgCost;
        if (r.lastCost > 0 && cur.lastCost <= 0) cur.lastCost = r.lastCost;
      } else {
        byVariant.set(r.variantId, {
          variantId: r.variantId,
          productName: r.variant.product?.name ?? r.variant.sku,
          sku: r.variant.sku,
          categoryId: r.variant.product?.categoryId ?? null,
          categoryName: r.variant.product?.category?.name ?? null,
          quantity: r.quantity,
          avgCost: r.avgCost,
          lastCost: r.lastCost,
          cardCost: r.variant.costPrice ?? 0,
          sellingPrice: r.variant.sellingPrice ?? 0,
        });
      }
    }
    return { asOf: new Date().toISOString(), ...buildValuation([...byVariant.values()]) };
  }

  /**
   * What to reorder: items that are out, below their reorder point, or will run out before a delivery could arrive
   * (from the last 30 days of sales). Stock already on order counts as stock. Each line carries the preferred
   * supplier, its lead time, minimum order and last buying price, so draft purchase orders can be made per supplier.
   */
  async getReorderPlan(tenantId: string, branchId: string) {
    const effectiveBranch = branchId || (await this.resolveBranchId(tenantId, branchId));
    const lookbackDays = 30;
    const since = new Date(Date.now() - lookbackDays * 86_400_000);

    const [stock, sold, onOrderRows] = await Promise.all([
      this.prisma.inventory.findMany({
        where: { tenantId, branchId: effectiveBranch },
        select: {
          variantId: true,
          quantity: true,
          reservedQty: true,
          reorderPoint: true,
          maxStockLevel: true,
          avgCost: true,
          lastCost: true,
          variant: {
            select: {
              sku: true,
              name: true,
              costPrice: true,
              product: { select: { name: true, unit: true, allowDecimalSelling: true, category: { select: { name: true } } } },
            },
          },
        },
        take: 20_000,
      }),
      this.prisma.saleItem.groupBy({
        by: ['variantId'],
        where: {
          variantId: { not: null },
          sale: { tenantId, branchId: effectiveBranch, status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] }, invoiceDate: { gte: since } },
        },
        _sum: { quantity: true },
      }),
      this.prisma.purchaseOrderItem.findMany({
        where: {
          purchase: {
            tenantId,
            OR: [{ branchId: effectiveBranch }, { branchId: null }],
            status: { in: ['PENDING_APPROVAL', 'SENT', 'CONFIRMED', 'PARTIALLY_RECEIVED'] },
          },
        },
        select: { variantId: true, orderedQty: true, freeQty: true, receivedQty: true },
      }),
    ]);

    const dailyByVariant = new Map<string, number>();
    for (const s of sold) if (s.variantId) dailyByVariant.set(s.variantId, (s._sum.quantity ?? 0) / lookbackDays);
    const onOrderByVariant = new Map<string, number>();
    for (const o of onOrderRows) {
      const out = Math.max(0, (o.orderedQty ?? 0) + (o.freeQty ?? 0) - (o.receivedQty ?? 0));
      onOrderByVariant.set(o.variantId, (onOrderByVariant.get(o.variantId) ?? 0) + out);
    }

    // One row per item (several warehouses add up).
    type Agg = { variantId: string; onHand: number; reserved: number; reorderPoint: number; maxStock: number; avgCost: number; lastCost: number; row: (typeof stock)[number] };
    const agg = new Map<string, Agg>();
    for (const r of stock) {
      const cur = agg.get(r.variantId);
      if (cur) {
        cur.onHand += r.quantity;
        cur.reserved += r.reservedQty;
        cur.reorderPoint = Math.max(cur.reorderPoint, r.reorderPoint);
        cur.maxStock = Math.max(cur.maxStock, r.maxStockLevel);
      } else {
        agg.set(r.variantId, { variantId: r.variantId, onHand: r.quantity, reserved: r.reservedQty, reorderPoint: r.reorderPoint, maxStock: r.maxStockLevel, avgCost: r.avgCost, lastCost: r.lastCost, row: r });
      }
    }

    const candidates = [...agg.values()].filter((a) => {
      const daily = dailyByVariant.get(a.variantId) ?? 0;
      return a.reorderPoint > 0 || a.maxStock > 0 || daily > 0 || a.onHand <= 0;
    });
    const assignments = candidates.length
      ? await this.prisma.supplierProductAssignment.findMany({
          where: { tenantId, isActive: true, variantId: { in: candidates.map((c) => c.variantId) } },
          include: { supplier: { select: { id: true, name: true } } },
          orderBy: [{ isPreferred: 'desc' }, { updatedAt: 'desc' }],
        })
      : [];
    const supplierOf = new Map<string, (typeof assignments)[number]>();
    for (const a of assignments) if (!supplierOf.has(a.variantId)) supplierOf.set(a.variantId, a);

    const lines = candidates
      .map((a) => {
        const asg = supplierOf.get(a.variantId);
        const daily = dailyByVariant.get(a.variantId) ?? 0;
        const onOrder = onOrderByVariant.get(a.variantId) ?? 0;
        const available = Math.round((a.onHand - a.reserved) * 1000) / 1000;
        const verdict = reorderVerdict({
          available,
          onOrder,
          reorderPoint: a.reorderPoint,
          maxStock: a.maxStock,
          dailySales: daily,
          leadTimeDays: asg?.leadTimeDays ?? 3,
          minOrderQty: asg?.minOrderQty ?? null,
          wholeUnits: !a.row.variant.product?.allowDecimalSelling,
        });
        const unitCost = asg?.lastBuyingPrice ?? (a.avgCost > 0 ? a.avgCost : a.lastCost > 0 ? a.lastCost : (a.row.variant.costPrice ?? 0));
        return {
          variantId: a.variantId,
          productName: a.row.variant.product?.name ?? a.row.variant.name,
          variantName: a.row.variant.name,
          sku: a.row.variant.sku,
          unit: a.row.variant.product?.unit ?? null,
          categoryName: a.row.variant.product?.category?.name ?? null,
          onHand: a.onHand,
          available,
          onOrder,
          reorderPoint: a.reorderPoint,
          dailySales: Math.round(daily * 100) / 100,
          daysOfCover: verdict.daysOfCover,
          status: verdict.status,
          suggestedQty: verdict.suggestedQty,
          supplierId: asg?.supplier.id ?? null,
          supplierName: asg?.supplier.name ?? null,
          leadTimeDays: asg?.leadTimeDays ?? null,
          minOrderQty: asg?.minOrderQty ?? null,
          unitCost: Math.round(unitCost * 100) / 100,
        };
      })
      .filter((l) => l.status !== 'OK' && l.suggestedQty > 0);
    const rank = { OUT: 0, COVER_LOW: 1, BELOW_POINT: 2, OK: 3 } as const;
    lines.sort((x, y) => rank[x.status] - rank[y.status] || (x.daysOfCover ?? 999) - (y.daysOfCover ?? 999));
    return { lookbackDays, lines: lines.slice(0, 500) };
  }

  /**
   * Writes off expired stock as DAMAGE, lot by lot (through the same path as a manual lot disposal, so approvals,
   * the ledger and lot quantities stay consistent). `lotIds` limits it; without it every expired lot of the branch.
   */
  async writeOffExpired(
    tenantId: string,
    branchId: string,
    userId: string,
    userRoles: string[],
    opts: { lotIds?: string[]; note?: string } = {},
  ) {
    const effectiveBranch = branchId || (await this.resolveBranchId(tenantId, branchId));
    const lots = await this.prisma.inventoryLot.findMany({
      where: {
        tenantId,
        branchId: effectiveBranch,
        isActive: true,
        quantity: { gt: 0 },
        expiryDate: { lt: startOfLocalDay(new Date()) },
        ...(opts.lotIds?.length ? { id: { in: opts.lotIds } } : {}),
      },
      select: { id: true, quantity: true, unitCost: true, batchNumber: true },
      orderBy: { expiryDate: 'asc' },
      take: 200,
    });
    const results: { lotId: string; status: string; quantity: number; value: number }[] = [];
    let written = 0;
    let value = 0;
    for (const lot of lots) {
      try {
        const r = await this.adjustLot(
          tenantId,
          effectiveBranch,
          userId,
          { lotId: lot.id, quantity: lot.quantity, movementType: StockMovementType.DAMAGE, notes: `Expired write-off${opts.note?.trim() ? `: ${opts.note.trim()}` : ''}`.slice(0, 250) },
          userRoles,
        );
        const status = (r as { status?: string }).status ?? 'applied';
        results.push({ lotId: lot.id, status, quantity: lot.quantity, value: Math.round(lot.quantity * (lot.unitCost || 0) * 100) / 100 });
        if (status === 'applied') {
          written += 1;
          value += lot.quantity * (lot.unitCost || 0);
        }
      } catch (e) {
        results.push({ lotId: lot.id, status: `failed: ${(e as Error).message}`.slice(0, 120), quantity: lot.quantity, value: 0 });
      }
    }
    return {
      lots: lots.length,
      writtenOff: written,
      pendingApproval: results.filter((r) => r.status !== 'applied' && !r.status.startsWith('failed')).length,
      failed: results.filter((r) => r.status.startsWith('failed')).length,
      writtenOffValue: Math.round(value * 100) / 100,
      results,
    };
  }

  // ───────────────────────── Stock balance (movement summary) ─────────────────────────

  /**
   * Opening, movements and closing per item for a period, from the inventory ledger, and which items do not
   * balance (a hole in the ledger, or stock that changed without a ledger entry).
   */
  async getStockBalance(
    tenantId: string,
    branchId: string,
    q: { from: string; to: string; categoryId?: string; search?: string; includeIdle?: boolean; onlyIssues?: boolean },
  ) {
    const range = parseDayRange(q.from, q.to);
    if (!range) throw new BadRequestException('Choose a valid period (from the start day to the end day, at most a year).');
    const effectiveBranch = branchId || (await this.resolveBranchId(tenantId, branchId));
    const { start, endExclusive } = range;
    const now = new Date();
    const reachesNow = endExclusive.getTime() > now.getTime();

    // Items in scope (category / search) first, so the ledger query only looks at them.
    const words = (q.search ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 4);
    const scoped = q.categoryId || words.length;
    const scopeIds = scoped
      ? (
          await this.prisma.productVariant.findMany({
            where: {
              product: { tenantId, ...(q.categoryId ? { categoryId: q.categoryId } : {}) },
              ...(words.length
                ? { AND: words.map((w) => ({ OR: [{ sku: { contains: w, mode: 'insensitive' as const } }, { barcode: { contains: w, mode: 'insensitive' as const } }, { name: { contains: w, mode: 'insensitive' as const } }, { product: { name: { contains: w, mode: 'insensitive' as const } } }] })) }
                : {}),
            },
            select: { id: true },
            take: 5000,
          })
        ).map((v) => v.id)
      : null;
    if (scopeIds && !scopeIds.length) return { from: q.from, to: q.to, approximate: false, includesNow: reachesNow, totals: summarizeBalance([]), rows: [] };
    const scopeSql = scopeIds ? Prisma.sql`AND "variantId" IN (${Prisma.join(scopeIds)})` : Prisma.empty;
    const base = Prisma.sql`FROM inventory_logs
      WHERE "tenantId" = ${tenantId} AND "branchId" = ${effectiveBranch}
        AND "createdAt" >= ${start} AND "createdAt" < ${endExclusive}
        AND COALESCE("notes", '') <> 'LOT_ALLOCATION' ${scopeSql}`;

    const [sums, firsts, lasts, warehouses, onHand] = await Promise.all([
      this.prisma.$queryRaw<{ variantId: string; movementType: string; qty: number }[]>(
        Prisma.sql`SELECT "variantId", "movementType"::text AS "movementType", SUM("quantityChange")::float8 AS qty ${base} GROUP BY 1, 2`,
      ),
      this.prisma.$queryRaw<{ variantId: string; quantityBefore: number }[]>(
        Prisma.sql`SELECT DISTINCT ON ("variantId") "variantId", "quantityBefore"::float8 AS "quantityBefore" ${base} ORDER BY "variantId", "createdAt" ASC, "id" ASC`,
      ),
      this.prisma.$queryRaw<{ variantId: string; quantityAfter: number }[]>(
        Prisma.sql`SELECT DISTINCT ON ("variantId") "variantId", "quantityAfter"::float8 AS "quantityAfter" ${base} ORDER BY "variantId", "createdAt" DESC, "id" DESC`,
      ),
      this.prisma.warehouse.count({ where: { tenantId, branchId: effectiveBranch } }),
      reachesNow
        ? this.prisma.inventory.groupBy({
            by: ['variantId'],
            where: { tenantId, branchId: effectiveBranch, ...(scopeIds ? { variantId: { in: scopeIds } } : {}) },
            _sum: { quantity: true },
          })
        : Promise.resolve(null),
    ]);

    const current = onHand ? new Map(onHand.map((r) => [r.variantId, r._sum.quantity ?? 0])) : null;
    let rows = buildBalanceRows({
      sums,
      firsts,
      lasts,
      current,
      approximate: warehouses > 1,
      includeIdle: !!q.includeIdle,
    });
    if (q.onlyIssues) rows = rows.filter((r) => r.status !== 'OK');
    const totals = summarizeBalance(rows);

    // Biggest problems first, then the busiest items.
    rows.sort((a, b) => (a.status === 'OK' ? 1 : 0) - (b.status === 'OK' ? 1 : 0) || Math.abs(b.sold) + Math.abs(b.received) - (Math.abs(a.sold) + Math.abs(a.received)));
    const shown = rows.slice(0, 1000);
    const variants = shown.length
      ? await this.prisma.productVariant.findMany({
          where: { id: { in: shown.map((r) => r.variantId) } },
          select: { id: true, sku: true, barcode: true, name: true, product: { select: { name: true, unit: true, category: { select: { name: true } } } } },
        })
      : [];
    const vById = new Map(variants.map((v) => [v.id, v]));
    return {
      from: q.from,
      to: q.to,
      approximate: warehouses > 1,
      includesNow: reachesNow,
      truncated: rows.length > shown.length,
      totals,
      rows: shown.map((r) => {
        const v = vById.get(r.variantId);
        return {
          ...r,
          productName: v?.product?.name ?? v?.name ?? 'Item',
          sku: v?.sku ?? '',
          barcode: v?.barcode ?? null,
          unit: v?.product?.unit ?? null,
          categoryName: v?.product?.category?.name ?? null,
        };
      }),
    };
  }

  private async resolveBranchId(tenantId: string, branchId: string) {
    if (branchId) return branchId;
    const branch = await this.prisma.branch.findFirst({ where: { tenantId }, select: { id: true } });
    return branch?.id ?? '';
  }

  async enrichTransfers<T extends { id: string; toBranchId: string }>(transfers: T[]) {
    const toBranchIds = [...new Set(transfers.map((t) => t.toBranchId))];
    const toBranches = toBranchIds.length
      ? await this.prisma.branch.findMany({
          where: { id: { in: toBranchIds } },
          select: { id: true, name: true, code: true },
        })
      : [];
    const toMap = new Map(toBranches.map((b) => [b.id, b]));

    const transferIds = transfers.map((t) => t.id);
    const workflows = transferIds.length
      ? await this.prisma.workflowInstance.findMany({
          where: { entityType: 'StockTransfer', entityId: { in: transferIds } },
          include: {
            definition: { include: { steps: { orderBy: { stepOrder: 'asc' } } } },
            tasks: { orderBy: { stepOrder: 'asc' } },
          },
        })
      : [];
    const wfMap = new Map(workflows.map((w) => [w.entityId, w]));

    return transfers.map((t) => ({
      ...t,
      toBranch: toMap.get(t.toBranchId) ?? null,
      workflow: wfMap.get(t.id) ?? null,
    }));
  }

  async createTransfer(tenantId: string, fromBranchId: string, userId: string, dto: CreateTransferDto, userRoles: string[] = []) {
    if (!dto.items?.length) throw new BadRequestException('At least one item is required');
    // Body ids must be this tenant's (S-F8): variants, and a source branch named in the body.
    await assertVariantsInTenant(this.prisma, tenantId, dto.items.map((i) => i.variantId));
    if (dto.fromBranchId && !(await this.prisma.branch.findFirst({ where: { id: dto.fromBranchId, tenantId }, select: { id: true } }))) {
      throw new NotFoundException('Source branch not found');
    }

    const effectiveFrom = await this.resolveBranchId(tenantId, dto.fromBranchId || fromBranchId);
    if (!effectiveFrom) throw new BadRequestException('Source branch is required');

    const fromWarehouseId = await this.resolveWarehouseId(tenantId, effectiveFrom, dto.fromWarehouseId);
    let toBranchId = dto.toBranchId;
    let toWarehouseId = dto.toWarehouseId;

    if (toWarehouseId) {
      const toWh = await this.prisma.warehouse.findFirst({
        where: { id: toWarehouseId, tenantId, isActive: true },
      });
      if (!toWh) throw new NotFoundException('Destination warehouse not found');
      if (toBranchId && toWh.branchId !== toBranchId) {
        throw new BadRequestException('Destination warehouse does not belong to the destination branch');
      }
      toBranchId = toWh.branchId;
      toWarehouseId = toWh.id;
    } else {
      const toBranch = await this.prisma.branch.findFirst({ where: { id: toBranchId, tenantId } });
      if (!toBranch) throw new NotFoundException('Destination branch not found');
      toWarehouseId = await this.resolveWarehouseId(tenantId, toBranchId);
    }

    if (fromWarehouseId === toWarehouseId) {
      throw new BadRequestException('Cannot transfer to the same warehouse. Choose a different destination.');
    }

    const toBranch = await this.prisma.branch.findFirst({ where: { id: toBranchId, tenantId } });
    if (!toBranch) throw new NotFoundException('Destination branch not found');

    const transfer = await this.prisma.stockTransfer.create({
      data: {
        tenantId,
        fromBranchId: effectiveFrom,
        toBranchId,
        fromWarehouseId,
        toWarehouseId,
        notes: dto.notes,
        requestedBy: userId,
        ...(bypassesWorkflowApproval(userRoles) ? { approvedBy: userId } : {}),
        items: {
          create: dto.items.map((item) => ({
            variantId: item.variantId,
            requestedQty: item.requestedQty,
          })),
        },
      },
      include: {
        items: { include: { variant: { include: { product: true } } } },
        fromBranch: { select: { id: true, name: true, code: true } },
        fromWarehouse: { select: { id: true, name: true, code: true } },
        toWarehouse: { select: { id: true, name: true, code: true } },
      },
    });

    const [enriched] = await this.enrichTransfers([transfer]);

    if (!bypassesWorkflowApproval(userRoles)) {
      await this.workflowService.start(tenantId, userId, {
        key: 'stock_transfer',
        entityType: 'StockTransfer',
        entityId: transfer.id,
        metadata: {
          reference: `TRF-${transfer.id.slice(0, 8).toUpperCase()}`,
          fromBranchId: effectiveFrom,
          toBranchId,
          fromWarehouseId,
          toWarehouseId,
          toBranchName: toBranch.name,
          itemCount: dto.items.length,
        },
      });
    }

    return enriched;
  }

  async getTransfers(tenantId: string, branchId: string) {
    const where = branchId
      ? { tenantId, OR: [{ fromBranchId: branchId }, { toBranchId: branchId }] }
      : { tenantId };

    const transfers = await this.prisma.stockTransfer.findMany({
      where,
      include: {
        items: { include: { variant: { include: { product: true } } } },
        fromBranch: { select: { id: true, name: true, code: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return this.enrichTransfers(transfers);
  }

  async updateTransferStatus(
    id: string,
    tenantId: string,
    status: TransferStatus,
    userId: string,
    userRoles: string[] = [],
    actorBranchId?: string,
  ) {
    const transfer = await this.prisma.stockTransfer.findFirst({
      where: { id, tenantId },
      include: { items: { include: { variant: true } } },
    });
    if (!transfer) throw new NotFoundException('Transfer not found');
    const canManageAllBranches = bypassesWorkflowApproval(userRoles);
    assertTransferBranchAccess({
      status,
      fromBranchId: transfer.fromBranchId,
      toBranchId: transfer.toBranchId,
      actorBranchId,
      canManageAllBranches,
    });
    const branchClaim = canManageAllBranches
      ? {}
      : status === TransferStatus.RECEIVED
        ? { toBranchId: actorBranchId! }
        : { fromBranchId: actorBranchId! };

    if (status === TransferStatus.CANCELLED) {
      if (transfer.status !== TransferStatus.PENDING) {
        throw new BadRequestException('Only pending transfers can be cancelled');
      }
      // Conditional claim: a transfer dispatched in the meantime is never cancelled (S-F10).
      return this.prisma.$transaction(async (tx) => {
        assertTransferClaimed(await tx.stockTransfer.updateMany({
          where: { id, tenantId, status: TransferStatus.PENDING, ...branchClaim },
          data: { status },
        }), 'cancel');
        return tx.stockTransfer.findFirstOrThrow({
          where: { id, tenantId },
          include: {
            items: { include: { variant: { include: { product: true } } } },
            fromBranch: { select: { id: true, name: true, code: true } },
          },
        });
      }).then(async (updated) => {
        const [enriched] = await this.enrichTransfers([updated]);
        return enriched;
      });
    }

    if (status === TransferStatus.IN_TRANSIT) {
      if (transfer.status !== TransferStatus.PENDING) {
        throw new BadRequestException('Only pending transfers can be dispatched');
      }

      const wf = await this.prisma.workflowInstance.findUnique({
        where: {
          tenantId_entityType_entityId: {
            tenantId: transfer.tenantId,
            entityType: 'StockTransfer',
            entityId: transfer.id,
          },
        },
      });
      // Admin-created transfers skip workflow (approvedBy set); otherwise require APPROVED
      const adminApproved = !!transfer.approvedBy && !wf;
      if (wf && wf.status !== WorkflowStatus.APPROVED) {
        if (wf.status === WorkflowStatus.REJECTED) {
          throw new BadRequestException('Transfer was rejected — create a new transfer request');
        }
        throw new BadRequestException('Transfer must be approved before dispatch');
      }
      if (!wf && !adminApproved && !bypassesWorkflowApproval(userRoles)) {
        throw new BadRequestException('Transfer must be approved before dispatch');
      }

      const fromWarehouseId = transfer.fromWarehouseId
        ?? await this.resolveWarehouseId(transfer.tenantId, transfer.fromBranchId);

      for (const item of transfer.items) {
        const inv = await this.prisma.inventory.findFirst({
          where: {
            tenantId: transfer.tenantId,
            warehouseId: fromWarehouseId,
            variantId: item.variantId,
          },
        });
        const available = (inv?.quantity ?? 0) - (inv?.reservedQty ?? 0);
        if (available < item.requestedQty) {
          const label = item.variant.sku || item.variant.name;
          throw new BadRequestException(`Insufficient stock for ${label}: ${available} available, ${item.requestedQty} requested`);
        }
      }

      const updated = await this.prisma.$transaction(async (tx) => {
        // Claim PENDING -> IN_TRANSIT first: of two simultaneous dispatches only one moves stock (S-F10).
        assertTransferClaimed(await tx.stockTransfer.updateMany({
          where: { id, tenantId, status: TransferStatus.PENDING, ...branchClaim },
          data: { status, dispatchedAt: new Date() },
        }), 'dispatch');
        for (const item of transfer.items) {
          const result = await this.adjustStock(transfer.tenantId, transfer.fromBranchId, userId, {
            variantId: item.variantId,
            quantity: item.requestedQty,
            movementType: StockMovementType.TRANSFER_OUT,
            referenceId: transfer.id,
            referenceType: 'StockTransfer',
            warehouseId: fromWarehouseId,
            notes: `Transfer dispatched to warehouse ${transfer.toWarehouseId ?? transfer.toBranchId}`,
          }, tx) as Awaited<ReturnType<InventoryService['adjustStock']>> & {
            _lotAllocations?: { lotId: string; quantity: number; batchNumber: string | null; expiryDate: Date | null }[];
          };

          await tx.stockTransferItem.update({
            where: { id: item.id },
            data: { sentQty: item.requestedQty },
          });

          for (const a of result._lotAllocations ?? []) {
            await tx.stockTransferLot.create({
              data: {
                transferItemId: item.id,
                fromLotId: a.lotId,
                batchNumber: a.batchNumber,
                expiryDate: a.expiryDate,
                quantity: a.quantity,
              },
            });
          }
        }

        return tx.stockTransfer.findFirstOrThrow({
          where: { id, tenantId },
          include: {
            items: { include: { variant: { include: { product: true } } } },
            fromBranch: { select: { id: true, name: true, code: true } },
          },
        });
      });
      const [enriched] = await this.enrichTransfers([updated]);
      return enriched;
    }

    if (status === TransferStatus.RECEIVED) {
      if (transfer.status !== TransferStatus.IN_TRANSIT) {
        throw new BadRequestException('Only in-transit transfers can be received');
      }

      const toWarehouseId = transfer.toWarehouseId
        ?? await this.resolveWarehouseId(transfer.tenantId, transfer.toBranchId);

      const updated = await this.prisma.$transaction(async (tx) => {
        // Claim IN_TRANSIT -> RECEIVED first: of two simultaneous receives only one adds stock (S-F10).
        assertTransferClaimed(await tx.stockTransfer.updateMany({
          where: { id, tenantId, status: TransferStatus.IN_TRANSIT, ...branchClaim },
          data: { status, receivedAt: new Date(), approvedBy: userId },
        }), 'receive');
        for (const item of transfer.items) {
          const qty = item.sentQty || item.requestedQty;
          const lotRows = await tx.stockTransferLot.findMany({
            where: { transferItemId: item.id },
          });

          if (lotRows.length) {
            for (const lr of lotRows) {
              const sourceLot = lr.fromLotId
                ? await tx.inventoryLot.findFirst({
                    where: {
                      id: lr.fromLotId,
                      tenantId: transfer.tenantId,
                      branchId: transfer.fromBranchId,
                      variantId: item.variantId,
                    },
                    select: { unitCost: true },
                  })
                : null;
              if (lr.fromLotId && !sourceLot) {
                throw new BadRequestException('Source transfer lot is no longer available');
              }
              await this.adjustStock(transfer.tenantId, transfer.toBranchId, userId, {
                variantId: item.variantId,
                quantity: lr.quantity,
                movementType: StockMovementType.TRANSFER_IN,
                referenceId: transfer.id,
                referenceType: 'StockTransfer',
                warehouseId: toWarehouseId,
                notes: `Transfer received from warehouse ${transfer.fromWarehouseId ?? transfer.fromBranchId}`,
                batchNumber: lr.batchNumber ?? undefined,
                expiryDate: lr.expiryDate?.toISOString(),
                unitCost: sourceLot?.unitCost ?? undefined,
              }, tx);
              const toLot = await tx.inventoryLot.findFirst({
                where: {
                  tenantId: transfer.tenantId,
                  branchId: transfer.toBranchId,
                  warehouseId: toWarehouseId,
                  variantId: item.variantId,
                  batchNumber: lr.batchNumber ?? null,
                  ...(lr.expiryDate
                    ? {
                        expiryDate: {
                          gte: new Date(new Date(lr.expiryDate).setHours(0, 0, 0, 0)),
                          lt: new Date(new Date(lr.expiryDate).setHours(24, 0, 0, 0)),
                        },
                      }
                    : { expiryDate: null }),
                },
                orderBy: { receivedAt: 'desc' },
              });
              if (toLot) {
                await tx.stockTransferLot.update({
                  where: { id: lr.id },
                  data: { toLotId: toLot.id },
                });
              }
            }
          } else {
            const sourceInventory = await tx.inventory.findFirst({
              where: {
                tenantId: transfer.tenantId,
                branchId: transfer.fromBranchId,
                warehouseId: transfer.fromWarehouseId ?? undefined,
                variantId: item.variantId,
              },
              select: { avgCost: true },
            });
            await this.adjustStock(transfer.tenantId, transfer.toBranchId, userId, {
              variantId: item.variantId,
              quantity: qty,
              movementType: StockMovementType.TRANSFER_IN,
              referenceId: transfer.id,
              referenceType: 'StockTransfer',
              warehouseId: toWarehouseId,
              notes: `Transfer received from warehouse ${transfer.fromWarehouseId ?? transfer.fromBranchId}`,
              unitCost: sourceInventory?.avgCost ?? undefined,
            }, tx);
          }

          await tx.stockTransferItem.update({
            where: { id: item.id },
            data: { receivedQty: qty },
          });
        }

        return tx.stockTransfer.findFirstOrThrow({
          where: { id, tenantId },
          include: {
            items: { include: { variant: { include: { product: true } } } },
            fromBranch: { select: { id: true, name: true, code: true } },
          },
        });
      });
      const [enriched] = await this.enrichTransfers([updated]);
      return enriched;
    }

    throw new BadRequestException('Invalid status transition');
  }

  async listLots(
    tenantId: string,
    branchId: string,
    query: PaginationDto & { variantId?: string; batchNumber?: string; expiringWithinDays?: number; expiredOnly?: boolean },
  ) {
    const { skip, take } = getPaginationArgs(query.page, query.limit);
    const now = new Date();
    const where: Prisma.InventoryLotWhereInput = {
      tenantId,
      ...(branchId && { branchId }),
      ...(query.variantId && { variantId: query.variantId }),
      ...(query.batchNumber && { batchNumber: { contains: query.batchNumber, mode: 'insensitive' } }),
      isActive: true,
      quantity: { gt: 0 },
    };

    if (query.expiredOnly) {
      where.expiryDate = { lt: startOfLocalDay(now) };
    } else if (query.expiringWithinDays != null) {
      const until = new Date(now);
      until.setDate(until.getDate() + query.expiringWithinDays);
      where.expiryDate = { gte: startOfLocalDay(now), lte: until };
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.inventoryLot.findMany({
        where,
        skip,
        take,
        include: {
          variant: { include: { product: { include: { category: true } } } },
          branch: { select: { id: true, name: true, code: true } },
        },
        orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { receivedAt: 'asc' }],
      }),
      this.prisma.inventoryLot.count({ where }),
    ]);

    const enriched = data.map((lot) => ({
      ...lot,
      availableQty: Math.max(0, lot.quantity - lot.reservedQty),
      expiryBucket: classifyExpiry(lot.expiryDate, now),
      daysToExpiry: lot.expiryDate ? daysUntilExpiry(lot.expiryDate, now) : null,
      isExpired: isLotExpired(lot.expiryDate, now),
      value: lot.quantity * (lot.unitCost || 0),
    }));

    return paginate(enriched, total, query.page ?? 1, query.limit ?? 20);
  }

  async getExpiryDashboard(tenantId: string, branchId: string) {
    const now = new Date();
    const today = startOfLocalDay(now);
    const in7 = new Date(now); in7.setDate(in7.getDate() + 7);
    const in30 = new Date(now); in30.setDate(in30.getDate() + 30);
    const in90 = new Date(now); in90.setDate(in90.getDate() + 90);
    const { strategy, blockExpired } = await this.resolveTenantLotSettings(tenantId);

    const base = {
      tenantId,
      ...(branchId && { branchId }),
      isActive: true,
      quantity: { gt: 0 },
      expiryDate: { not: null },
    } as const;

    const sumValue = async (where: Prisma.InventoryLotWhereInput) => {
      const rows = await this.prisma.inventoryLot.findMany({
        where,
        select: { quantity: true, unitCost: true },
      });
      return rows.reduce((s, r) => s + r.quantity * (r.unitCost || 0), 0);
    };

    const [expired, d7, d30, d90, expiredValue, nearValue, lots] = await Promise.all([
      this.prisma.inventoryLot.aggregate({
        where: { ...base, expiryDate: { lt: today } },
        _sum: { quantity: true },
        _count: true,
      }),
      this.prisma.inventoryLot.aggregate({
        where: { ...base, expiryDate: { gte: today, lte: in7 } },
        _sum: { quantity: true },
        _count: true,
      }),
      this.prisma.inventoryLot.aggregate({
        where: { ...base, expiryDate: { gt: in7, lte: in30 } },
        _sum: { quantity: true },
        _count: true,
      }),
      this.prisma.inventoryLot.aggregate({
        where: { ...base, expiryDate: { gt: in30, lte: in90 } },
        _sum: { quantity: true },
        _count: true,
      }),
      sumValue({ ...base, expiryDate: { lt: today } }),
      sumValue({ ...base, expiryDate: { gte: today, lte: in30 } }),
      this.prisma.inventoryLot.findMany({
        where: { ...base, expiryDate: { lte: in30 } },
        include: {
          variant: { include: { product: true } },
          branch: { select: { name: true } },
        },
        orderBy: { expiryDate: 'asc' },
        take: 100,
      }),
    ]);

    const mapLot = (lot: (typeof lots)[number]) => ({
      ...lot,
      availableQty: Math.max(0, lot.quantity - lot.reservedQty),
      expiryBucket: classifyExpiry(lot.expiryDate, now),
      daysToExpiry: lot.expiryDate ? daysUntilExpiry(lot.expiryDate, now) : null,
      isExpired: isLotExpired(lot.expiryDate, now),
      value: lot.quantity * (lot.unitCost || 0),
    });

    const enriched = lots.map(mapLot);

    return {
      policy: {
        lotAllocation: strategy,
        posBlockExpired: blockExpired,
        fefoSales: strategy === 'FEFO',
      },
      summary: {
        expired: { lots: expired._count, qty: expired._sum.quantity ?? 0, value: expiredValue },
        within7Days: { lots: d7._count, qty: d7._sum.quantity ?? 0 },
        within30Days: { lots: d30._count, qty: d30._sum.quantity ?? 0 },
        within90Days: { lots: d90._count, qty: d90._sum.quantity ?? 0 },
        nearExpiryValue: nearValue,
      },
      urgent: enriched,
      nearExpiry: enriched.filter((l) => !l.isExpired),
      expiredLots: enriched.filter((l) => l.isExpired),
    };
  }

  async adjustLot(tenantId: string, branchId: string, userId: string, dto: LotAdjustDto, userRoles: string[] = []) {
    const lot = await this.prisma.inventoryLot.findFirst({
      where: { id: dto.lotId, tenantId, ...(branchId ? { branchId } : {}) },
    });
    if (!lot) throw new NotFoundException('Lot not found');

    let movementType = dto.movementType;
    let quantity = Math.abs(dto.quantity);

    // ADJUSTMENT on a lot = set that lot's on-hand to dto.quantity (delta applied to branch stock)
    if (dto.movementType === StockMovementType.ADJUSTMENT) {
      const delta = dto.quantity - lot.quantity;
      if (delta === 0) {
        return { id: lot.id, status: 'noop', message: 'Lot quantity unchanged' };
      }
      if (delta > 0) {
        movementType = StockMovementType.PURCHASE;
        quantity = delta;
      } else {
        movementType = StockMovementType.DAMAGE;
        quantity = Math.abs(delta);
      }
    }

    return this.requestAdjustmentApproval(
      tenantId,
      lot.branchId,
      userId,
      {
        variantId: lot.variantId,
        quantity,
        movementType,
        notes: dto.notes ?? `Lot ${lot.batchNumber || lot.id.slice(0, 8)} adjustment`,
        lotId: lot.id,
        batchNumber: lot.batchNumber ?? undefined,
        expiryDate: lot.expiryDate?.toISOString(),
        manufactureDate: lot.manufactureDate?.toISOString(),
      },
      userRoles,
    );
  }

  /** Batch transactions = inventory ledger rows tied to a lot (or all lot movements). */
  async getBatchTransactions(
    tenantId: string,
    branchId: string,
    query: PaginationDto & { lotId?: string; variantId?: string; batchNumber?: string },
  ) {
    const { skip, take } = getPaginationArgs(query.page, query.limit);
    const where: Prisma.InventoryLogWhereInput = {
      tenantId,
      ...(branchId && { branchId }),
      ...(query.lotId && { lotId: query.lotId }),
      ...(query.variantId && { variantId: query.variantId }),
      ...(query.batchNumber && { batchNumber: { contains: query.batchNumber, mode: 'insensitive' } }),
      ...(!query.lotId && !query.batchNumber
        ? {
            OR: [
              { lotId: { not: null } },
              { batchNumber: { not: null } },
              { expiryDate: { not: null } },
              { notes: 'LOT_ALLOCATION' },
              { notes: 'LOT_SYNC_UNLOTTED' },
            ],
          }
        : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.inventoryLog.findMany({
        where,
        skip,
        take,
        include: {
          variant: { include: { product: true } },
          lot: {
            select: {
              id: true,
              batchNumber: true,
              expiryDate: true,
              manufactureDate: true,
              quantity: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.inventoryLog.count({ where }),
    ]);

    return paginate(data, total, query.page ?? 1, query.limit ?? 50);
  }

  /**
   * Inventory reconciliation: branch Inventory.quantity vs sum(InventoryLot.quantity).
   * Aggregates multi-warehouse inventory rows per branch+variant before compare.
   * MATCHED | LOT_SHORT (unlotted) | LOT_OVER (integrity) | NO_LOTS
   */
  async reconcileLots(tenantId: string, branchId: string) {
    const strategy = await this.resolveLotStrategy(tenantId);
    const inventoryRows = await this.prisma.inventory.findMany({
      where: { tenantId, ...(branchId && { branchId }) },
      select: {
        variantId: true,
        branchId: true,
        warehouseId: true,
        quantity: true,
        reservedQty: true,
        variant: { select: { sku: true, name: true, product: { select: { name: true } } } },
      },
    });

    // Aggregate multi-warehouse rows to branch:variant grain (lots are still branch-scoped)
    const aggregated = new Map<string, {
      variantId: string;
      branchId: string;
      quantity: number;
      reservedQty: number;
      warehouseId: string;
      sku: string;
      name: string;
    }>();
    for (const r of inventoryRows) {
      const key = `${r.branchId}:${r.variantId}`;
      const cur = aggregated.get(key);
      if (cur) {
        cur.quantity += r.quantity;
        cur.reservedQty += r.reservedQty;
      } else {
        aggregated.set(key, {
          variantId: r.variantId,
          branchId: r.branchId,
          quantity: r.quantity,
          reservedQty: r.reservedQty,
          warehouseId: r.warehouseId,
          sku: r.variant.sku,
          name: `${r.variant.product.name} — ${r.variant.name}`,
        });
      }
    }
    const aggregatedRows = [...aggregated.values()];

    const lotAgg = await this.prisma.inventoryLot.groupBy({
      by: ['branchId', 'variantId'],
      where: {
        tenantId,
        ...(branchId && { branchId }),
        isActive: true,
      },
      _sum: { quantity: true, reservedQty: true },
    });

    const base = reconcileLotTotals(
      aggregatedRows.map((r) => ({
        variantId: r.variantId,
        branchId: r.branchId,
        quantity: r.quantity,
        reservedQty: r.reservedQty,
      })),
      lotAgg.map((r) => ({
        variantId: r.variantId,
        branchId: r.branchId,
        quantity: r._sum.quantity ?? 0,
        reservedQty: r._sum.reservedQty ?? 0,
      })),
    );

    const variantMeta = new Map(
      aggregatedRows.map((r) => [
        `${r.branchId}:${r.variantId}`,
        { sku: r.sku, name: r.name, warehouseId: r.warehouseId },
      ]),
    );

    const rows = base.map((row) => ({
      ...row,
      ...(variantMeta.get(`${row.branchId}:${row.variantId}`) ?? { sku: null, name: null, warehouseId: null }),
    }));

    const summary = {
      totalSkus: rows.length,
      matched: rows.filter((r) => r.status === 'MATCHED').length,
      lotShort: rows.filter((r) => r.status === 'LOT_SHORT').length,
      lotOver: rows.filter((r) => r.status === 'LOT_OVER').length,
      noLots: rows.filter((r) => r.status === 'NO_LOTS').length,
      strategy,
    };

    return {
      summary,
      mismatches: rows.filter((r) => r.status !== 'MATCHED'),
      rows,
    };
  }

  /**
   * Create OPENING_STOCK lots for LOT_SHORT / NO_LOTS deltas so lot sum matches inventory.
   * Does not change Inventory.quantity — only fills missing lot coverage.
   */
  async syncUnlottedToLots(tenantId: string, branchId: string, userId: string) {
    const report = await this.reconcileLots(tenantId, branchId);
    const toSync = report.mismatches.filter(
      (r) => (r.status === 'LOT_SHORT' || r.status === 'NO_LOTS') && r.delta > 0,
    );

    const created: { variantId: string; quantity: number; lotId: string }[] = [];
    for (const row of toSync) {
      const warehouseId =
        (row as { warehouseId?: string | null }).warehouseId
        || await this.resolveWarehouseId(tenantId, row.branchId);
      const lot = await this.prisma.$transaction(async (tx) => {
        return addToLot(tx, {
          tenantId,
          branchId: row.branchId,
          variantId: row.variantId,
          quantity: row.delta,
          batchNumber: 'UNLOTTED-SYNC',
          notes: `Reconciliation sync by ${userId}`,
          referenceType: 'Reconciliation',
          referenceId: row.variantId,
          warehouseId,
        });
      });
      if (lot) {
        created.push({ variantId: row.variantId, quantity: row.delta, lotId: lot.id });
        await this.prisma.inventoryLog.create({
          data: {
            tenantId,
            branchId: row.branchId,
            variantId: row.variantId,
            movementType: StockMovementType.OPENING_STOCK,
            quantityChange: 0,
            quantityBefore: row.inventoryQty,
            quantityAfter: row.inventoryQty,
            notes: 'LOT_SYNC_UNLOTTED',
            batchNumber: 'UNLOTTED-SYNC',
            lotId: lot.id,
            performedBy: userId,
          },
        });
      }
    }

    return { synced: created.length, lots: created, report: await this.reconcileLots(tenantId, branchId) };
  }

  /**
   * Inventory Engine — create/update opening inventory rows for new variants.
   * Prefer this over direct prisma.inventory writes from Products.
   */
  async seedOpeningStock(
    rows: OpeningStockSeed[],
    tx?: Prisma.TransactionClient,
  ): Promise<{ created: number }> {
    if (!rows.length) return { created: 0 };
    const client = tx ?? this.prisma;
    await client.inventory.createMany({
      data: rows.map((r) => ({
        tenantId: r.tenantId,
        branchId: r.branchId,
        variantId: r.variantId,
        warehouseId: r.warehouseId,
        quantity: r.quantity,
        reorderPoint: r.reorderPoint ?? 0,
        minStockLevel: r.minStockLevel ?? 0,
        maxStockLevel: r.maxStockLevel ?? 0,
      })),
      skipDuplicates: true,
    });
    return { created: rows.length };
  }

  async applyInventoryStockPrefs(
    tenantId: string,
    variantIds: string[],
    branchIds: string[],
    prefs: {
      quantity?: number;
      reorderPoint?: number;
      minStockLevel?: number;
      maxStockLevel?: number;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    if (!variantIds.length || !branchIds.length) return;
    const data: Record<string, number> = {};
    if (prefs.quantity != null) data.quantity = prefs.quantity;
    if (prefs.reorderPoint != null) data.reorderPoint = prefs.reorderPoint;
    if (prefs.minStockLevel != null) data.minStockLevel = prefs.minStockLevel;
    if (prefs.maxStockLevel != null) data.maxStockLevel = prefs.maxStockLevel;
    if (!Object.keys(data).length) return;
    const client = tx ?? this.prisma;
    await client.inventory.updateMany({
      where: { tenantId, variantId: { in: variantIds }, branchId: { in: branchIds } },
      data,
    });
  }

  /**
   * Set every negative on-hand qty to 0 (does not touch positive stock).
   * Writes ADJUSTMENT ledger rows; skips lot layer to avoid phantom inbound lots.
   */
  async zeroNegativeStock(tenantId: string, branchId: string, userId: string) {
    const rows = await this.prisma.inventory.findMany({
      where: {
        tenantId,
        quantity: { lt: 0 },
        ...(branchId ? { branchId } : {}),
      },
      select: {
        id: true,
        variantId: true,
        warehouseId: true,
        branchId: true,
        quantity: true,
        reservedQty: true,
        damagedQty: true,
        variant: { select: { sku: true, name: true, product: { select: { name: true } } } },
      },
    });

    if (!rows.length) {
      return { fixed: 0, items: [] as { variantId: string; sku: string; name: string; was: number; now: number }[] };
    }

    await this.prisma.$transaction(async (tx) => {
      for (const row of rows) {
        await tx.inventory.update({
          where: { id: row.id },
          data: { quantity: 0 },
        });
        await tx.inventoryLog.create({
          data: {
            tenantId,
            branchId: row.branchId,
            variantId: row.variantId,
            movementType: StockMovementType.ADJUSTMENT,
            quantityChange: 0 - row.quantity,
            quantityBefore: row.quantity,
            quantityAfter: 0,
            reservedBefore: row.reservedQty,
            reservedAfter: row.reservedQty,
            damagedBefore: row.damagedQty,
            damagedAfter: row.damagedQty,
            notes: 'Zero negative stock balance',
            performedBy: userId,
          },
        });
      }
    });

    return {
      fixed: rows.length,
      items: rows.map((r) => ({
        variantId: r.variantId,
        sku: r.variant.sku,
        name: r.variant.product?.name ?? r.variant.name,
        was: r.quantity,
        now: 0,
      })),
    };
  }
}
