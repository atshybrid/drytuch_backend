import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EntityStatus,
  ManufactureEmployeeBranchMovementStatus,
  ManufactureEmployeeBranchMovementType,
  ManufactureRetailBranchStaffRole,
  ManufactureRetailBranchType,
  ManufactureSupplyBillStatus,
  Prisma,
  WarehouseKind,
} from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { syncUserOrgFromEmployee } from './manufacturing-hrm-org-sync.util';
import {
  mergeBranchConfig,
  parseBranchConfig,
  branchConfigToJson,
  type BranchBudgetEntry,
} from './manufacturing-branch-config.util';
import { formatRetailPaymentModeLabel } from './mfg-retail-payment-breakdown.util';
import {
  branchProfileToJson,
  defaultBranchProfile,
  mergeBranchProfile,
  parseBranchProfile,
  resolveInvoiceHeader,
  validateBranchProfile,
  type BranchProfile,
  type BranchProfileDocument,
} from './manufacturing-branch-profile.util';
import {
  assertSingleBranchManagerSlot,
  listActiveBranchManagers,
  syncDefaultHandoverManagerInProfile,
  validateDefaultHandoverManager,
} from './manufacturing-branch-handover.util';
import { ManufacturingHrmTeamService } from './manufacturing-hrm-team.service';
import { ManufacturingOrgProvisionService } from './manufacturing-org-provision.service';
import {
  addIstCalendarDays,
  businessDateFromDb,
  dbDateFromIstCalendar,
  istCalendarDate,
  parseIstCalendarDate,
  retailSaleCalendarDay,
} from './manufacturing-date.util';
import {
  branchManagerMaySelfAssignStaff,
  canApproveBranchStaff,
  canSellAtBranch,
  requiresStaffApproval,
} from './manufacturing-branch-access.util';

