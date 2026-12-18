import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EntityStatus, ManufactureBranchOpsKind, Prisma } from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  isBranchPremisesComplete,
  parseBranchProfile,
} from './manufacturing-branch-profile.util';
import { ManufacturingFleetService } from './manufacturing-fleet.service';
import type {
  CreateBranchOpsCatalogItemDto,
  CreateBranchOpsLogDto,
  UpdateBranchOpsCatalogItemDto,
} from './dto/manufacturing-branch-facility-ops.dto';

function startOfDayUtc(dateStr: string): Date {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) throw new BadRequestException('Invalid date');
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDaysUtc(d: Date, days: number): Date {
  const x = new Date(d.getTime());
  x.setUTCDate(x.getUTCDate() + days);
  return x;
}

function eachCalendarDayInclusive(from: string, to: string): string[] {
  const out: string[] = [];
  let d = startOfDayUtc(from);
  const end = startOfDayUtc(to);
  while (d.getTime() <= end.getTime()) {
    out.push(isoDate(d));
    d = addDaysUtc(d, 1);
  }
  return out;
}

function dueDatesInRange(
  lastEventDate: Date | null,
  intervalDays: number | null,
  rangeFrom: Date,
  rangeTo: Date,
): string[] {
  if (!intervalDays || intervalDays < 1) return [];
  const dues: string[] = [];
  let anchor = lastEventDate ?? rangeFrom;
  if (anchor < rangeFrom) {
    while (anchor < rangeFrom) {
      anchor = addDaysUtc(anchor, intervalDays);
    }
  }
  let cursor = anchor;
  while (cursor.getTime() <= rangeTo.getTime()) {
    if (cursor.getTime() >= rangeFrom.getTime()) dues.push(isoDate(cursor));
    cursor = addDaysUtc(cursor, intervalDays);
  }
  return dues;
}