@Injectable()
export class ManufacturingBranchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hrmTeam: ManufacturingHrmTeamService,
    private readonly orgProvision: ManufacturingOrgProvisionService,
  ) {}

  async getBranchConfig(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    return { branchConfig: parseBranchConfig(settings?.branchConfig) };
  }

  async updateBranchConfig(
    tenantId: string,
    dto: {
      enabled?: boolean;
      subIndustry?: string;
      lowStockThreshold?: number;
      reorderAlertEnabled?: boolean;
      reorderAlertPhone?: string;
      reorderAlertHour?: number;
      reorderAlertLastSentDate?: string;
      monthlyPlEmailEnabled?: boolean;
      monthlyPlEmailTo?: string;
      monthlyPlEmailDay?: number;
      monthlyPlEmailLastSentMonth?: string;
      gstFilingEmailEnabled?: boolean;
      gstFilingEmailTo?: string;
      gstFilingEmailDay?: number;
      gstFilingEmailLastSentMonth?: string;
      gstFilingReminderEnabled?: boolean;
      gstFilingReminderPhone?: string;
      gstFilingReminderDay?: number;
      gstFilingReminderLastSentMonth?: string;
      commissionAutoFinalizeEnabled?: boolean;
      commissionAutoFinalizeDay?: number;
      commissionAutoFinalizeLastMonth?: string;
      monthlyNetworkSalesBudget?: number;
      monthlyNetworkProfitBudget?: number;
      branchBudgets?: Record<string, BranchBudgetEntry>;
      weeklyDigestEmailEnabled?: boolean;
      weeklyDigestEmailTo?: string;
      weeklyDigestWeekday?: number;
      weeklyDigestLastSentWeek?: string;
      autoDispatchReorderTransfers?: boolean;
    },
  ) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Manufacturing settings not found');
    const branchConfig = mergeBranchConfig(settings.branchConfig, dto);
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { branchConfig: branchConfigToJson(branchConfig) },
    });
    return { branchConfig };
  }

  async updateBranchBudgets(
    tenantId: string,
    budgets: Array<{
      branchId: string;
      monthlySalesBudget?: number;
      monthlyProfitBudget?: number;
    }>,
  ) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) throw new NotFoundException('Manufacturing settings not found');
    const cfg = parseBranchConfig(settings.branchConfig);
    const branchBudgets = { ...cfg.branchBudgets };

    for (const row of budgets) {
      const branchId = row.branchId?.trim();
      if (!branchId) continue;
      const sales = row.monthlySalesBudget ?? branchBudgets[branchId]?.monthlySalesBudget ?? 0;
      const profit = row.monthlyProfitBudget ?? branchBudgets[branchId]?.monthlyProfitBudget ?? 0;
      if (sales <= 0 && profit <= 0) {
        delete branchBudgets[branchId];
        continue;
      }
      branchBudgets[branchId] = {
        monthlySalesBudget: Math.round(Math.max(sales, 0) * 100) / 100,
        monthlyProfitBudget: Math.round(Math.max(profit, 0) * 100) / 100,
      };
    }

    return this.updateBranchConfig(tenantId, { branchBudgets });
  }

  async markReorderAlertSent(tenantId: string, dateKey: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) return;
    const branchConfig = mergeBranchConfig(settings.branchConfig, {
      reorderAlertLastSentDate: dateKey,
    });
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { branchConfig: branchConfigToJson(branchConfig) },
    });
  }

  async markMonthlyPlEmailSent(tenantId: string, monthKey: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) return;
    const branchConfig = mergeBranchConfig(settings.branchConfig, {
      monthlyPlEmailLastSentMonth: monthKey,
    });
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { branchConfig: branchConfigToJson(branchConfig) },
    });
  }

  async markGstFilingEmailSent(tenantId: string, monthKey: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) return;
    const branchConfig = mergeBranchConfig(settings.branchConfig, {
      gstFilingEmailLastSentMonth: monthKey,
    });
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { branchConfig: branchConfigToJson(branchConfig) },
    });
  }

  async markGstFilingReminderSent(tenantId: string, monthKey: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) return;
    const branchConfig = mergeBranchConfig(settings.branchConfig, {
      gstFilingReminderLastSentMonth: monthKey,
    });
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { branchConfig: branchConfigToJson(branchConfig) },
    });
  }

  async markCommissionAutoFinalizeDone(tenantId: string, monthKey: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) return;
    const branchConfig = mergeBranchConfig(settings.branchConfig, {
      commissionAutoFinalizeLastMonth: monthKey,
    });
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { branchConfig: branchConfigToJson(branchConfig) },
    });
  }

  async markWeeklyDigestSent(tenantId: string, weekKey: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    if (!settings) return;
    const branchConfig = mergeBranchConfig(settings.branchConfig, {
      weeklyDigestLastSentWeek: weekKey,
    });
    await this.prisma.manufactureSettings.update({
      where: { tenantId },
      data: { branchConfig: branchConfigToJson(branchConfig) },
    });
  }

  private async assertBranchesEnabled(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const cfg = parseBranchConfig(settings?.branchConfig);
    if (!cfg.enabled) {
      throw new ForbiddenException(
        'Retail branches module is disabled. Enable it in Company setup → Branches.',
      );
    }
    return cfg;
  }

  async listRetailBranches(tenantId: string, status?: string) {
    await this.assertBranchesEnabled(tenantId);
    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: {
        tenantId,
        ...(status && status !== 'all' ? { status } : {}),
      },
      include: {
        staff: {
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                employeeCode: true,
                mobile: true,
              },
            },
          },
          orderBy: [{ staffRole: 'asc' }, { assignedAt: 'asc' }],
        },
      },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
    });

    const branchIds = branches.map((b) => b.id);
    const warehouseIds = branches.map((b) => b.warehouseId).filter(Boolean) as string[];
    const identityBranchIds = branches.map((b) => b.branchId);

    const [warehouses, identityBranches, stockAgg, monthSales] = await Promise.all([
      warehouseIds.length
        ? this.prisma.warehouse.findMany({
            where: { id: { in: warehouseIds }, tenantId },
            select: { id: true, name: true, code: true, gstin: true, city: true, state: true },
          })
        : Promise.resolve([]),
      this.prisma.branch.findMany({
        where: { id: { in: identityBranchIds }, tenantId },
        select: {
          id: true,
          name: true,
          code: true,
          state: true,
          city: true,
          legalEntityId: true,
        },
      }),
      warehouseIds.length
        ? this.prisma.stockBalance.groupBy({
            by: ['warehouseId'],
            where: { tenantId, warehouseId: { in: warehouseIds }, quantityOnHand: { gt: 0 } },
            _sum: { quantityOnHand: true },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      this.monthSalesByBranch(tenantId, branchIds),
    ]);

    const whMap = new Map(warehouses.map((w) => [w.id, w]));
    const brMap = new Map(identityBranches.map((b) => [b.id, b]));
    const stockMap = new Map(
      stockAgg.map((s) => [
        s.warehouseId,
        { skuCount: s._count._all, totalQty: Number(s._sum.quantityOnHand ?? 0) },
      ]),
    );
    const salesMap = new Map(monthSales.map((s) => [s.retailBranchId, s]));

    return {
      branches: branches.map((b) => this.mapBranchRow(b, whMap, brMap, stockMap, salesMap)),
    };
  }

  /** Branches where the logged-in user is active branch staff (branch manager desk). */
  async listMyRetailBranches(tenantId: string, userId: string, permissions: string[] = []) {
    await this.assertBranchesEnabled(tenantId);

    const canManageAll =
      permissions.includes('*') ||
      permissions.includes('manufacture.manage') ||
      permissions.includes('manufacture.branch.manage');

    const canHrCompanyDesk =
      permissions.includes('manufacture.hrm.manage') ||
      permissions.includes('manufacture.hrm.read');

    const identityUser = await this.prisma.user.findFirst({
      where: { id: userId, tenantId },
      select: { mobile: true },
    });
    const mobile = identityUser?.mobile?.replace(/\D/g, '').slice(-10);

    let employee = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
      select: { id: true },
    });
    if (!employee && mobile) {
      employee = await this.prisma.manufactureEmployee.findFirst({
        where: {
          tenantId,
          isActive: true,
          OR: [{ mobile: { endsWith: mobile } }, { mobile: identityUser?.mobile ?? '' }],
        },
        select: { id: true },
      });
      if (employee) {
        await this.prisma.manufactureEmployee.updateMany({
          where: { id: employee.id, tenantId, userId: null },
          data: { userId },
        });
      }
    }

    const staffLinks = employee
      ? await this.prisma.manufactureRetailBranchStaff.findMany({
          where: {
            tenantId,
            employeeId: employee.id,
            approvalStatus: 'ACTIVE',
            retailBranch: { status: 'ACTIVE' },
          },
          select: { retailBranchId: true, staffRole: true },
        })
      : [];

    if (!staffLinks.length && (canManageAll || canHrCompanyDesk)) {
      const branches = await this.prisma.manufactureRetailBranch.findMany({
        where: { tenantId, status: 'ACTIVE' },
        include: {
          staff: {
            include: {
              employee: {
                select: {
                  id: true,
                  fullName: true,
                  employeeCode: true,
                  mobile: true,
                },
              },
            },
            orderBy: [{ staffRole: 'asc' }, { assignedAt: 'asc' }],
          },
        },
        orderBy: [{ name: 'asc' }],
      });
      const warehouseIds = branches.map((b) => b.warehouseId).filter(Boolean) as string[];
      const identityBranchIds = branches.map((b) => b.branchId);
      const [warehouses, identityBranches, stockAgg, monthSales] = await Promise.all([
        warehouseIds.length
          ? this.prisma.warehouse.findMany({
              where: { id: { in: warehouseIds }, tenantId },
              select: { id: true, name: true, code: true, gstin: true, city: true, state: true },
            })
          : Promise.resolve([]),
        this.prisma.branch.findMany({
          where: { id: { in: identityBranchIds }, tenantId },
          select: { id: true, name: true, code: true, state: true, city: true },
        }),
        warehouseIds.length
          ? this.prisma.stockBalance.groupBy({
              by: ['warehouseId'],
              where: { tenantId, warehouseId: { in: warehouseIds }, quantityOnHand: { gt: 0 } },
              _sum: { quantityOnHand: true },
              _count: { _all: true },
            })
          : Promise.resolve([]),
        this.monthSalesByBranch(tenantId, branches.map((b) => b.id)),
      ]);
      const whMap = new Map(warehouses.map((w) => [w.id, w]));
      const brMap = new Map(identityBranches.map((b) => [b.id, b]));
      const stockMap = new Map(
        stockAgg.map((s) => [
          s.warehouseId,
          { skuCount: s._count._all, totalQty: Number(s._sum.quantityOnHand ?? 0) },
        ]),
      );
      const salesMap = new Map(monthSales.map((s) => [s.retailBranchId, s]));
      const staffRole = canManageAll ? 'MANAGER' : 'HR';
      return {
        branches: branches.map((b) => ({
          ...this.mapBranchRow(b, whMap, brMap, stockMap, salesMap),
          myStaffRole: staffRole,
        })),
      };
    }

    if (!employee || !staffLinks.length) return { branches: [] };

    const desk = await this.resolveEmployeeDeskBranch(tenantId, employee.id);
    const roleByBranch = new Map([[desk.retailBranchId, desk.staffRole]]);
    const branchIds = [desk.retailBranchId];

    const branches = await this.prisma.manufactureRetailBranch.findMany({
      where: { tenantId, id: { in: branchIds }, status: 'ACTIVE' },
      include: {
        staff: {
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                employeeCode: true,
                mobile: true,
              },
            },
          },
          orderBy: [{ staffRole: 'asc' }, { assignedAt: 'asc' }],
        },
      },
      orderBy: [{ name: 'asc' }],
    });

    const warehouseIds = branches.map((b) => b.warehouseId).filter(Boolean) as string[];
    const identityBranchIds = branches.map((b) => b.branchId);

    const [warehouses, identityBranches, stockAgg, monthSales] = await Promise.all([
      warehouseIds.length
        ? this.prisma.warehouse.findMany({
            where: { id: { in: warehouseIds }, tenantId },
            select: { id: true, name: true, code: true, gstin: true, city: true, state: true },
          })
        : Promise.resolve([]),
      this.prisma.branch.findMany({
        where: { id: { in: identityBranchIds }, tenantId },
        select: { id: true, name: true, code: true, state: true, city: true },
      }),
      warehouseIds.length
        ? this.prisma.stockBalance.groupBy({
            by: ['warehouseId'],
            where: { tenantId, warehouseId: { in: warehouseIds }, quantityOnHand: { gt: 0 } },
            _sum: { quantityOnHand: true },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      this.monthSalesByBranch(tenantId, branchIds),
    ]);

    const whMap = new Map(warehouses.map((w) => [w.id, w]));
    const brMap = new Map(identityBranches.map((b) => [b.id, b]));
    const stockMap = new Map(
      stockAgg.map((s) => [
        s.warehouseId,
        { skuCount: s._count._all, totalQty: Number(s._sum.quantityOnHand ?? 0) },
      ]),
    );
    const salesMap = new Map(monthSales.map((s) => [s.retailBranchId, s]));

    return {
      branches: branches.map((b) => ({
        ...this.mapBranchRow(b, whMap, brMap, stockMap, salesMap),
        myStaffRole: roleByBranch.get(b.id) ?? null,
        deskContext: desk.isDeputation
          ? { isDeputation: true, homeRetailBranchId: desk.homeRetailBranchId }
          : { isDeputation: false },
      })),
    };
  }

  /**
   * One desk branch per employee: active deputation wins for the date; else primary/home staff branch.
   */
  async resolveEmployeeDeskBranch(tenantId: string, employeeId: string) {
    const staffRows = await this.prisma.manufactureRetailBranchStaff.findMany({
      where: { tenantId, employeeId, approvalStatus: 'ACTIVE' },
      select: { retailBranchId: true, staffRole: true, isPrimary: true, assignedAt: true },
      orderBy: [{ isPrimary: 'desc' }, { assignedAt: 'desc' }],
    });
    const links = staffRows.map((s) => ({
      retailBranchId: s.retailBranchId,
      staffRole: s.staffRole,
    }));

    const home = links[0];
    if (!home) {
      throw new NotFoundException('No active branch staff assignment');
    }

    const day = parseIstCalendarDate(istCalendarDate());
    const deputation = await this.prisma.manufactureEmployeeBranchMovement.findFirst({
      where: {
        tenantId,
        employeeId,
        movementType: ManufactureEmployeeBranchMovementType.DEPUTATION,
        status: ManufactureEmployeeBranchMovementStatus.APPROVED,
        startDate: { lte: day },
        OR: [{ endDate: null }, { endDate: { gte: day } }],
      },
      orderBy: { startDate: 'desc' },
    });

    if (deputation) {
      return {
        retailBranchId: deputation.toRetailBranchId,
        staffRole: deputation.staffRole,
        isDeputation: true,
        homeRetailBranchId: home.retailBranchId,
      };
    }

    const roleRank: Record<ManufactureRetailBranchStaffRole, number> = {
      MANAGER: 0,
      SALES: 1,
      ASSISTANT: 2,
    };
    const sorted = [...links].sort(
      (a, b) => roleRank[a.staffRole] - roleRank[b.staffRole],
    );
    const pick = sorted[0] ?? home;
    return {
      retailBranchId: pick.retailBranchId,
      staffRole: pick.staffRole,
      isDeputation: false,
      homeRetailBranchId: pick.retailBranchId,
    };
  }

  async getRetailBranch(tenantId: string, id: string) {
    await this.assertBranchesEnabled(tenantId);
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id, tenantId },
      include: {
        staff: {
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                employeeCode: true,
                mobile: true,
                designation: true,
              },
            },
          },
          orderBy: [{ staffRole: 'asc' }, { assignedAt: 'asc' }],
        },
      },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');

    const [warehouse, identityBranch, stockAgg, monthSales] = await Promise.all([
      branch.warehouseId
        ? this.prisma.warehouse.findFirst({ where: { id: branch.warehouseId, tenantId } })
        : Promise.resolve(null),
      this.prisma.branch.findFirst({ where: { id: branch.branchId, tenantId } }),
      branch.warehouseId
        ? this.prisma.stockBalance.aggregate({
            where: { tenantId, warehouseId: branch.warehouseId, quantityOnHand: { gt: 0 } },
            _sum: { quantityOnHand: true },
            _count: { _all: true },
          })
        : Promise.resolve({ _sum: { quantityOnHand: null }, _count: { _all: 0 } }),
      this.monthSalesByBranch(tenantId, [branch.id]),
    ]);

    const whMap = new Map(warehouse ? [[warehouse.id, warehouse]] : []);
    const brMap = new Map(identityBranch ? [[identityBranch.id, identityBranch]] : []);
    const stockMap = new Map(
      branch.warehouseId
        ? [
            [
              branch.warehouseId,
              {
                skuCount: stockAgg._count._all,
                totalQty: Number(stockAgg._sum.quantityOnHand ?? 0),
              },
            ],
          ]
        : [],
    );
    const salesMap = new Map(monthSales.map((s) => [s.retailBranchId, s]));

    const identityRow = identityBranch;
    const legalEntityId = identityRow?.legalEntityId ?? null;
    const [legalEntity, tenantSettings] = await Promise.all([
      legalEntityId
        ? this.prisma.legalEntity.findFirst({
            where: { id: legalEntityId, tenantId },
            select: { legalName: true, gstin: true },
          })
        : Promise.resolve(null),
      this.prisma.manufactureSettings.findUnique({
        where: { tenantId },
        select: { gstin: true },
      }),
    ]);

    const mapped = this.mapBranchRow(branch, whMap, brMap, stockMap, salesMap);
    const invoiceHeader = resolveInvoiceHeader(
      {
        name: mapped.name,
        address: mapped.address,
        city: mapped.city,
        state: mapped.state,
        contactPhone: mapped.contactPhone,
        branchProfile: mapped.branchProfile,
      },
      tenantSettings?.gstin ?? legalEntity?.gstin ?? null,
    );

    return {
      branch: {
        ...mapped,
        invoiceHeader,
        legalEntityName: legalEntity?.legalName ?? null,
        companyGstin: tenantSettings?.gstin ?? null,
        legalEntity: legalEntity
          ? { legalName: legalEntity.legalName, gstin: legalEntity.gstin }
          : null,
      },
    };
  }

  async createRetailBranch(
    tenantId: string,
    dto: {
      branchId?: string;
      legalEntityId?: string;
      warehouseId?: string;
      autoCreateWarehouse?: boolean;
      code?: string;
      name: string;
      branchType: ManufactureRetailBranchType;
      contactPhone?: string;
      contactEmail?: string;
      contactPerson?: string;
      address?: string;
      city?: string;
      state?: string;
      pincode?: string;
      branchLocation?: string;
      invoiceName?: string;
      gstin?: string;
      foodLicenseNo?: string;
      tradeLicenseNo?: string;
      metrologyLicenseNo?: string;
      labourLicenseNo?: string;
      invoicePrefix?: string;
      logoUrl?: string;
      partnerName?: string;
      investmentAmount?: number;
      eventStartDate?: string;
      eventEndDate?: string;
      locationNote?: string;
      notes?: string;
    },
    userId?: string,
  ) {
    await this.assertBranchesEnabled(tenantId);

    if (!dto.branchId && !dto.legalEntityId) {
      throw new BadRequestException('Select a company (main or child GST entity)');
    }

    const identityBranch = dto.branchId
      ? await this.prisma.branch.findFirst({
          where: { id: dto.branchId, tenantId, deletedAt: null },
        })
      : await this.resolveIdentityBranchForLegalEntity(tenantId, dto.legalEntityId!, userId);
    if (!identityBranch) throw new NotFoundException('Company branch not found');

    const legalEntityId = dto.legalEntityId ?? identityBranch.legalEntityId;
    if (legalEntityId) {
      const brandCount = await this.prisma.tenantBrand.count({
        where: { tenantId, legalEntityId, status: EntityStatus.ACTIVE },
      });
      if (!brandCount) {
        throw new BadRequestException(
          'This company has no brand yet. Open Setup → Group companies, add a brand for this GST unit, then create the outlet.',
        );
      }
    }
    const displayName = dto.name.trim();
    const code = dto.code?.trim()
      ? dto.code.trim().toUpperCase()
      : await this.generateRetailBranchCode(tenantId, legalEntityId, displayName);
    let warehouseId: string | null = dto.warehouseId ?? null;
    const autoCreateWarehouse = dto.autoCreateWarehouse ?? !warehouseId;
    if (autoCreateWarehouse) {
      const createdWh = await this.createRetailBranchWarehouse(
        tenantId,
        identityBranch,
        code,
        dto.name.trim(),
        userId,
      );
      warehouseId = createdWh.id;
    } else if (warehouseId) {
      const warehouse = await this.prisma.warehouse.findFirst({
        where: { id: warehouseId, tenantId, deletedAt: null },
      });
      if (!warehouse) throw new NotFoundException('Warehouse not found');
      if (warehouse.branchId && warehouse.branchId !== identityBranch.id) {
        throw new BadRequestException('Warehouse must belong to the selected company branch');
      }

      const existingWh = await this.prisma.manufactureRetailBranch.findFirst({
        where: { tenantId, warehouseId },
      });
      if (existingWh) {
        throw new BadRequestException(
          'This warehouse is already linked to a retail branch. Enable “Create dedicated warehouse” or pick an unused godown.',
        );
      }
    }

    const city = dto.city?.trim() || identityBranch.city;
    const state = dto.state?.trim() || identityBranch.state;
    const branchProfile = branchProfileToJson(
      mergeBranchProfile(
        defaultBranchProfile({
          name: displayName,
          city,
          state,
          address: dto.address?.trim(),
        }),
        {
          displayName,
          invoiceName: dto.invoiceName?.trim() || displayName,
          gstin: dto.gstin?.trim().toUpperCase(),
          foodLicenseNo: dto.foodLicenseNo?.trim(),
          tradeLicenseNo: dto.tradeLicenseNo?.trim(),
          metrologyLicenseNo: dto.metrologyLicenseNo?.trim(),
          labourLicenseNo: dto.labourLicenseNo?.trim(),
          invoicePrefix: dto.invoicePrefix?.trim().toUpperCase(),
          invoicePincode: dto.pincode?.trim(),
          invoiceAddress: dto.address?.trim(),
          invoiceCity: city ?? undefined,
          invoiceState: state ?? undefined,
          contactEmail: dto.contactEmail?.trim(),
          contactPerson: dto.contactPerson?.trim(),
          branchLocation: dto.branchLocation?.trim() || dto.locationNote?.trim(),
          logoUrl: dto.logoUrl?.trim(),
          documents: [],
        },
      ),
    ) as Prisma.InputJsonValue;

    const profileErr = validateBranchProfile(
      parseBranchProfile(branchProfile),
      state,
      identityBranch.state,
    );
    if (profileErr) throw new BadRequestException(profileErr);

    const branch = await this.prisma.manufactureRetailBranch.create({
      data: {
        tenantId,
        branchId: identityBranch.id,
        ...(warehouseId ? { warehouseId } : {}),
        code,
        name: displayName,
        branchType: dto.branchType,
        status: 'ACTIVE',
        contactPhone: dto.contactPhone?.trim() || null,
        address: dto.address?.trim() || null,
        city,
        state,
        branchProfile,
        partnerName: dto.partnerName?.trim() || null,
        investmentAmount: dto.investmentAmount ?? null,
        eventStartDate: dto.eventStartDate ? new Date(dto.eventStartDate) : null,
        eventEndDate: dto.eventEndDate ? new Date(dto.eventEndDate) : null,
        locationNote: dto.locationNote?.trim() || null,
        notes: dto.notes?.trim() || null,
        createdBy: userId,
      },
    });

    return this.getRetailBranch(tenantId, branch.id);
  }

  async updateRetailBranch(
    tenantId: string,
    id: string,
    dto: {
      name?: string;
      status?: string;
      warehouseId?: string | null;
      autoCreateWarehouse?: boolean;
      contactPhone?: string;
      address?: string;
      city?: string;
      state?: string;
      partnerName?: string;
      partnerPan?: string;
      commissionTdsPct?: number;
      investmentAmount?: number;
      agreementDocUrl?: string;
      eventStartDate?: string | null;
      eventEndDate?: string | null;
      locationNote?: string;
      notes?: string;
    },
    userId?: string,
  ) {
    await this.assertBranchesEnabled(tenantId);
    const existing = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id, tenantId },
    });
    if (!existing) throw new NotFoundException('Retail branch not found');

    let nextWarehouseId: string | null | undefined = undefined;
    if (dto.autoCreateWarehouse) {
      if (existing.warehouseId) {
        throw new BadRequestException(
          'Outlet godown is already fixed for this branch. Create a new outlet if you need another counter warehouse.',
        );
      }
      const identityBranch = await this.prisma.branch.findFirst({
        where: { id: existing.branchId, tenantId, deletedAt: null },
      });
      if (!identityBranch) throw new NotFoundException('Company branch not found');
      const createdWh = await this.createRetailBranchWarehouse(
        tenantId,
        identityBranch,
        existing.code,
        existing.name,
        userId,
      );
      nextWarehouseId = createdWh.id;
    } else if (dto.warehouseId !== undefined) {
      if (existing.warehouseId && dto.warehouseId !== existing.warehouseId) {
        throw new BadRequestException(
          'Outlet godown cannot be changed after it is linked. Stock ledger stays on the original warehouse.',
        );
      }
      if (dto.warehouseId === null || dto.warehouseId === '') {
        if (existing.warehouseId) {
          throw new BadRequestException('Outlet godown link cannot be removed once set.');
        }
        nextWarehouseId = null;
      } else {
        const identityBranch = await this.prisma.branch.findFirst({
          where: { id: existing.branchId, tenantId, deletedAt: null },
        });
        if (!identityBranch) throw new NotFoundException('Company branch not found');
        const warehouse = await this.prisma.warehouse.findFirst({
          where: { id: dto.warehouseId, tenantId, deletedAt: null },
        });
        if (!warehouse) throw new NotFoundException('Warehouse not found');
        if (warehouse.branchId && warehouse.branchId !== identityBranch.id) {
          throw new BadRequestException(
            'Godown must belong to the same company branch as this retail outlet (not another plant godown unless transferred).',
          );
        }
        const taken = await this.prisma.manufactureRetailBranch.findFirst({
          where: { tenantId, warehouseId: dto.warehouseId, id: { not: id } },
        });
        if (taken) {
          throw new BadRequestException('This godown is already linked to another retail outlet');
        }
        nextWarehouseId = dto.warehouseId;
      }
    }

    await this.prisma.manufactureRetailBranch.update({
      where: { id },
      data: {
        ...(nextWarehouseId !== undefined ? { warehouseId: nextWarehouseId } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.contactPhone !== undefined ? { contactPhone: dto.contactPhone?.trim() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.city !== undefined ? { city: dto.city?.trim() || null } : {}),
        ...(dto.state !== undefined ? { state: dto.state?.trim() || null } : {}),
        ...(dto.partnerName !== undefined ? { partnerName: dto.partnerName?.trim() || null } : {}),
        ...(dto.partnerPan !== undefined
          ? { partnerPan: dto.partnerPan?.trim().toUpperCase() || null }
          : {}),
        ...(dto.commissionTdsPct !== undefined ? { commissionTdsPct: dto.commissionTdsPct } : {}),
        ...(dto.investmentAmount !== undefined ? { investmentAmount: dto.investmentAmount } : {}),
        ...(dto.agreementDocUrl !== undefined
          ? { agreementDocUrl: dto.agreementDocUrl?.trim() || null }
          : {}),
        ...(dto.eventStartDate !== undefined
          ? { eventStartDate: dto.eventStartDate ? new Date(dto.eventStartDate) : null }
          : {}),
        ...(dto.eventEndDate !== undefined
          ? { eventEndDate: dto.eventEndDate ? new Date(dto.eventEndDate) : null }
          : {}),
        ...(dto.locationNote !== undefined ? { locationNote: dto.locationNote?.trim() || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
      },
    });

    return this.getRetailBranch(tenantId, id);
  }

  async isActiveBranchStaff(tenantId: string, branchId: string, employeeId: string) {
    const row = await this.prisma.manufactureRetailBranchStaff.findFirst({
      where: {
        tenantId,
        retailBranchId: branchId,
        employeeId,
        approvalStatus: 'ACTIVE',
      },
    });
    if (row) return true;

    const day = parseIstCalendarDate(istCalendarDate());
    const deputation = await this.prisma.manufactureEmployeeBranchMovement.findFirst({
      where: {
        tenantId,
        employeeId,
        toRetailBranchId: branchId,
        movementType: ManufactureEmployeeBranchMovementType.DEPUTATION,
        status: ManufactureEmployeeBranchMovementStatus.APPROVED,
        startDate: { lte: day },
        OR: [{ endDate: null }, { endDate: { gte: day } }],
      },
    });
    return !!deputation;
  }

  async isUserBranchStaff(tenantId: string, branchId: string, userId?: string) {
    if (!userId) return false;
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
      select: { id: true },
    });
    if (!employee) return false;
    return this.isActiveBranchStaff(tenantId, branchId, employee.id);
  }

  async assertBranchSalesAccess(
    tenantId: string,
    branchId: string,
    userId?: string,
    permissions?: string[],
  ) {
    await this.assertBranchesEnabled(tenantId);
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId, status: 'ACTIVE' },
    });
    if (!branch) throw new NotFoundException('Retail branch not found or inactive');

    const isStaff = await this.isUserBranchStaff(tenantId, branchId, userId);
    if (!canSellAtBranch(permissions, isStaff)) {
      throw new ForbiddenException(
        'Branch counter sales are restricted to branch team members. Company users cannot bill at branches.',
      );
    }
  }

  async updateBranchProfile(tenantId: string, branchId: string, dto: Partial<BranchProfile>) {
    await this.assertBranchesEnabled(tenantId);
    const existing = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!existing) throw new NotFoundException('Retail branch not found');

    const identityBranch = await this.prisma.branch.findFirst({
      where: { id: existing.branchId, tenantId },
      select: { state: true },
    });
    const profile = mergeBranchProfile(existing.branchProfile, dto);
    const err = validateBranchProfile(profile, existing.state, identityBranch?.state);
    if (err) throw new BadRequestException(err);
    const managers = await listActiveBranchManagers(this.prisma, tenantId, branchId);
    const managerIds = new Set(managers.map((m) => m.employeeId));
    const handoverErr = validateDefaultHandoverManager(profile, managerIds);
    if (handoverErr) throw new BadRequestException(handoverErr);

    await this.prisma.manufactureRetailBranch.update({
      where: { id: branchId },
      data: { branchProfile: branchProfileToJson(profile) as Prisma.InputJsonValue },
    });

    return this.getRetailBranch(tenantId, branchId);
  }

  async setBranchLogo(tenantId: string, branchId: string, logoUrl: string) {
    const existing = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!existing) throw new NotFoundException('Retail branch not found');
    const profile = mergeBranchProfile(existing.branchProfile, { logoUrl });
    await this.prisma.manufactureRetailBranch.update({
      where: { id: branchId },
      data: { branchProfile: branchProfileToJson(profile) as Prisma.InputJsonValue },
    });
    return this.getRetailBranch(tenantId, branchId);
  }

  async addBranchDocument(
    tenantId: string,
    branchId: string,
    doc: BranchProfileDocument,
  ) {
    const existing = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!existing) throw new NotFoundException('Retail branch not found');
    const profile = parseBranchProfile(existing.branchProfile);
    const documents = [...(profile.documents ?? []), { ...doc, uploadedAt: new Date().toISOString() }];
    const merged = mergeBranchProfile(existing.branchProfile, { documents });
    await this.prisma.manufactureRetailBranch.update({
      where: { id: branchId },
      data: { branchProfile: branchProfileToJson(merged) as Prisma.InputJsonValue },
    });
    return this.getRetailBranch(tenantId, branchId);
  }

  async removeBranchDocument(tenantId: string, branchId: string, index: number) {
    const existing = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!existing) throw new NotFoundException('Retail branch not found');
    const profile = parseBranchProfile(existing.branchProfile);
    const documents = (profile.documents ?? []).filter((_, i) => i !== index);
    const merged = mergeBranchProfile(existing.branchProfile, { documents });
    await this.prisma.manufactureRetailBranch.update({
      where: { id: branchId },
      data: { branchProfile: branchProfileToJson(merged) as Prisma.InputJsonValue },
    });
    return this.getRetailBranch(tenantId, branchId);
  }

  async listPendingStaff(tenantId: string, branchId?: string) {
    await this.assertBranchesEnabled(tenantId);
    const rows = await this.prisma.manufactureRetailBranchStaff.findMany({
      where: {
        tenantId,
        approvalStatus: 'PENDING_APPROVAL',
        ...(branchId ? { retailBranchId: branchId } : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            fullName: true,
            employeeCode: true,
            mobile: true,
            designation: true,
          },
        },
        retailBranch: { select: { id: true, code: true, name: true } },
      },
      orderBy: { assignedAt: 'desc' },
    });
    return {
      pending: rows.map((s) => ({
        id: s.id,
        branchId: s.retailBranchId,
        branchCode: s.retailBranch.code,
        branchName: s.retailBranch.name,
        staffRole: s.staffRole,
        isPrimary: s.isPrimary,
        assignedAt: s.assignedAt.toISOString(),
        employee: s.employee,
      })),
    };
  }

  async approveStaff(
    tenantId: string,
    branchId: string,
    employeeId: string,
    approverId?: string,
    permissions?: string[],
  ) {
    if (!canApproveBranchStaff(permissions)) {
      throw new ForbiddenException('Only HR or owner can approve branch staff');
    }
    const staff = await this.prisma.manufactureRetailBranchStaff.findFirst({
      where: { tenantId, retailBranchId: branchId, employeeId },
    });
    if (!staff) throw new NotFoundException('Staff assignment not found');
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
      select: { branchProfile: true },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');

    if (staff.approvalStatus === 'ACTIVE') {
      return this.getRetailBranch(tenantId, branchId);
    }

    if (staff.staffRole === 'MANAGER') {
      const slot = await assertSingleBranchManagerSlot(
        this.prisma,
        tenantId,
        branchId,
        employeeId,
      );
      if (!slot.ok) throw new ConflictException(slot.message);
    }

    await this.prisma.manufactureRetailBranchStaff.update({
      where: { id: staff.id },
      data: {
        approvalStatus: 'ACTIVE',
        approvedBy: approverId,
        approvedAt: new Date(),
        rejectionReason: null,
        ...(staff.staffRole === 'MANAGER' ? { isPrimary: true } : {}),
      },
    });

    if (staff.staffRole === 'MANAGER') {
      const profileJson = await syncDefaultHandoverManagerInProfile(
        this.prisma,
        tenantId,
        branchId,
        branch.branchProfile,
      );
      if (profileJson) {
        await this.prisma.manufactureRetailBranch.update({
          where: { id: branchId },
          data: { branchProfile: profileJson },
        });
      }
    }

    await this.hrmTeam.syncBranchOutletLoginRole(tenantId, employeeId, staff.staffRole, approverId);

    return this.getRetailBranch(tenantId, branchId);
  }

  async rejectStaff(
    tenantId: string,
    branchId: string,
    employeeId: string,
    reason: string,
    approverId?: string,
    permissions?: string[],
  ) {
    if (!canApproveBranchStaff(permissions)) {
      throw new ForbiddenException('Only HR or owner can reject branch staff');
    }
    const staff = await this.prisma.manufactureRetailBranchStaff.findFirst({
      where: { tenantId, retailBranchId: branchId, employeeId },
    });
    if (!staff) throw new NotFoundException('Staff assignment not found');

    await this.prisma.manufactureRetailBranchStaff.update({
      where: { id: staff.id },
      data: {
        approvalStatus: 'REJECTED',
        approvedBy: approverId,
        approvedAt: new Date(),
        rejectionReason: reason.trim(),
      },
    });

    return this.getRetailBranch(tenantId, branchId);
  }

  async assignStaff(
    tenantId: string,
    branchId: string,
    dto: {
      employeeId: string;
      staffRole: ManufactureRetailBranchStaffRole;
      isPrimary?: boolean;
    },
    userId?: string,
    permissions?: string[],
  ) {
    await this.assertBranchesEnabled(tenantId);
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');

    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: dto.employeeId, tenantId, isActive: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    let needsApproval = requiresStaffApproval(permissions);
    if (needsApproval && userId && branchManagerMaySelfAssignStaff(permissions)) {
      const managerOnBranch = await this.prisma.manufactureRetailBranchStaff.findFirst({
        where: {
          tenantId,
          retailBranchId: branchId,
          staffRole: 'MANAGER',
          approvalStatus: 'ACTIVE',
          employee: { userId, isActive: true },
        },
        select: { id: true },
      });
      if (managerOnBranch) needsApproval = false;
    }
    const approvalStatus = needsApproval ? 'PENDING_APPROVAL' : 'ACTIVE';

    if (dto.staffRole === 'MANAGER') {
      const slot = await assertSingleBranchManagerSlot(
        this.prisma,
        tenantId,
        branchId,
        dto.employeeId,
      );
      if (!slot.ok) throw new ConflictException(slot.message);
    }

    const isPrimary =
      dto.staffRole === 'MANAGER' && approvalStatus === 'ACTIVE'
        ? true
        : (dto.isPrimary ?? false);

    await this.prisma.manufactureRetailBranchStaff.upsert({
      where: {
        tenantId_retailBranchId_employeeId: {
          tenantId,
          retailBranchId: branchId,
          employeeId: dto.employeeId,
        },
      },
      create: {
        tenantId,
        retailBranchId: branchId,
        employeeId: dto.employeeId,
        staffRole: dto.staffRole,
        isPrimary,
        approvalStatus,
        approvedBy: needsApproval ? null : userId,
        approvedAt: needsApproval ? null : new Date(),
        createdBy: userId,
      },
      update: {
        staffRole: dto.staffRole,
        isPrimary,
        ...(needsApproval
          ? { approvalStatus: 'PENDING_APPROVAL', approvedBy: null, approvedAt: null }
          : { approvalStatus: 'ACTIVE', approvedBy: userId, approvedAt: new Date() }),
      },
    });

    if (dto.staffRole === 'MANAGER' && approvalStatus === 'ACTIVE') {
      const profileJson = await syncDefaultHandoverManagerInProfile(
        this.prisma,
        tenantId,
        branchId,
        branch.branchProfile,
      );
      if (profileJson) {
        await this.prisma.manufactureRetailBranch.update({
          where: { id: branchId },
          data: { branchProfile: profileJson },
        });
      }
    }

    if (approvalStatus === 'ACTIVE') {
      await this.hrmTeam.syncBranchOutletLoginRole(
        tenantId,
        dto.employeeId,
        dto.staffRole,
        userId,
      );
    }

    const identityBranch = await this.prisma.branch.findFirst({
      where: { id: branch.branchId, tenantId },
      select: { legalEntityId: true },
    });
    const fieldDeskRoles = new Set([
      'MFG_BRANCH_AUDITOR',
      'MFG_SALES_EXEC',
      'MFG_MARKETING_EXEC',
    ]);
    const keepFieldPlacement =
      employee.workPlacement === 'FIELD' || fieldDeskRoles.has(employee.roleCode ?? '');
    await this.prisma.manufactureEmployee.update({
      where: { id: dto.employeeId },
      data: {
        ...(keepFieldPlacement ? {} : { workPlacement: 'TRADE_BRANCH' }),
        ...(identityBranch?.legalEntityId ? { legalEntityId: identityBranch.legalEntityId } : {}),
      },
    });

    await syncUserOrgFromEmployee(this.prisma, tenantId, dto.employeeId);

    return this.getRetailBranch(tenantId, branchId);
  }

  async removeStaff(tenantId: string, branchId: string, employeeId: string) {
    await this.assertBranchesEnabled(tenantId);
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: branchId, tenantId },
      select: { branchProfile: true },
    });
    await this.prisma.manufactureRetailBranchStaff.deleteMany({
      where: { tenantId, retailBranchId: branchId, employeeId },
    });
    if (branch) {
      const profileJson = await syncDefaultHandoverManagerInProfile(
        this.prisma,
        tenantId,
        branchId,
        branch.branchProfile,
      );
      if (profileJson) {
        await this.prisma.manufactureRetailBranch.update({
          where: { id: branchId },
          data: { branchProfile: profileJson },
        });
      }
    }
    return this.getRetailBranch(tenantId, branchId);
  }

  async updateStaffAgreement(
    tenantId: string,
    branchId: string,
    employeeId: string,
    agreementDocUrl: string,
  ) {
    await this.assertBranchesEnabled(tenantId);
    const staff = await this.prisma.manufactureRetailBranchStaff.findFirst({
      where: { tenantId, retailBranchId: branchId, employeeId },
    });
    if (!staff) throw new NotFoundException('Staff assignment not found');

    await this.prisma.manufactureRetailBranchStaff.update({
      where: { id: staff.id },
      data: { agreementDocUrl },
    });

    return this.getRetailBranch(tenantId, branchId);
  }

  async branchSalesReport(
    tenantId: string,
    params: { branchId?: string; from?: string; to?: string; createdBy?: string },
  ) {
    await this.assertBranchesEnabled(tenantId);
    const today = istCalendarDate();
    const fromStr = params.from?.slice(0, 10) ?? `${today.slice(0, 7)}-01`;
    const toStr = params.to?.slice(0, 10) ?? today;
    const rangeStart = dbDateFromIstCalendar(fromStr);
    const rangeEnd = dbDateFromIstCalendar(addIstCalendarDays(toStr, 1));
    const rangeStartTs = parseIstCalendarDate(fromStr);
    const rangeEndTs = parseIstCalendarDate(addIstCalendarDays(toStr, 1));

    const billsRaw = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        retailBranchId: params.branchId ? params.branchId : { not: null },
        ...(params.createdBy ? { createdBy: params.createdBy } : {}),
        OR: [
          { billDate: { gte: rangeStart, lt: rangeEnd } },
          {
            retailBranchId: { not: null },
            createdAt: { gte: rangeStartTs, lt: rangeEndTs },
          },
        ],
      },
      include: {
        lines: true,
        payments: {
          select: {
            amount: true,
            paymentMode: true,
            notes: true,
            transactionRef: true,
            documentUrl: true,
            documentName: true,
          },
        },
      },
      orderBy: { billDate: 'desc' },
    });

    const bills = billsRaw.filter((b) => {
      if (!b.retailBranchId) {
        return businessDateFromDb(b.billDate) >= fromStr && businessDateFromDb(b.billDate) <= toStr;
      }
      const day = retailSaleCalendarDay(b.billDate, b.createdAt);
      return day >= fromStr && day <= toStr;
    });

    const branchIds = [...new Set(bills.map((b) => b.retailBranchId).filter(Boolean))] as string[];
    const branches = branchIds.length
      ? await this.prisma.manufactureRetailBranch.findMany({
          where: { id: { in: branchIds }, tenantId },
          select: { id: true, code: true, name: true, branchType: true, branchId: true },
        })
      : [];
    const brMap = new Map(branches.map((b) => [b.id, b]));
    const identityBranchIds = [...new Set(branches.map((b) => b.branchId).filter(Boolean))] as string[];
    const identityBranches = identityBranchIds.length
      ? await this.prisma.branch.findMany({
          where: { id: { in: identityBranchIds }, tenantId },
          select: { id: true, legalEntityId: true },
        })
      : [];
    const legalEntityByIdentityBranch = new Map(
      identityBranches.map((ib) => [ib.id, ib.legalEntityId]),
    );

    const creatorIds = [...new Set(bills.map((b) => b.createdBy).filter(Boolean))] as string[];
    const sellerEmployees = creatorIds.length
      ? await this.prisma.manufactureEmployee.findMany({
          where: { tenantId, userId: { in: creatorIds } },
          select: { userId: true, fullName: true, employeeCode: true },
        })
      : [];
    const sellerByUserId = new Map(
      sellerEmployees.filter((e) => e.userId).map((e) => [e.userId!, e]),
    );

    const byStaff = new Map<
      string,
      { staffKey: string; staffName: string; employeeCode?: string; billCount: number; grandTotal: number }
    >();
    for (const bill of bills) {
      const emp = bill.createdBy ? sellerByUserId.get(bill.createdBy) : undefined;
      const staffKey = bill.createdBy ?? 'unknown';
      const staffName = emp?.fullName ?? (bill.createdBy ? 'Staff' : '—');
      const row = byStaff.get(staffKey) ?? {
        staffKey,
        staffName,
        employeeCode: emp?.employeeCode,
        billCount: 0,
        grandTotal: 0,
      };
      row.billCount += 1;
      row.grandTotal += Number(bill.grandTotal);
      byStaff.set(staffKey, row);
    }

    const byBranch = new Map<
      string,
      { branchId: string; billCount: number; grandTotal: number; taxAmount: number }
    >();
    for (const bill of bills) {
      if (!bill.retailBranchId) continue;
      const row = byBranch.get(bill.retailBranchId) ?? {
        branchId: bill.retailBranchId,
        billCount: 0,
        grandTotal: 0,
        taxAmount: 0,
      };
      row.billCount += 1;
      row.grandTotal += Number(bill.grandTotal);
      row.taxAmount += Number(bill.taxAmount);
      byBranch.set(bill.retailBranchId, row);
    }

    const variantMeta = new Map<
      string,
      {
        variantName: string;
        imageUrl: string | null;
        productName: string;
        brandName: string | null;
      }
    >();
    if (params.branchId) {
      const variantIds = [
        ...new Set(bills.flatMap((b) => b.lines.map((l) => l.tenantProductVariantId))),
      ];
      if (variantIds.length) {
        const variantRows = await this.prisma.tenantProductVariant.findMany({
          where: { tenantId, id: { in: variantIds } },
          select: {
            id: true,
            variantName: true,
            imageUrl: true,
            tenantProduct: {
              select: {
                name: true,
                imageUrl: true,
                tenantBrand: { select: { name: true } },
                brand: { select: { name: true } },
              },
            },
          },
        });
        for (const v of variantRows) {
          const brandName =
            v.tenantProduct.tenantBrand?.name ?? v.tenantProduct.brand?.name ?? null;
          variantMeta.set(v.id, {
            variantName: v.variantName,
            imageUrl: v.imageUrl ?? v.tenantProduct.imageUrl,
            productName: v.tenantProduct.name,
            brandName,
          });
        }
      }
    }

    return {
      period: { from: fromStr, to: toStr },
      summary: {
        billCount: bills.length,
        grandTotal: bills.reduce((s, b) => s + Number(b.grandTotal), 0),
        taxAmount: bills.reduce((s, b) => s + Number(b.taxAmount), 0),
      },
      byBranch: [...byBranch.values()].map((r) => ({
        ...r,
        branch: brMap.get(r.branchId) ?? null,
      })),
      byStaff: [...byStaff.values()].sort((a, b) => b.grandTotal - a.grandTotal),
      bills: [...bills]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((b) => ({
        id: b.id,
        billNo: b.billNo,
        billDate: businessDateFromDb(b.billDate),
        createdAt: b.createdAt.toISOString(),
        createdBy: b.createdBy,
        soldByName:
          b.createdBy ? sellerByUserId.get(b.createdBy)?.fullName ?? 'Staff' : null,
        soldByCode: b.createdBy ? sellerByUserId.get(b.createdBy)?.employeeCode ?? null : null,
        customerName: b.customerName,
        paymentMode: b.paymentMode,
        paymentLabel: formatRetailPaymentModeLabel({
          paymentMode: b.paymentMode,
          payments: b.payments,
        }),
        payments: b.payments.map((p) => ({
          paymentMode: p.paymentMode,
          amount: Number(p.amount),
          notes: p.notes,
          transactionRef: p.transactionRef,
          documentUrl: p.documentUrl,
          documentName: p.documentName,
        })),
        grandTotal: Number(b.grandTotal),
        amountPaid: Number(b.amountPaid ?? 0),
        balanceDue: Number(b.balanceDue ?? 0),
        status: b.status,
        notes: b.notes,
        retailBranchId: b.retailBranchId,
        branch: b.retailBranchId
          ? (() => {
              const br = brMap.get(b.retailBranchId);
              if (!br) return null;
              return {
                ...br,
                legalEntityId: legalEntityByIdentityBranch.get(br.branchId) ?? null,
              };
            })()
          : null,
        lineCount: b.lines.length,
        ...(params.branchId
          ? {
              lines: b.lines.map((l) => {
                const meta = variantMeta.get(l.tenantProductVariantId);
                return {
                  variantId: l.tenantProductVariantId,
                  productName: meta?.productName ?? l.productName,
                  variantName: meta?.variantName ?? null,
                  brandName: meta?.brandName ?? null,
                  imageUrl: meta?.imageUrl ?? null,
                  quantity: Number(l.quantity),
                  lineTotal: Number(l.lineTotal),
                  taxableAmount: Number(l.taxableAmount ?? 0),
                };
              }),
            }
          : {}),
      })),
    };
  }

  /** Retail bills for return: latest list, or fuzzy phone (last digits) / invoice fragment. */
  async searchRetailBillsForReturn(
    tenantId: string,
    retailBranchId: string,
    opts: { phone?: string; billNo?: string; query?: string; limit?: number },
  ) {
    await this.assertRetailBranchForSale(tenantId, retailBranchId);
    const limit = Math.min(Math.max(opts.limit ?? 30, 1), 50);
    const since = new Date();
    since.setDate(since.getDate() - 120);

    const sinceCal = addIstCalendarDays(istCalendarDate(), -120);
    const sinceBillDate = dbDateFromIstCalendar(sinceCal);

    const baseWhere: Prisma.ManufactureSupplyBillWhereInput = {
      tenantId,
      retailBranchId,
      status: { not: ManufactureSupplyBillStatus.CANCELLED },
      saleChannel: { not: 'INTERNAL' },
      OR: [{ createdAt: { gte: since } }, { billDate: { gte: sinceBillDate } }],
    };

    const rawQ = (opts.query ?? '').trim();
    let phoneDigits = (opts.phone ?? '').replace(/\D/g, '');
    let billNoQ = (opts.billNo ?? '').trim();

    if (rawQ) {
      const digits = rawQ.replace(/\D/g, '');
      const compact = rawQ.replace(/\s/g, '');
      const alphaNum = compact.replace(/[^a-zA-Z0-9\-]/g, '');
      if (digits.length >= 10) {
        phoneDigits = digits.slice(-10);
        if (alphaNum.length >= 2) billNoQ = alphaNum;
      } else if (digits.length >= 3 && digits.length === compact.replace(/-/g, '').length) {
        billNoQ = digits;
      } else if (compact.length >= 2) {
        billNoQ = alphaNum.length >= 2 ? alphaNum : compact;
        if (digits.length >= 10) phoneDigits = digits.slice(-10);
        else if (digits.length >= 3 && /^[6-9]/.test(digits)) phoneDigits = digits;
      }
    }

    const hasFilter = phoneDigits.length >= 3 || billNoQ.length >= 2;

    let bills: Array<
      Prisma.ManufactureSupplyBillGetPayload<{
        include: {
          lines: { select: { id: true } };
          payments: { select: { paymentMode: true; amount: true } };
        };
      }>
    >;

    if (!hasFilter) {
      bills = await this.prisma.manufactureSupplyBill.findMany({
        where: baseWhere,
        include: {
          lines: { select: { id: true } },
          payments: { select: { paymentMode: true, amount: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      });
      return {
        mode: 'recent' as const,
        bills: await this.mapBillsForReturnSearch(tenantId, bills),
      };
    }

    const orClause: Prisma.ManufactureSupplyBillWhereInput[] = [];
    if (billNoQ.length >= 2) {
      orClause.push({ billNo: { contains: billNoQ, mode: 'insensitive' } });
      if (/^\d+$/.test(billNoQ)) {
        const stripped = billNoQ.replace(/^0+/, '');
        if (stripped.length >= 2 && stripped !== billNoQ) {
          orClause.push({ billNo: { contains: stripped, mode: 'insensitive' } });
        }
      }
    }
    if (phoneDigits.length >= 3) {
      const tail10 = phoneDigits.slice(-10);
      const tail4 = phoneDigits.slice(-4);
      const partnerOr: Prisma.BusinessPartnerWhereInput[] = [
        { mobile: { endsWith: tail10 } },
      ];
      if (phoneDigits.length >= 4 && phoneDigits.length < 10) {
        partnerOr.push({ mobile: { contains: phoneDigits } });
      }
      if (tail4.length === 4) {
        partnerOr.push({ mobile: { endsWith: tail4 } });
      }
      const partners = await this.prisma.businessPartner.findMany({
        where: { tenantId, OR: partnerOr },
        select: { id: true },
        take: 80,
      });
      const partnerIds = partners.map((p) => p.id);
      if (partnerIds.length) {
        orClause.push({ partnerId: { in: partnerIds } });
      }
    }

    if (!orClause.length) {
      return { mode: 'search' as const, bills: [] as Array<Record<string, unknown>> };
    }

    bills = await this.prisma.manufactureSupplyBill.findMany({
      where: { ...baseWhere, OR: orClause },
      include: {
        lines: { select: { id: true } },
        payments: { select: { paymentMode: true, amount: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return {
      mode: 'search' as const,
      bills: await this.mapBillsForReturnSearch(tenantId, bills),
    };
  }

  private async mapBillsForReturnSearch(
    tenantId: string,
    bills: Array<
      Prisma.ManufactureSupplyBillGetPayload<{
        include: {
          lines: { select: { id: true } };
          payments: { select: { paymentMode: true; amount: true } };
        };
      }>
    >,
  ) {
    const partnerMap = new Map<string, { mobile: string | null; displayName: string }>();
    const pids = [...new Set(bills.map((b) => b.partnerId).filter(Boolean))] as string[];
    if (pids.length) {
      const partners = await this.prisma.businessPartner.findMany({
        where: { tenantId, id: { in: pids } },
        select: { id: true, mobile: true, displayName: true },
      });
      for (const p of partners) partnerMap.set(p.id, p);
    }
    return bills.map((b) => {
      const partner = b.partnerId ? partnerMap.get(b.partnerId) : undefined;
      return {
        id: b.id,
        billNo: b.billNo,
        billDate: businessDateFromDb(b.billDate),
        createdAt: b.createdAt.toISOString(),
        customerName: b.customerName ?? partner?.displayName ?? 'Walk-in customer',
        customerPhone: partner?.mobile ?? null,
        paymentMode: b.paymentMode,
        paymentLabel: formatRetailPaymentModeLabel({
          paymentMode: b.paymentMode,
          payments: b.payments,
        }),
        payments: b.payments.map((p) => ({
          paymentMode: p.paymentMode,
          amount: Number(p.amount),
        })),
        grandTotal: Number(b.grandTotal),
        lineCount: b.lines.length,
      };
    });
  }

  async assertRetailBranchForSale(tenantId: string, retailBranchId: string) {
    await this.assertBranchesEnabled(tenantId);
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId, status: 'ACTIVE' },
    });
    if (!branch) throw new NotFoundException('Retail branch not found or inactive');
    return branch;
  }

  private async monthSalesByBranch(tenantId: string, branchIds: string[]) {
    if (!branchIds.length) return [];
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const rows = await this.prisma.manufactureSupplyBill.groupBy({
      by: ['retailBranchId'],
      where: {
        tenantId,
        retailBranchId: { in: branchIds },
        billDate: { gte: monthStart },
      },
      _count: { _all: true },
      _sum: { grandTotal: true },
    });
    return rows
      .filter((r) => r.retailBranchId)
      .map((r) => ({
        retailBranchId: r.retailBranchId!,
        billCount: r._count._all,
        monthSales: Number(r._sum.grandTotal ?? 0),
      }));
  }

  private mapBranchRow(
    b: {
      id: string;
      branchId: string;
      warehouseId: string | null;
      code: string;
      name: string;
      branchType: ManufactureRetailBranchType;
      status: string;
      contactPhone: string | null;
      address: string | null;
      city: string | null;
      state: string | null;
      partnerName: string | null;
      investmentAmount: unknown;
      agreementDocUrl: string | null;
      eventStartDate: Date | null;
      eventEndDate: Date | null;
      locationNote: string | null;
      notes: string | null;
      createdAt: Date;
      staff?: Array<{
        id: string;
        staffRole: ManufactureRetailBranchStaffRole;
        isPrimary: boolean;
        agreementDocUrl?: string | null;
        assignedAt: Date;
        employee: {
          id: string;
          fullName: string;
          employeeCode: string;
          mobile: string | null;
          designation?: string | null;
        };
      }>;
    },
    whMap: Map<string, { id: string; name: string; code: string; gstin: string | null; city: string | null; state: string | null }>,
    brMap: Map<
      string,
      { id: string; name: string; code: string; state: string | null; city: string | null; legalEntityId?: string | null }
    >,
    stockMap: Map<string, { skuCount: number; totalQty: number }>,
    salesMap: Map<string, { billCount: number; monthSales: number }>,
  ) {
    const stock = b.warehouseId
      ? (stockMap.get(b.warehouseId) ?? { skuCount: 0, totalQty: 0 })
      : { skuCount: 0, totalQty: 0 };
    const sales = salesMap.get(b.id) ?? { billCount: 0, monthSales: 0 };
    return {
      id: b.id,
      branchId: b.branchId,
      warehouseId: b.warehouseId,
      code: b.code,
      name: b.name,
      branchType: b.branchType,
      status: b.status,
      contactPhone: b.contactPhone,
      address: b.address,
      city: b.city,
      state: b.state,
      partnerName: b.partnerName,
      partnerPan: (b as { partnerPan?: string | null }).partnerPan ?? null,
      commissionTdsPct:
        (b as { commissionTdsPct?: unknown }).commissionTdsPct != null
          ? Number((b as { commissionTdsPct?: unknown }).commissionTdsPct)
          : 10,
      investmentAmount: b.investmentAmount != null ? Number(b.investmentAmount) : null,
      agreementDocUrl: b.agreementDocUrl,
      eventStartDate: b.eventStartDate?.toISOString().slice(0, 10) ?? null,
      eventEndDate: b.eventEndDate?.toISOString().slice(0, 10) ?? null,
      locationNote: b.locationNote,
      notes: b.notes,
      branchProfile: parseBranchProfile((b as { branchProfile?: unknown }).branchProfile),
      createdAt: b.createdAt.toISOString(),
      warehouse: b.warehouseId ? (whMap.get(b.warehouseId) ?? null) : null,
      companyBranch: brMap.get(b.branchId) ?? null,
      legalEntityId: brMap.get(b.branchId)?.legalEntityId ?? null,
      stockSummary: stock,
      monthSales: sales.monthSales,
      monthBillCount: sales.billCount,
      staff: (b.staff ?? []).map((s) => ({
        id: s.id,
        staffRole: s.staffRole,
        isPrimary: s.isPrimary,
        approvalStatus: (s as { approvalStatus?: string }).approvalStatus ?? 'ACTIVE',
        rejectionReason: (s as { rejectionReason?: string | null }).rejectionReason ?? null,
        agreementDocUrl: s.agreementDocUrl ?? null,
        assignedAt: s.assignedAt.toISOString(),
        employee: s.employee,
      })),
    };
  }

  private async resolveIdentityBranchForLegalEntity(
    tenantId: string,
    legalEntityId: string,
    createdBy?: string,
  ) {
    const entity = await this.prisma.legalEntity.findFirst({
      where: { id: legalEntityId, tenantId, status: EntityStatus.ACTIVE },
    });
    if (!entity) throw new NotFoundException('Company not found');

    const candidates = await this.prisma.branch.findMany({
      where: { tenantId, legalEntityId, deletedAt: null, status: EntityStatus.ACTIVE },
      orderBy: { code: 'asc' },
    });
    if (!candidates.length) {
      const provisioned = await this.orgProvision.provisionTradingUnit(
        tenantId,
        {
          id: entity.id,
          legalName: entity.legalName,
          gstin: entity.gstin,
          state: entity.state,
          stateCode: entity.stateCode,
          city: entity.city,
        },
        createdBy,
      );
      const branch = await this.prisma.branch.findFirst({
        where: { id: provisioned.branch.id, tenantId, deletedAt: null },
      });
      if (!branch) {
        throw new BadRequestException(
          `Could not provision company branch for "${entity.legalName}". Try Group → Structure or contact support.`,
        );
      }
      return branch;
    }
    return (
      candidates.find((b) => /MAIN|HQ|PLANT-1/i.test(b.code)) ??
      candidates[0]
    );
  }

  private slugRetailToken(value: string, max = 8) {
    return value
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
      .slice(0, max);
  }

  private async generateRetailBranchCode(
    tenantId: string,
    legalEntityId: string | null | undefined,
    displayName: string,
  ) {
    let entityTag = 'CO';
    if (legalEntityId) {
      const entity = await this.prisma.legalEntity.findFirst({
        where: { id: legalEntityId, tenantId },
        select: { legalName: true, isPrimary: true, gstin: true },
      });
      if (entity?.isPrimary) entityTag = 'HQ';
      else if (entity?.gstin && entity.gstin.length >= 12) {
        entityTag = entity.gstin.slice(7, 11);
      } else {
        entityTag = this.slugRetailToken(entity?.legalName ?? 'CO', 4);
      }
    }
    const outletTag = this.slugRetailToken(displayName, 8) || 'OUTLET';
    let base = `RB-${entityTag}-${outletTag}`.replace(/[^A-Z0-9-]/g, '').slice(0, 44);
    let code = base;
    let suffix = 1;
    while (
      await this.prisma.manufactureRetailBranch.findFirst({
        where: { tenantId, code },
        select: { id: true },
      })
    ) {
      code = `${base}-${suffix++}`.slice(0, 50);
    }
    return code;
  }

  /** Child / trading GST unit — central DEPOT (created with provisionTradingUnit). */
  async resolveDepotWarehouseId(tenantId: string, legalEntityId: string): Promise<string | null> {
    const depot = await this.prisma.warehouse.findFirst({
      where: {
        tenantId,
        legalEntityId,
        deletedAt: null,
        warehouseKind: WarehouseKind.DEPOT,
        status: EntityStatus.ACTIVE,
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    return depot?.id ?? null;
  }

  /**
   * Stock ledger is warehouse-scoped. New outlets auto-create BRANCH_STORE on create;
   * legacy branches without a godown must create one once in settings.
   */
  async ensureRetailBranchWarehouse(
    tenantId: string,
    retailBranchId: string,
    _userId?: string,
  ): Promise<string> {
    const branch = await this.prisma.manufactureRetailBranch.findFirst({
      where: { id: retailBranchId, tenantId },
    });
    if (!branch) throw new NotFoundException('Retail branch not found');
    if (branch.warehouseId) return branch.warehouseId;

    throw new BadRequestException(
      'This branch has no stock godown yet. Open Branches → outlet settings → create or link a dedicated warehouse before billing, transfers, or stock receive. Until then use branch stock register for simple goods tracking.',
    );
  }

  private async createRetailBranchWarehouse(
    tenantId: string,
    identityBranch: {
      id: string;
      businessUnitId: string;
      legalEntityId: string | null;
      state: string | null;
      stateCode: string | null;
      city: string | null;
      pincode: string | null;
      address: string | null;
    },
    retailCode: string,
    retailName: string,
    userId?: string,
  ) {
    const slug = retailCode.replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'RB';
    let code = `RB-${slug}`;
    let suffix = 1;
    while (
      await this.prisma.warehouse.findFirst({
        where: { tenantId, code, deletedAt: null },
        select: { id: true },
      })
    ) {
      code = `RB-${slug}-${suffix++}`;
    }

    return this.prisma.warehouse.create({
      data: {
        tenantId,
        businessUnitId: identityBranch.businessUnitId,
        branchId: identityBranch.id,
        legalEntityId: identityBranch.legalEntityId,
        name: `${retailName} Store`,
        code,
        address: identityBranch.address,
        city: identityBranch.city,
        state: identityBranch.state,
        stateCode: identityBranch.stateCode,
        pincode: identityBranch.pincode,
        warehouseKind: WarehouseKind.BRANCH_STORE,
        status: EntityStatus.ACTIVE,
        createdBy: userId,
      },
    });
  }
}