function csvEscape(v: string | number | null | undefined): string {
  const s = v == null ? '' : String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

type OpsStatus = 'NEVER' | 'OK' | 'DUE' | 'OVERDUE';

function computeStatus(
  kind: ManufactureBranchOpsKind,
  intervalDays: number | null,
  lastEventDate: Date | null,
  today: Date,
): { status: OpsStatus; dueDate: string | null; daysUntilDue: number | null } {
  if (!intervalDays || intervalDays < 1) {
    if (lastEventDate) return { status: 'OK', dueDate: null, daysUntilDue: null };
    return { status: kind === 'HYGIENE' ? 'OVERDUE' : 'NEVER', dueDate: null, daysUntilDue: null };
  }
  if (!lastEventDate) {
    return { status: 'OVERDUE', dueDate: isoDate(today), daysUntilDue: 0 };
  }
  const due = addDaysUtc(lastEventDate, intervalDays);
  const dueStr = isoDate(due);
  const msPerDay = 86400000;
  const daysUntilDue = Math.round((due.getTime() - today.getTime()) / msPerDay);
  if (daysUntilDue < 0) return { status: 'OVERDUE', dueDate: dueStr, daysUntilDue };
  if (daysUntilDue === 0) return { status: 'DUE', dueDate: dueStr, daysUntilDue: 0 };
  if (daysUntilDue <= 1) return { status: 'DUE', dueDate: dueStr, daysUntilDue };
  return { status: 'OK', dueDate: dueStr, daysUntilDue };
}

@Injectable()
export class ManufacturingBranchFacilityOpsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fleet: ManufacturingFleetService,
  ) {}

  private async assertRetailBranch(tenantId: string, retailBranchId: string) {
    const b = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId },
      select: { id: true },
    });
    if (!b) throw new NotFoundException('Retail branch not found');
  }

  private async legalEntityIdForRetailBranch(tenantId: string, retailBranchId: string) {
    const rb = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId },
      select: { branchId: true },
    });
    if (!rb?.branchId) return null;
    const identity = await this.prisma.branch.findFirst({
      where: { id: rb.branchId, tenantId, deletedAt: null },
      select: { legalEntityId: true },
    });
    return identity?.legalEntityId ?? null;
  }

  private mapCatalogItem(
    row: Prisma.ManufactureBranchOpsCatalogItemGetPayload<{
      include: { branchScopes: { select: { retailBranchId: true } } };
    }>,
  ) {
    return {
      id: row.id,
      kind: row.kind,
      name: row.name,
      description: row.description,
      intervalDays: row.intervalDays,
      requiresAmount: row.requiresAmount,
      requiresPhoto: row.requiresPhoto,
      sortOrder: row.sortOrder,
      active: row.active,
      legalEntityId: row.legalEntityId,
      retailBranchIds: row.branchScopes.map((s) => s.retailBranchId),
      allBranches: !row.legalEntityId && row.branchScopes.length === 0,
      scope:
        row.legalEntityId != null
          ? 'COMPANY'
          : row.branchScopes.length > 0
            ? 'BRANCHES'
            : 'ALL',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private assertCatalogScope(dto: { legalEntityId?: string | null; retailBranchIds?: string[] }) {
    const branchIds = dto.retailBranchIds ?? [];
    const legalEntityId = dto.legalEntityId?.trim() || null;
    if (legalEntityId && branchIds.length) {
      throw new BadRequestException('Choose either one company (all its outlets) or specific branches — not both');
    }
    return { legalEntityId, branchIds };
  }

  async listCatalogAdmin(tenantId: string) {
    const rows = await this.prisma.manufactureBranchOpsCatalogItem.findMany({
      where: { tenantId },
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
      include: { branchScopes: { select: { retailBranchId: true } } },
    });
    return { items: rows.map((r) => this.mapCatalogItem(r)) };
  }

  async createCatalogItem(tenantId: string, userId: string, dto: CreateBranchOpsCatalogItemDto) {
    if (dto.kind === 'HYGIENE' && !dto.intervalDays) {
      throw new BadRequestException('Hygiene tasks need intervalDays (e.g. 1 for daily, 7 for weekly)');
    }
    const { legalEntityId, branchIds } = this.assertCatalogScope(dto);
    for (const id of branchIds) await this.assertRetailBranch(tenantId, id);
    if (legalEntityId) {
      const entity = await this.prisma.legalEntity.findFirst({
        where: { id: legalEntityId, tenantId },
        select: { id: true },
      });
      if (!entity) throw new NotFoundException('Legal entity not found');
    }

    const row = await this.prisma.manufactureBranchOpsCatalogItem.create({
      data: {
        tenantId,
        legalEntityId,
        kind: dto.kind,
        name: dto.name.trim(),
        description: dto.description?.trim(),
        intervalDays: dto.intervalDays,
        requiresAmount: dto.requiresAmount ?? dto.kind === 'MAINTENANCE',
        requiresPhoto: dto.requiresPhoto ?? true,
        sortOrder: dto.sortOrder ?? 0,
        createdBy: userId,
        branchScopes: branchIds.length
          ? { create: branchIds.map((retailBranchId) => ({ retailBranchId })) }
          : undefined,
      },
      include: { branchScopes: { select: { retailBranchId: true } } },
    });
    return { item: this.mapCatalogItem(row) };
  }

  async updateCatalogItem(tenantId: string, id: string, dto: UpdateBranchOpsCatalogItemDto) {
    const existing = await this.prisma.manufactureBranchOpsCatalogItem.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Catalog item not found');

    const kind = dto.kind ?? existing.kind;
    const intervalDays =
      dto.intervalDays === null ? null : dto.intervalDays ?? existing.intervalDays;
    if (kind === 'HYGIENE' && !intervalDays) {
      throw new BadRequestException('Hygiene tasks need intervalDays');
    }

    const scopeTouched = dto.retailBranchIds !== undefined || dto.legalEntityId !== undefined;
    const scopePatch = scopeTouched
      ? this.assertCatalogScope({
          legalEntityId:
            dto.legalEntityId !== undefined
              ? dto.legalEntityId ?? null
              : dto.retailBranchIds !== undefined
                ? null
                : existing.legalEntityId,
          retailBranchIds: dto.retailBranchIds ?? [],
        })
      : null;

    if (scopePatch?.branchIds.length) {
      for (const bid of scopePatch.branchIds) await this.assertRetailBranch(tenantId, bid);
    }
    if (scopePatch?.legalEntityId) {
      const entity = await this.prisma.legalEntity.findFirst({
        where: { id: scopePatch.legalEntityId, tenantId },
        select: { id: true },
      });
      if (!entity) throw new NotFoundException('Legal entity not found');
    }

    await this.prisma.$transaction(async (tx) => {
      if (scopePatch) {
        await tx.manufactureBranchOpsCatalogBranch.deleteMany({ where: { catalogItemId: id } });
        if (scopePatch.branchIds.length) {
          await tx.manufactureBranchOpsCatalogBranch.createMany({
            data: scopePatch.branchIds.map((retailBranchId) => ({ catalogItemId: id, retailBranchId })),
          });
        }
      }
      await tx.manufactureBranchOpsCatalogItem.update({
        where: { id },
        data: {
          kind: dto.kind,
          name: dto.name?.trim(),
          description: dto.description?.trim(),
          intervalDays: dto.intervalDays === null ? null : dto.intervalDays,
          requiresAmount: dto.requiresAmount,
          requiresPhoto: dto.requiresPhoto,
          sortOrder: dto.sortOrder,
          active: dto.active,
          ...(scopePatch ? { legalEntityId: scopePatch.legalEntityId } : {}),
        },
      });
    });

    const row = await this.prisma.manufactureBranchOpsCatalogItem.findFirst({
      where: { id, tenantId },
      include: { branchScopes: { select: { retailBranchId: true } } },
    });
    return { item: this.mapCatalogItem(row!) };
  }

  private async catalogForBranch(tenantId: string, retailBranchId: string, kind?: ManufactureBranchOpsKind) {
    const branchLegalEntityId = await this.legalEntityIdForRetailBranch(tenantId, retailBranchId);

    const items = await this.prisma.manufactureBranchOpsCatalogItem.findMany({
      where: {
        tenantId,
        active: true,
        ...(kind ? { kind } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { branchScopes: { select: { retailBranchId: true } } },
    });
    return items.filter((item) => {
      if (!item.legalEntityId && item.branchScopes.length === 0) return true;
      if (item.legalEntityId && branchLegalEntityId && item.legalEntityId === branchLegalEntityId) {
        return true;
      }
      return item.branchScopes.some((s) => s.retailBranchId === retailBranchId);
    });
  }

  async branchDesk(tenantId: string, retailBranchId: string, kind?: ManufactureBranchOpsKind) {
    await this.assertRetailBranch(tenantId, retailBranchId);
    const today = startOfDayUtc(new Date().toISOString().slice(0, 10));
    const catalog = await this.catalogForBranch(tenantId, retailBranchId, kind);
    const itemIds = catalog.map((c) => c.id);
    const logs = itemIds.length
      ? await this.prisma.manufactureBranchOpsLog.findMany({
          where: { tenantId, retailBranchId, catalogItemId: { in: itemIds } },
          orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
        })
      : [];
    const lastByItem = new Map<string, (typeof logs)[0]>();
    for (const log of logs) {
      if (!lastByItem.has(log.catalogItemId)) lastByItem.set(log.catalogItemId, log);
    }

    let overdue = 0;
    let due = 0;
    const items = catalog.map((c) => {
      const last = lastByItem.get(c.id);
      const { status, dueDate, daysUntilDue } = computeStatus(
        c.kind,
        c.intervalDays,
        last?.eventDate ?? null,
        today,
      );
      if (status === 'OVERDUE') overdue += 1;
      if (status === 'DUE') due += 1;
      return {
        id: c.id,
        kind: c.kind,
        name: c.name,
        description: c.description,
        intervalDays: c.intervalDays,
        requiresAmount: c.requiresAmount,
        requiresPhoto: c.requiresPhoto,
        status,
        dueDate,
        daysUntilDue,
        lastLog: last
          ? {
              id: last.id,
              eventDate: isoDate(last.eventDate),
              vendorName: last.vendorName,
              amountInr: last.amountInr != null ? Number(last.amountInr) : null,
              photoCount: last.photoUrls.length,
            }
          : null,
      };
    });

    return {
      retailBranchId,
      asOfDate: isoDate(today),
      counts: { overdue, due, total: items.length },
      items,
    };
  }

  async listLogs(
    tenantId: string,
    opts: {
      retailBranchId: string;
      catalogItemId?: string;
      kind?: ManufactureBranchOpsKind;
      from?: string;
      to?: string;
      limit?: number;
    },
  ) {
    await this.assertRetailBranch(tenantId, opts.retailBranchId);
    const where: Prisma.ManufactureBranchOpsLogWhereInput = {
      tenantId,
      retailBranchId: opts.retailBranchId,
    };
    if (opts.catalogItemId) where.catalogItemId = opts.catalogItemId;
    if (opts.from || opts.to) {
      where.eventDate = {};
      if (opts.from) where.eventDate.gte = startOfDayUtc(opts.from);
      if (opts.to) where.eventDate.lte = startOfDayUtc(opts.to);
    }
    if (opts.kind) {
      where.catalogItem = { kind: opts.kind };
    }
    const rows = await this.prisma.manufactureBranchOpsLog.findMany({
      where,
      orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
      take: opts.limit ?? 100,
      include: { catalogItem: { select: { name: true, kind: true } } },
    });
    const userIds = [
      ...new Set(rows.map((r) => r.loggedByUserId).filter((id): id is string => Boolean(id))),
    ];
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, firstName: true, lastName: true, mobile: true },
        })
      : [];
    const userLabel = new Map(
      users.map((u) => {
        const full = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
        return [u.id, full || u.mobile || 'Branch user'];
      }),
    );
    return {
      logs: rows.map((r) => ({
        id: r.id,
        catalogItemId: r.catalogItemId,
        catalogItemName: r.catalogItem.name,
        kind: r.catalogItem.kind,
        eventDate: isoDate(r.eventDate),
        vendorName: r.vendorName,
        description: r.description,
        amountInr: r.amountInr != null ? Number(r.amountInr) : null,
        invoiceDocUrl: r.invoiceDocUrl,
        photoUrls: r.photoUrls,
        loggedByUserId: r.loggedByUserId,
        loggedByName: r.loggedByUserId ? userLabel.get(r.loggedByUserId) ?? null : null,
        createdAt: r.createdAt,
      })),
    };
  }

  /** HQ reports — optional branch filter; includes outlet name when listing all branches. */
  async listReportLogs(
    tenantId: string,
    opts: {
      retailBranchId?: string;
      catalogItemId?: string;
      kind?: ManufactureBranchOpsKind;
      from?: string;
      to?: string;
      limit?: number;
    },
  ) {
    if (opts.retailBranchId) {
      const res = await this.listLogs(tenantId, {
        retailBranchId: opts.retailBranchId,
        catalogItemId: opts.catalogItemId,
        kind: opts.kind,
        from: opts.from,
        to: opts.to,
        limit: opts.limit,
      });
      const branch = await this.prisma.manufactureRetailBranch.findFirst({
        where: { id: opts.retailBranchId, tenantId },
        select: { name: true, code: true },
      });
      return {
        logs: res.logs.map((l) => ({
          ...l,
          retailBranchId: opts.retailBranchId,
          retailBranchName: branch?.name ?? null,
          retailBranchCode: branch?.code ?? null,
        })),
      };
    }

    const where: Prisma.ManufactureBranchOpsLogWhereInput = { tenantId };
    if (opts.catalogItemId) where.catalogItemId = opts.catalogItemId;
    if (opts.from || opts.to) {
      where.eventDate = {};
      if (opts.from) where.eventDate.gte = startOfDayUtc(opts.from);
      if (opts.to) where.eventDate.lte = startOfDayUtc(opts.to);
    }
    if (opts.kind) {
      where.catalogItem = { kind: opts.kind };
    }
    const rows = await this.prisma.manufactureBranchOpsLog.findMany({
      where,
      orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
      take: opts.limit ?? 200,
      include: {
        catalogItem: { select: { name: true, kind: true } },
        retailBranch: { select: { id: true, name: true, code: true } },
      },
    });
    const userIds = [
      ...new Set(rows.map((r) => r.loggedByUserId).filter((id): id is string => Boolean(id))),
    ];
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, firstName: true, lastName: true, mobile: true },
        })
      : [];
    const userLabel = new Map(
      users.map((u) => {
        const full = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
        return [u.id, full || u.mobile || 'Branch user'];
      }),
    );
    return {
      logs: rows.map((r) => ({
        id: r.id,
        retailBranchId: r.retailBranchId,
        retailBranchName: r.retailBranch.name,
        retailBranchCode: r.retailBranch.code,
        catalogItemId: r.catalogItemId,
        catalogItemName: r.catalogItem.name,
        kind: r.catalogItem.kind,
        eventDate: isoDate(r.eventDate),
        vendorName: r.vendorName,
        description: r.description,
        amountInr: r.amountInr != null ? Number(r.amountInr) : null,
        invoiceDocUrl: r.invoiceDocUrl,
        photoUrls: r.photoUrls,
        loggedByUserId: r.loggedByUserId,
        loggedByName: r.loggedByUserId ? userLabel.get(r.loggedByUserId) ?? null : null,
        createdAt: r.createdAt,
      })),
    };
  }

  async createLog(tenantId: string, userId: string, dto: CreateBranchOpsLogDto) {
    await this.assertRetailBranch(tenantId, dto.retailBranchId);
    const item = await this.prisma.manufactureBranchOpsCatalogItem.findFirst({
      where: { id: dto.catalogItemId, tenantId, active: true },
      include: { branchScopes: true },
    });
    if (!item) throw new NotFoundException('Catalog item not found');
    const branchLegalEntityId = await this.legalEntityIdForRetailBranch(
      tenantId,
      dto.retailBranchId,
    );
    const scoped =
      (!item.legalEntityId && item.branchScopes.length === 0) ||
      (item.legalEntityId &&
        branchLegalEntityId &&
        item.legalEntityId === branchLegalEntityId) ||
      item.branchScopes.some((s) => s.retailBranchId === dto.retailBranchId);
    if (!scoped) throw new BadRequestException('This item is not enabled for your branch');

    const photos = (dto.photoUrls ?? []).filter(Boolean);
    if (item.requiresPhoto && photos.length === 0 && !dto.invoiceDocUrl) {
      throw new BadRequestException('At least one photo or invoice is required');
    }
    if (item.requiresAmount && (dto.amountInr == null || dto.amountInr < 0)) {
      throw new BadRequestException('Amount is required for this item');
    }

    const row = await this.prisma.manufactureBranchOpsLog.create({
      data: {
        tenantId,
        retailBranchId: dto.retailBranchId,
        catalogItemId: dto.catalogItemId,
        eventDate: startOfDayUtc(dto.eventDate),
        vendorName: dto.vendorName?.trim(),
        description: dto.description?.trim(),
        amountInr: dto.amountInr,
        invoiceDocUrl: dto.invoiceDocUrl?.trim(),
        photoUrls: photos,
        loggedByUserId: userId,
      },
    });
    return { log: row };
  }

  /** HQ desk — fleet km, tools/hygiene overdue, documents & rent/premises gaps per outlet. */
  async complianceOverview(tenantId: string) {
    const today = isoDate(startOfDayUtc(new Date().toISOString().slice(0, 10)));
    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, status: EntityStatus.ACTIVE },
      select: {
        id: true,
        name: true,
        code: true,
        branchProfile: true,
        branchId: true,
      },
      orderBy: [{ name: 'asc' }],
    });

    const identityIds = branches.map((b) => b.branchId).filter(Boolean) as string[];
    const identityRows = identityIds.length
      ? await this.prisma.branch.findMany({
          where: { tenantId, id: { in: identityIds }, deletedAt: null },
          select: { id: true, legalEntityId: true },
        })
      : [];
    const legalEntityIds = identityRows.map((r) => r.legalEntityId).filter(Boolean) as string[];
    const legalEntities = legalEntityIds.length
      ? await this.prisma.legalEntity.findMany({
          where: { tenantId, id: { in: legalEntityIds } },
          select: { id: true, legalName: true },
        })
      : [];
    const legalNameById = new Map(legalEntities.map((e) => [e.id, e.legalName]));
    const legalByIdentityId = new Map(
      identityRows.map((r) => [
        r.id,
        r.legalEntityId
          ? {
              id: r.legalEntityId,
              legalName: legalNameById.get(r.legalEntityId) ?? null,
            }
          : null,
      ]),
    );

    const fleetReport = await this.fleet.fleetOverviewReport(tenantId);
    const kmByBranch = new Map<string, number>();
    const vehiclesByBranch = new Map<string, number>();
    for (const v of fleetReport.vehicles) {
      const bid =
        (v as { primaryRetailBranchId?: string | null }).primaryRetailBranchId ??
        (v as { retailBranchIds?: string[] }).retailBranchIds?.[0];
      if (!bid) continue;
      kmByBranch.set(bid, (kmByBranch.get(bid) ?? 0) + ((v as { kmMtd?: number }).kmMtd ?? 0));
      vehiclesByBranch.set(bid, (vehiclesByBranch.get(bid) ?? 0) + 1);
    }

    const flaggedGroups = await this.prisma.manufactureFleetOdometerLog.groupBy({
      by: ['retailBranchId'],
      where: { tenantId, status: 'FLAGGED' },
      _count: { _all: true },
    });
    const flaggedByBranch = new Map(
      flaggedGroups.map((g) => [g.retailBranchId, g._count._all]),
    );

    const kmPendingByBranch = new Map<string, { needsStart: number; needsEnd: number }>();
    for (const b of branches) {
      const dash = await this.fleet.branchDashboard(tenantId, b.id, today);
      const vehicles = dash.vehicles as Array<{ needsStart?: boolean; needsEnd?: boolean }>;
      kmPendingByBranch.set(b.id, {
        needsStart: vehicles.filter((v) => v.needsStart).length,
        needsEnd: vehicles.filter((v) => v.needsEnd).length,
      });
    }

    const rows = await Promise.all(
      branches.map(async (b) => {
        const desk = await this.branchDesk(tenantId, b.id);
        const profile = parseBranchProfile(b.branchProfile);
        const premises = profile.premises;
        const legal = b.branchId ? legalByIdentityId.get(b.branchId) ?? null : null;
        const kmP = kmPendingByBranch.get(b.id) ?? { needsStart: 0, needsEnd: 0 };
        const hygieneItems = desk.items.filter((i) => i.kind === 'HYGIENE');
        const maintenanceItems = desk.items.filter((i) => i.kind === 'MAINTENANCE');
        const hygieneOverdue = hygieneItems.filter((i) => i.status === 'OVERDUE').length;
        const maintenanceOverdue = maintenanceItems.filter((i) => i.status === 'OVERDUE').length;

        return {
          retailBranchId: b.id,
          code: b.code,
          name: b.name,
          legalEntityId: legal?.id ?? null,
          legalEntityName: legal?.legalName ?? null,
          ops: {
            ...desk.counts,
            hygieneOverdue,
            maintenanceOverdue,
          },
          fleet: {
            vehicleCount: vehiclesByBranch.get(b.id) ?? 0,
            kmMtd: kmByBranch.get(b.id) ?? 0,
            flaggedLogs: flaggedByBranch.get(b.id) ?? 0,
            odometerNeedsStart: kmP.needsStart,
            odometerNeedsEnd: kmP.needsEnd,
          },
          documents: {
            count: profile.documents?.length ?? 0,
            hasAny: (profile.documents?.length ?? 0) > 0,
          },
          premises: {
            complete: isBranchPremisesComplete(premises),
            monthlyRentInr: premises?.monthlyRentInr ?? null,
            rentAdvanceInr: premises?.rentAdvanceInr ?? null,
            landOwnerName: premises?.landOwner?.name ?? null,
            houseOwnerName: premises?.houseOwner?.name ?? null,
          },
        };
      }),
    );

    const totals = {
      branches: rows.length,
      opsOverdue: rows.reduce((s, r) => s + r.ops.overdue, 0),
      opsDue: rows.reduce((s, r) => s + r.ops.due, 0),
      hygieneOverdue: rows.reduce((s, r) => s + r.ops.hygieneOverdue, 0),
      maintenanceOverdue: rows.reduce((s, r) => s + r.ops.maintenanceOverdue, 0),
      fleetKmMtd: fleetReport.fleetKmMtd,
      flaggedLogs: rows.reduce((s, r) => s + r.fleet.flaggedLogs, 0),
      odometerNeedsStart: rows.reduce((s, r) => s + r.fleet.odometerNeedsStart, 0),
      odometerNeedsEnd: rows.reduce((s, r) => s + r.fleet.odometerNeedsEnd, 0),
      missingPremises: rows.filter((r) => !r.premises.complete).length,
      missingDocuments: rows.filter((r) => !r.documents.hasAny).length,
    };

    return { asOfDate: today, totals, branches: rows };
  }

  /**
   * Owner / HQ — branch-wise odometer + tools/hygiene with submission status, photos, and export rows.
   */
  async complianceOwnerReport(
    tenantId: string,
    opts: { from: string; to: string; retailBranchId?: string },
  ) {
    const from = opts.from?.trim();
    const to = opts.to?.trim() || from;
    if (!from) throw new BadRequestException('from date is required');
    const rangeFrom = startOfDayUtc(from);
    const rangeTo = startOfDayUtc(to);
    if (rangeTo.getTime() < rangeFrom.getTime()) {
      throw new BadRequestException('to must be on or after from');
    }
    const days = eachCalendarDayInclusive(from, to);

    const branchWhere: Prisma.ManufactureRetailBranchWhereInput = {
      tenantId,
      status: EntityStatus.ACTIVE,
      ...(opts.retailBranchId ? { id: opts.retailBranchId } : {}),
    };
    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: branchWhere,
      select: { id: true, code: true, name: true },
      orderBy: [{ name: 'asc' }],
    });
    const branchIds = branches.map((b) => b.id);

    const odometerLogs = branchIds.length
      ? await this.prisma.manufactureFleetOdometerLog.findMany({
          where: {
            tenantId,
            retailBranchId: { in: branchIds },
            logDate: { gte: rangeFrom, lte: rangeTo },
          },
          include: {
            vehicle: { select: { registrationNo: true, nickname: true } },
          },
        })
      : [];

    const logByKey = new Map<string, (typeof odometerLogs)[0]>();
    for (const l of odometerLogs) {
      logByKey.set(`${l.retailBranchId}:${l.vehicleId}:${isoDate(l.logDate)}:${l.readingType}`, l);
    }

    const vehiclesByBranch = new Map<string, Awaited<ReturnType<ManufacturingFleetService['listVehicles']>>['vehicles']>();
    for (const b of branches) {
      const { vehicles } = await this.fleet.listVehicles(tenantId, b.id);
      vehiclesByBranch.set(b.id, vehicles);
    }

    type OdometerRow = {
      logDate: string;
      retailBranchId: string;
      retailBranchCode: string;
      retailBranchName: string;
      vehicleId: string;
      vehicleRegistrationNo: string;
      vehicleNickname: string | null;
      startSubmitted: boolean;
      endSubmitted: boolean;
      dayComplete: boolean;
      startKm: number | null;
      endKm: number | null;
      dayKm: number | null;
      startStatus: string | null;
      endStatus: string | null;
      startPhotoUrl: string | null;
      endPhotoUrl: string | null;
      startLogId: string | null;
      endLogId: string | null;
    };

    const odometerRows: OdometerRow[] = [];
    let odometerSlots = 0;
    let odometerComplete = 0;

    for (const b of branches) {
      const vehicles = vehiclesByBranch.get(b.id) ?? [];
      for (const day of days) {
        for (const v of vehicles) {
          odometerSlots += 1;
          const start = logByKey.get(`${b.id}:${v.id}:${day}:DAY_START`);
          const end = logByKey.get(`${b.id}:${v.id}:${day}:DAY_END`);
          const startOk = Boolean(start && start.status !== 'REJECTED');
          const endOk = Boolean(end && end.status !== 'REJECTED');
          const startKm = startOk ? start!.odometerKm : null;
          const endKm = endOk ? end!.odometerKm : null;
          const dayKm =
            startKm != null && endKm != null && endKm >= startKm ? endKm - startKm : null;
          const dayComplete = startOk && endOk && dayKm != null;
          if (dayComplete) odometerComplete += 1;
          odometerRows.push({
            logDate: day,
            retailBranchId: b.id,
            retailBranchCode: b.code,
            retailBranchName: b.name,
            vehicleId: v.id,
            vehicleRegistrationNo: v.registrationNo,
            vehicleNickname: v.nickname ?? null,
            startSubmitted: startOk,
            endSubmitted: endOk,
            dayComplete,
            startKm,
            endKm,
            dayKm,
            startStatus: start?.status ?? null,
            endStatus: end?.status ?? null,
            startPhotoUrl: start?.photoUrl ?? null,
            endPhotoUrl: end?.photoUrl ?? null,
            startLogId: start?.id ?? null,
            endLogId: end?.id ?? null,
          });
        }
      }
    }

    const codeByBranchId = new Map(branches.map((b) => [b.id, b.code]));

    const opsLogsRes = await this.listReportLogs(tenantId, {
      retailBranchId: opts.retailBranchId,
      from,
      to,
      limit: 5000,
    });

    const opsLogRows = opsLogsRes.logs.map((l) => ({
      ...l,
      retailBranchCode: l.retailBranchId ? codeByBranchId.get(l.retailBranchId) ?? null : null,
      submittedAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : String(l.createdAt),
      photoCount: l.photoUrls?.length ?? 0,
    }));

    type OpsScheduleRow = {
      retailBranchId: string;
      retailBranchCode: string;
      retailBranchName: string;
      catalogItemId: string;
      catalogItemName: string;
      kind: string;
      intervalDays: number | null;
      dueDate: string;
      submitted: boolean;
      submittedEventDate: string | null;
      submittedAt: string | null;
      photoUrls: string[];
    };

    const opsScheduleRows: OpsScheduleRow[] = [];

    for (const b of branches) {
      const catalog = await this.catalogForBranch(tenantId, b.id);
      const itemIds = catalog.map((c) => c.id);
      const historyLogs = itemIds.length
        ? await this.prisma.manufactureBranchOpsLog.findMany({
            where: { tenantId, retailBranchId: b.id, catalogItemId: { in: itemIds } },
            orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
          })
        : [];
      const logsInRange = historyLogs.filter(
        (l) => l.eventDate.getTime() >= rangeFrom.getTime() && l.eventDate.getTime() <= rangeTo.getTime(),
      );

      for (const item of catalog) {
        const beforeRange = historyLogs.filter(
          (l) => l.catalogItemId === item.id && l.eventDate.getTime() < rangeFrom.getTime(),
        );
        const lastBefore = beforeRange[0]?.eventDate ?? null;
        const dues = dueDatesInRange(lastBefore, item.intervalDays, rangeFrom, rangeTo);
        const itemLogsInRange = logsInRange.filter((l) => l.catalogItemId === item.id);

        for (const dueDate of dues) {
          const dueStart = startOfDayUtc(dueDate);
          const dueEnd = addDaysUtc(dueStart, item.intervalDays ?? 1);
          const match = itemLogsInRange.find(
            (l) =>
              l.eventDate.getTime() >= dueStart.getTime() && l.eventDate.getTime() < dueEnd.getTime(),
          );
          opsScheduleRows.push({
            retailBranchId: b.id,
            retailBranchCode: b.code,
            retailBranchName: b.name,
            catalogItemId: item.id,
            catalogItemName: item.name,
            kind: item.kind,
            intervalDays: item.intervalDays,
            dueDate,
            submitted: Boolean(match),
            submittedEventDate: match ? isoDate(match.eventDate) : null,
            submittedAt: match ? match.createdAt.toISOString() : null,
            photoUrls: match?.photoUrls ?? [],
          });
        }
      }
    }

    const branchSummary = branches.map((b) => {
      const oRows = odometerRows.filter((r) => r.retailBranchId === b.id);
      const slots = oRows.length;
      const complete = oRows.filter((r) => r.dayComplete).length;
      const sched = opsScheduleRows.filter((r) => r.retailBranchId === b.id);
      const schedDue = sched.length;
      const schedMissed = sched.filter((s) => !s.submitted).length;
      const logsCount = opsLogRows.filter((l) => l.retailBranchId === b.id).length;
      return {
        retailBranchId: b.id,
        code: b.code,
        name: b.name,
        odometer: {
          vehicleDays: slots,
          completeDays: complete,
          completePct: slots ? Math.round((complete / slots) * 1000) / 10 : null,
          missingStart: oRows.filter((r) => !r.startSubmitted).length,
          missingEnd: oRows.filter((r) => r.startSubmitted && !r.endSubmitted).length,
        },
        ops: {
          logsInPeriod: logsCount,
          scheduledDueEvents: schedDue,
          missedDueEvents: schedMissed,
          submittedDueEvents: schedDue - schedMissed,
        },
      };
    });

    return {
      period: { from, to, dayCount: days.length },
      retailBranchId: opts.retailBranchId ?? null,
      summary: {
        branches: branchSummary,
        odometer: {
          vehicleDaySlots: odometerSlots,
          completeVehicleDays: odometerComplete,
          completePct:
            odometerSlots > 0 ? Math.round((odometerComplete / odometerSlots) * 1000) / 10 : null,
        },
        ops: {
          logsInPeriod: opsLogRows.length,
          scheduledDueEvents: opsScheduleRows.length,
          missedDueEvents: opsScheduleRows.filter((s) => !s.submitted).length,
        },
      },
      odometerRows,
      opsLogRows,
      opsScheduleRows,
    };
  }

  complianceOwnerReportCsv(
    report: {
      period: { from: string; to: string };
      summary: { branches: Array<Record<string, unknown>> };
      odometerRows: Array<Record<string, unknown>>;
      opsLogRows: Array<Record<string, unknown>>;
      opsScheduleRows: Array<Record<string, unknown>>;
    },
    section: 'all' | 'odometer' | 'ops-logs' | 'ops-schedule' | 'summary' = 'all',
  ) {
    const lines: string[] = [];
    const push = (row: (string | number | null | undefined)[]) =>
      lines.push(row.map((c) => csvEscape(c)).join(','));

    if (section === 'all' || section === 'summary') {
      push([
        'Branch code',
        'Branch name',
        'Odometer vehicle-days',
        'Odometer complete',
        'Odometer %',
        'Missing start',
        'Missing end',
        'Ops logs in period',
        'Ops due events',
        'Ops missed',
      ]);
      for (const s of report.summary.branches as Array<{
        code: string;
        name: string;
        odometer: {
          vehicleDays: number;
          completeDays: number;
          completePct: number | null;
          missingStart: number;
          missingEnd: number;
        };
        ops: { logsInPeriod: number; scheduledDueEvents: number; missedDueEvents: number };
      }>) {
        push([
          s.code,
          s.name,
          s.odometer.vehicleDays,
          s.odometer.completeDays,
          s.odometer.completePct ?? '',
          s.odometer.missingStart,
          s.odometer.missingEnd,
          s.ops.logsInPeriod,
          s.ops.scheduledDueEvents,
          s.ops.missedDueEvents,
        ]);
      }
      if (section === 'summary') {
        return {
          csv: lines.join('\n'),
          filename: `compliance-summary-${report.period.from}-${report.period.to}.csv`,
        };
      }
      lines.push('');
    }

    if (section === 'all' || section === 'odometer') {
      push([
        'Date',
        'Branch code',
        'Branch name',
        'Vehicle',
        'Start submitted',
        'End submitted',
        'Day complete',
        'Start km',
        'End km',
        'Day km',
        'Start status',
        'End status',
        'Start photo URL',
        'End photo URL',
      ]);
      for (const r of report.odometerRows as Array<{
        logDate: string;
        retailBranchCode: string;
        retailBranchName: string;
        vehicleRegistrationNo: string;
        startSubmitted: boolean;
        endSubmitted: boolean;
        dayComplete: boolean;
        startKm: number | null;
        endKm: number | null;
        dayKm: number | null;
        startStatus: string | null;
        endStatus: string | null;
        startPhotoUrl: string | null;
        endPhotoUrl: string | null;
      }>) {
        push([
          r.logDate,
          r.retailBranchCode,
          r.retailBranchName,
          r.vehicleRegistrationNo,
          r.startSubmitted ? 'YES' : 'NO',
          r.endSubmitted ? 'YES' : 'NO',
          r.dayComplete ? 'YES' : 'NO',
          r.startKm ?? '',
          r.endKm ?? '',
          r.dayKm ?? '',
          r.startStatus ?? '',
          r.endStatus ?? '',
          r.startPhotoUrl ?? '',
          r.endPhotoUrl ?? '',
        ]);
      }
      if (section === 'odometer') {
        return {
          csv: lines.join('\n'),
          filename: `odometer-${report.period.from}-${report.period.to}.csv`,
        };
      }
      lines.push('');
    }

    if (section === 'all' || section === 'ops-schedule') {
      push([
        'Due date',
        'Branch code',
        'Branch name',
        'Task',
        'Kind',
        'Interval days',
        'Submitted',
        'Submitted on',
        'Submitted at',
        'Photo URLs',
      ]);
      for (const r of report.opsScheduleRows as Array<{
        dueDate: string;
        retailBranchCode: string;
        retailBranchName: string;
        catalogItemName: string;
        kind: string;
        intervalDays: number | null;
        submitted: boolean;
        submittedEventDate: string | null;
        submittedAt: string | null;
        photoUrls: string[];
      }>) {
        push([
          r.dueDate,
          r.retailBranchCode,
          r.retailBranchName,
          r.catalogItemName,
          r.kind,
          r.intervalDays ?? '',
          r.submitted ? 'YES' : 'NO',
          r.submittedEventDate ?? '',
          r.submittedAt ?? '',
          (r.photoUrls ?? []).join(' | '),
        ]);
      }
      if (section === 'ops-schedule') {
        return {
          csv: lines.join('\n'),
          filename: `tools-hygiene-schedule-${report.period.from}-${report.period.to}.csv`,
        };
      }
      lines.push('');
    }

    if (section === 'all' || section === 'ops-logs') {
      push([
        'Event date',
        'Submitted at',
        'Branch code',
        'Branch name',
        'Task',
        'Kind',
        'Vendor',
        'Amount INR',
        'Logged by',
        'Photo URLs',
      ]);
      for (const l of report.opsLogRows as Array<{
        eventDate: string;
        submittedAt: string;
        retailBranchCode?: string | null;
        retailBranchName?: string | null;
        catalogItemName: string;
        kind: string;
        vendorName?: string | null;
        amountInr?: number | null;
        loggedByName?: string | null;
        photoUrls?: string[];
      }>) {
        push([
          l.eventDate,
          l.submittedAt,
          l.retailBranchCode ?? '',
          l.retailBranchName ?? '',
          l.catalogItemName,
          l.kind,
          l.vendorName ?? '',
          l.amountInr ?? '',
          l.loggedByName ?? '',
          (l.photoUrls ?? []).join(' | '),
        ]);
      }
    }

    return {
      csv: lines.join('\n'),
      filename: `compliance-full-${report.period.from}-${report.period.to}.csv`,
    };
  }
}
