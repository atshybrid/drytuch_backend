import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  EntityStatus,
  ManufactureFieldCashHandoverStatus,
  ManufacturePaymentApprovalStatus,
  ManufactureProductKind,
  ManufactureStockTransferStatus,
  ManufactureSupplyBillStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { resolveFieldRepWarehouse } from './manufacturing-field-desk.util';
import type {
  SubmitFieldCashHandoverDto,
  SubmitFieldVanLoadRequestDto,
} from './dto/manufacturing-field-desk.dto';
import { ManufacturingTreasuryService } from './manufacturing-treasury.service';
import { ManufacturingWarehouseService } from './manufacturing-warehouse.service';

@Injectable()
export class ManufacturingFieldDeskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly warehouse: ManufacturingWarehouseService,
    @Optional() @Inject(ManufacturingTreasuryService)
    private readonly treasury?: ManufacturingTreasuryService,
  ) {}

  private async employeeForUser(tenantId: string, userId: string) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
      include: {
        warehouseAssignments: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
        workSiteAssignments: {
          where: { OR: [{ toDate: null }, { toDate: { gte: new Date() } }] },
          include: { workSite: true },
        },
        fleetVehicleAssignments: {
          where: {
            OR: [{ activeTo: null }, { activeTo: { gte: new Date() } }],
          },
          include: { vehicle: true },
          orderBy: [{ isPrimary: 'desc' }, { activeFrom: 'desc' }],
        },
      },
    });
    if (!employee) throw new NotFoundException('Employee profile not found for this login');
    return employee;
  }

  async getMyDeskContext(tenantId: string, userId: string) {
    const employee = await this.employeeForUser(tenantId, userId);
    const warehouse = await resolveFieldRepWarehouse(this.prisma, tenantId, employee);
    let legalEntityName: string | null = null;
    if (employee.legalEntityId) {
      const ent = await this.prisma.legalEntity.findFirst({
        where: { id: employee.legalEntityId, tenantId },
        select: { legalName: true },
      });
      legalEntityName = ent?.legalName ?? null;
    }

    const vehicleAssign = employee.fleetVehicleAssignments[0];
    const vehicle = vehicleAssign?.vehicle;
    let fleetRetailBranchId: string | null = vehicle?.primaryRetailBranchId ?? null;
    if (!fleetRetailBranchId && vehicle) {
      const link = await this.prisma.manufactureFleetVehicleBranch.findFirst({
        where: { tenantId, vehicleId: vehicle.id },
        orderBy: [{ isPrimary: 'desc' }],
      });
      fleetRetailBranchId = link?.retailBranchId ?? null;
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const visits = await this.prisma.manufactureAttendancePunch.count({
      where: {
        tenantId,
        employeeId: employee.id,
        punchType: 'VISIT',
        punchedAt: { gte: today },
      },
    });

    const openHandover = await this.prisma.manufactureFieldCashHandover.findFirst({
      where: {
        tenantId,
        employeeId: employee.id,
        status: { in: ['SUBMITTED', 'ACCOUNTANT_APPROVED'] },
      },
      orderBy: { submittedAt: 'desc' },
    });

    const billWhere = {
      tenantId,
      OR: [{ fieldEmployeeId: employee.id }, { createdBy: userId, saleChannel: 'FIELD' }],
    };
    const todayBills = await this.prisma.manufactureSupplyBill.findMany({
      where: { ...billWhere, billDate: { gte: today } },
      select: { grandTotal: true, balanceDue: true },
    });
    const openBills = await this.prisma.manufactureSupplyBill.findMany({
      where: {
        ...billWhere,
        status: {
          in: [
            ManufactureSupplyBillStatus.OPEN,
            ManufactureSupplyBillStatus.PARTIALLY_PAID,
          ],
        },
        balanceDue: { gt: 0 },
      },
      select: { balanceDue: true },
    });
    const pendingPayCount = await this.prisma.manufactureSupplyBillPayment.count({
      where: {
        tenantId,
        status: ManufacturePaymentApprovalStatus.PENDING_APPROVAL,
        supplyBill: { fieldEmployeeId: employee.id },
      },
    });

    return {
      employee: {
        id: employee.id,
        fullName: employee.fullName,
        employeeCode: employee.employeeCode,
        roleCode: employee.roleCode,
        legalEntityId: employee.legalEntityId,
        legalEntityName,
      },
      warehouse: warehouse
        ? { id: warehouse.id, name: warehouse.name, code: warehouse.code }
        : null,
      workSites: employee.workSiteAssignments.map((a) => ({
        id: a.workSite.id,
        name: a.workSite.name,
        code: a.workSite.code,
        siteType: a.workSite.siteType,
        latitude: a.workSite.latitude ? Number(a.workSite.latitude) : null,
        longitude: a.workSite.longitude ? Number(a.workSite.longitude) : null,
        geofenceRadiusM: a.workSite.geofenceRadiusM,
      })),
      vehicle: vehicle
        ? {
            id: vehicle.id,
            registrationNo: vehicle.registrationNo,
            nickname: vehicle.nickname,
            currentOdometerKm: vehicle.currentOdometerKm,
            fleetRetailBranchId,
          }
        : null,
      today: {
        visitPunchCount: visits,
        billCount: todayBills.length,
        salesTotal: todayBills.reduce((s, b) => s + Number(b.grandTotal), 0),
        balanceDueTotal: openBills.reduce((s, b) => s + Number(b.balanceDue), 0),
        openBillCount: openBills.length,
        pendingPaymentApprovals: pendingPayCount,
      },
      pendingCashHandover: openHandover
        ? {
            id: openHandover.id,
            status: openHandover.status,
            amountInr: Number(openHandover.amountInr),
          }
        : null,
    };
  }

  async submitCashHandover(
    tenantId: string,
    userId: string,
    dto: SubmitFieldCashHandoverDto,
  ) {
    const employee = await this.employeeForUser(tenantId, userId);
    const open = await this.prisma.manufactureFieldCashHandover.findFirst({
      where: {
        tenantId,
        employeeId: employee.id,
        status: { in: ['SUBMITTED', 'ACCOUNTANT_APPROVED'] },
      },
    });
    if (open) {
      throw new BadRequestException('You already have a cash handover pending approval');
    }

    const businessDate = new Date(dto.businessDate);
    const row = await this.prisma.manufactureFieldCashHandover.create({
      data: {
        tenantId,
        employeeId: employee.id,
        legalEntityId: employee.legalEntityId,
        businessDate,
        amountInr: dto.amountInr,
        notes: dto.notes?.trim(),
        status: ManufactureFieldCashHandoverStatus.SUBMITTED,
        createdBy: userId,
      },
    });
    return { handover: row };
  }

  async listCashHandovers(tenantId: string, status?: string) {
    const where: { tenantId: string; status?: ManufactureFieldCashHandoverStatus } = { tenantId };
    if (status) {
      where.status = status as ManufactureFieldCashHandoverStatus;
    }
    const rows = await this.prisma.manufactureFieldCashHandover.findMany({
      where,
      include: {
        employee: { select: { id: true, fullName: true, employeeCode: true } },
      },
      orderBy: { submittedAt: 'desc' },
      take: 200,
    });
    return {
      handovers: rows.map((h) => ({
        id: h.id,
        employeeId: h.employeeId,
        employeeName: h.employee.fullName,
        employeeCode: h.employee.employeeCode,
        legalEntityId: h.legalEntityId,
        businessDate: h.businessDate,
        amountInr: Number(h.amountInr),
        status: h.status,
        notes: h.notes,
        submittedAt: h.submittedAt,
        accountantApprovedAt: h.accountantApprovedAt,
        ownerApprovedAt: h.ownerApprovedAt,
      })),
    };
  }

  async approveCashHandoverAccountant(tenantId: string, id: string, userId: string) {
    const row = await this.prisma.manufactureFieldCashHandover.findFirst({
      where: { id, tenantId },
    });
    if (!row) throw new NotFoundException('Handover not found');
    if (row.status !== ManufactureFieldCashHandoverStatus.SUBMITTED) {
      throw new BadRequestException('Handover is not awaiting accounts approval');
    }
    return this.prisma.manufactureFieldCashHandover.update({
      where: { id },
      data: {
        status: ManufactureFieldCashHandoverStatus.ACCOUNTANT_APPROVED,
        accountantApprovedBy: userId,
        accountantApprovedAt: new Date(),
      },
    });
  }

  async approveCashHandoverOwner(tenantId: string, id: string, userId: string) {
    const row = await this.prisma.manufactureFieldCashHandover.findFirst({
      where: { id, tenantId },
    });
    if (!row) throw new NotFoundException('Handover not found');
    if (row.status !== ManufactureFieldCashHandoverStatus.ACCOUNTANT_APPROVED) {
      throw new BadRequestException('Accounts must approve before owner sign-off');
    }
    const updated = await this.prisma.manufactureFieldCashHandover.update({
      where: { id },
      data: {
        status: ManufactureFieldCashHandoverStatus.OWNER_APPROVED,
        ownerApprovedBy: userId,
        ownerApprovedAt: new Date(),
      },
    });
    if (this.treasury) {
      await this.treasury.postFieldCashHandoverDeposit(
        tenantId,
        {
          id: updated.id,
          amountInr: updated.amountInr,
          businessDate: updated.businessDate,
          legalEntityId: updated.legalEntityId,
          employeeId: updated.employeeId,
        },
        userId,
      );
    }
    return updated;
  }

  async listMyBills(tenantId: string, userId: string, opts?: { openOnly?: boolean }) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { tenantId, userId, isActive: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const where: Prisma.ManufactureSupplyBillWhereInput = {
      tenantId,
      OR: [{ fieldEmployeeId: employee.id }, { createdBy: userId, saleChannel: 'FIELD' }],
    };
    if (opts?.openOnly) {
      where.status = {
        in: [ManufactureSupplyBillStatus.OPEN, ManufactureSupplyBillStatus.PARTIALLY_PAID],
      };
      where.balanceDue = { gt: 0 };
    }

    const bills = await this.prisma.manufactureSupplyBill.findMany({
      where,
      include: {
        payments: { orderBy: { paidAt: 'desc' } },
        workSite: { select: { id: true, name: true, code: true } },
      },
      orderBy: { billDate: 'desc' },
      take: 100,
    });

    const partnerIds = [
      ...new Set(bills.map((b) => b.partnerId).filter((id): id is string => Boolean(id))),
    ];
    const partners =
      partnerIds.length > 0
        ? await this.prisma.businessPartner.findMany({
            where: { tenantId, id: { in: partnerIds }, deletedAt: null },
            select: {
              id: true,
              displayName: true,
              mobile: true,
              currentOutstanding: true,
            },
          })
        : [];
    const partnerById = new Map(partners.map((p) => [p.id, p]));

    return {
      bills: bills.map((b) => {
        const partner = b.partnerId ? partnerById.get(b.partnerId) : undefined;
        return {
          id: b.id,
          billNo: b.billNo,
          billDate: b.billDate,
          partnerId: b.partnerId,
          saleChannel: b.saleChannel,
          customerName: b.customerName,
          grandTotal: Number(b.grandTotal),
          balanceDue: Number(b.balanceDue),
          amountPaid: Number(b.amountPaid),
          status: b.status,
          paymentMode: b.paymentMode,
          workSite: b.workSite,
          partner: partner
            ? {
                id: partner.id,
                displayName: partner.displayName,
                mobile: partner.mobile,
                currentOutstanding: Number(partner.currentOutstanding),
              }
            : null,
          payments: b.payments.map((p) => ({
            id: p.id,
            amount: Number(p.amount),
            paymentMode: p.paymentMode,
            status: p.status,
            paidAt: p.paidAt,
          })),
        };
      }),
    };
  }

  async getPartnerCollectContext(tenantId: string, userId: string, partnerId: string) {
    const partner = await this.prisma.businessPartner.findFirst({
      where: { id: partnerId, tenantId, deletedAt: null },
      select: {
        id: true,
        displayName: true,
        mobile: true,
        currentOutstanding: true,
        creditLimit: true,
      },
    });
    if (!partner) throw new NotFoundException('Customer not found');

    const { bills } = await this.listMyBills(tenantId, userId, { openOnly: true });
    const openBills = bills.filter((b) => b.partnerId === partnerId);

    return {
      partner: {
        id: partner.id,
        displayName: partner.displayName,
        mobile: partner.mobile,
        currentOutstanding: Number(partner.currentOutstanding),
        creditLimit: Number(partner.creditLimit),
      },
      openBills,
      openDueTotal: openBills.reduce((s, b) => s + b.balanceDue, 0),
    };
  }

  async adminOverview(tenantId: string) {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const fieldRepWhere = await this.fieldAssignableEmployeeWhere(tenantId);
    const [visitsToday, fieldReps, activeRoutes, handoversOpen, pendingPayments, pendingOwner] =
      await Promise.all([
      this.prisma.manufactureAttendancePunch.count({
        where: { tenantId, punchType: 'VISIT', punchedAt: { gte: today } },
      }),
      this.prisma.manufactureEmployee.count({
        where: fieldRepWhere,
      }),
      this.prisma.manufactureFieldRoute.count({
        where: { tenantId, isActive: true },
      }),
      this.prisma.manufactureFieldCashHandover.count({
        where: {
          tenantId,
          status: { in: ['SUBMITTED', 'ACCOUNTANT_APPROVED'] },
        },
      }),
      this.prisma.manufactureSupplyBillPayment.count({
        where: { tenantId, status: ManufacturePaymentApprovalStatus.PENDING_APPROVAL },
      }),
      this.prisma.manufactureSupplyBillPayment.count({
        where: { tenantId, status: ManufacturePaymentApprovalStatus.PENDING_OWNER },
      }),
    ]);

    const recentVisits = await this.prisma.manufactureAttendancePunch.findMany({
      where: { tenantId, punchType: 'VISIT', punchedAt: { gte: today } },
      include: {
        employee: { select: { fullName: true, employeeCode: true } },
        workSite: { select: { name: true, code: true } },
      },
      orderBy: { punchedAt: 'desc' },
      take: 50,
    });

    return {
      summary: {
        visitsToday,
        activeFieldReps: fieldReps,
        activeRoutes,
        openHandovers: handoversOpen,
        paymentsPendingAccounts: pendingPayments,
        paymentsPendingOwner: pendingOwner,
      },
      recentVisits: recentVisits.map((p) => ({
        id: p.id,
        punchedAt: p.punchedAt,
        employeeName: p.employee?.fullName,
        employeeCode: p.employee?.employeeCode,
        workSiteName: p.workSite?.name,
        workSiteCode: p.workSite?.code,
      })),
    };
  }

  /** Field route / vehicle assign — role, field placement, or linked to a visit shop. */
  private async fieldAssignableEmployeeWhere(
    tenantId: string,
    opts?: { allActive?: boolean },
  ): Promise<Prisma.ManufactureEmployeeWhereInput> {
    if (opts?.allActive) {
      return { tenantId, isActive: true };
    }
    const today = new Date();
    const istDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(today);
    const dayStart = new Date(`${istDate}T00:00:00+05:30`);
    const shopLinks = await this.prisma.manufactureWorkSiteAssignment.findMany({
      where: {
        tenantId,
        OR: [{ toDate: null }, { toDate: { gte: dayStart } }],
      },
      select: { employeeId: true },
      distinct: ['employeeId'],
    });
    const linkedIds = shopLinks.map((l) => l.employeeId);
    return {
      tenantId,
      isActive: true,
      OR: [
        { roleCode: 'MFG_FIELD_REP' },
        { workPlacement: 'FIELD' },
        { isFieldStaff: true },
        { employeeType: 'FIELD_SALES' },
        ...(linkedIds.length ? [{ id: { in: linkedIds } }] : []),
      ],
    };
  }

  async listFieldReps(tenantId: string, opts?: { allActive?: boolean }) {
    const rows = await this.prisma.manufactureEmployee.findMany({
      where: await this.fieldAssignableEmployeeWhere(tenantId, opts),
      select: {
        id: true,
        fullName: true,
        employeeCode: true,
        legalEntityId: true,
        mobile: true,
        roleCode: true,
        fleetVehicleAssignments: {
          where: { OR: [{ activeTo: null }, { activeTo: { gte: new Date() } }] },
          include: { vehicle: { select: { id: true, registrationNo: true, nickname: true } } },
        },
      },
      orderBy: { fullName: 'asc' },
    });
    return {
      reps: rows.map((r) => ({
        id: r.id,
        fullName: r.fullName,
        employeeCode: r.employeeCode,
        legalEntityId: r.legalEntityId,
        mobile: r.mobile,
        roleCode: r.roleCode,
        vehicle: r.fleetVehicleAssignments[0]?.vehicle ?? null,
      })),
    };
  }

  async rejectCashHandover(tenantId: string, id: string, userId: string, reason: string) {
    const row = await this.prisma.manufactureFieldCashHandover.findFirst({
      where: { id, tenantId },
    });
    if (!row) throw new NotFoundException('Handover not found');
    if (row.status === ManufactureFieldCashHandoverStatus.OWNER_APPROVED) {
      throw new BadRequestException('Already completed');
    }
    return this.prisma.manufactureFieldCashHandover.update({
      where: { id },
      data: {
        status: ManufactureFieldCashHandoverStatus.REJECTED,
        rejectedBy: userId,
        rejectedAt: new Date(),
        rejectionReason: reason.trim(),
      },
    });
  }

  async assignVehicle(
    tenantId: string,
    dto: { employeeId: string; vehicleId: string; activeFrom?: string; activeTo?: string },
    userId: string,
  ) {
    const employee = await this.prisma.manufactureEmployee.findFirst({
      where: { id: dto.employeeId, tenantId, isActive: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    const vehicle = await this.prisma.manufactureFleetVehicle.findFirst({
      where: { id: dto.vehicleId, tenantId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    const activeFrom = dto.activeFrom ? new Date(dto.activeFrom) : new Date();
    const activeTo = dto.activeTo ? new Date(dto.activeTo) : null;

    await this.prisma.manufactureFleetVehicleAssignment.updateMany({
      where: {
        tenantId,
        employeeId: dto.employeeId,
        OR: [{ activeTo: null }, { activeTo: { gte: activeFrom } }],
      },
      data: { activeTo: activeFrom },
    });

    const row = await this.prisma.manufactureFleetVehicleAssignment.upsert({
      where: {
        tenantId_employeeId_vehicleId: {
          tenantId,
          employeeId: dto.employeeId,
          vehicleId: dto.vehicleId,
        },
      },
      create: {
        tenantId,
        employeeId: dto.employeeId,
        vehicleId: dto.vehicleId,
        activeFrom,
        activeTo,
        isPrimary: true,
        createdBy: userId,
      },
      update: {
        activeFrom,
        activeTo,
        isPrimary: true,
      },
    });
    return { assignment: row };
  }

  async listPendingOwnerPayments(tenantId: string) {
    const rows = await this.prisma.manufactureSupplyBillPayment.findMany({
      where: {
        tenantId,
        status: ManufacturePaymentApprovalStatus.PENDING_OWNER,
      },
      include: {
        supplyBill: {
          select: {
            billNo: true,
            customerName: true,
            saleChannel: true,
            fieldEmployeeId: true,
          },
        },
      },
      orderBy: { paidAt: 'asc' },
      take: 200,
    });
    return {
      payments: rows.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        paymentMode: p.paymentMode,
        billNo: p.supplyBill.billNo,
        customerName: p.supplyBill.customerName,
        saleChannel: p.supplyBill.saleChannel,
      })),
    };
  }

  async getVanStock(tenantId: string, userId: string) {
    const employee = await this.employeeForUser(tenantId, userId);
    const vanWarehouse = await resolveFieldRepWarehouse(this.prisma, tenantId, employee);
    if (!vanWarehouse) {
      return { warehouse: null, stock: [], inboundTransfers: [], sourceWarehouses: [] };
    }

    const stockRes = await this.warehouse.getWarehouseStock(
      tenantId,
      vanWarehouse.id,
      ManufactureProductKind.FINISHED_GOOD,
    );

    const inbound = await this.prisma.manufactureStockTransfer.findMany({
      where: {
        tenantId,
        toWarehouseId: vanWarehouse.id,
        status: {
          in: [
            ManufactureStockTransferStatus.DISPATCHED,
            ManufactureStockTransferStatus.IN_TRANSIT,
            ManufactureStockTransferStatus.APPROVED,
          ],
        },
      },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { transferDate: 'desc' },
      take: 20,
    });

    const fromIds = [...new Set(inbound.map((t) => t.fromWarehouseId))];
    const fromWh = fromIds.length
      ? await this.prisma.warehouse.findMany({
          where: { id: { in: fromIds } },
          select: { id: true, name: true, code: true },
        })
      : [];
    const fromMap = new Map(fromWh.map((w) => [w.id, w]));

    const sourceWarehouses = await this.prisma.warehouse.findMany({
      where: {
        tenantId,
        deletedAt: null,
        status: EntityStatus.ACTIVE,
        id: { not: vanWarehouse.id },
        ...(employee.legalEntityId
          ? { OR: [{ legalEntityId: employee.legalEntityId }, { branch: { legalEntityId: employee.legalEntityId } }] }
          : {}),
      },
      select: { id: true, name: true, code: true },
      orderBy: { createdAt: 'asc' },
      take: 15,
    });

    return {
      warehouse: { id: vanWarehouse.id, name: vanWarehouse.name, code: vanWarehouse.code },
      stock: stockRes.items ?? [],
      stockSummary: stockRes.summary ?? null,
      inboundTransfers: inbound.map((t) => ({
        id: t.id,
        transferNo: t.transferNo,
        status: t.status,
        transferDate: t.transferDate,
        fromWarehouse: fromMap.get(t.fromWarehouseId) ?? null,
        lineCount: t.lines.length,
        lines: t.lines.map((l) => ({
          tenantProductVariantId: l.tenantProductVariantId,
          quantity: Number(l.quantity),
        })),
      })),
      sourceWarehouses,
    };
  }

  async submitVanLoadRequest(
    tenantId: string,
    userId: string,
    dto: SubmitFieldVanLoadRequestDto,
  ) {
    if (!dto.lines?.length) throw new BadRequestException('Add at least one product line');
    const employee = await this.employeeForUser(tenantId, userId);
    const vanWarehouse = await resolveFieldRepWarehouse(this.prisma, tenantId, employee);
    if (!vanWarehouse) throw new BadRequestException('No van / field warehouse linked — ask HR');

    let fromWarehouseId = dto.fromWarehouseId;
    if (fromWarehouseId) {
      const ok = await this.prisma.warehouse.findFirst({
        where: { id: fromWarehouseId, tenantId, deletedAt: null, status: EntityStatus.ACTIVE },
      });
      if (!ok) throw new NotFoundException('Source warehouse not found');
    } else {
      const source = await this.prisma.warehouse.findFirst({
        where: {
          tenantId,
          deletedAt: null,
          status: EntityStatus.ACTIVE,
          id: { not: vanWarehouse.id },
          ...(employee.legalEntityId
            ? {
                OR: [
                  { legalEntityId: employee.legalEntityId },
                  { branch: { legalEntityId: employee.legalEntityId } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'asc' },
      });
      if (!source) throw new BadRequestException('No company godown found to load from — pick source on web');
      fromWarehouseId = source.id;
    }

    if (fromWarehouseId === vanWarehouse.id) {
      throw new BadRequestException('Source and van warehouse must differ');
    }

    const vehicleAssign = employee.fleetVehicleAssignments[0];
    const today = new Date().toISOString().slice(0, 10);
    const note = [
      dto.notes?.trim(),
      `Van load request — ${employee.fullName} (${employee.employeeCode})`,
    ]
      .filter(Boolean)
      .join(' · ');

    const created = await this.warehouse.createTransfer(
      tenantId,
      {
        fromWarehouseId,
        toWarehouseId: vanWarehouse.id,
        transferDate: today,
        lines: dto.lines.map((l) => ({
          variantId: l.tenantProductVariantId,
          quantity: l.quantity,
        })),
        vehicleNo: vehicleAssign?.vehicle?.registrationNo,
        fleetVehicleId: vehicleAssign?.vehicle?.id,
        notes: note,
      },
      userId,
    );

    const transfer =
      (created as { transfer?: Record<string, unknown> }).transfer ?? (created as Record<string, unknown>);
    return {
      transfer,
      message: 'Load request created (draft). Warehouse will approve & dispatch — then receive here.',
    };
  }

  async receiveVanTransfer(tenantId: string, userId: string, transferId: string) {
    const employee = await this.employeeForUser(tenantId, userId);
    const vanWarehouse = await resolveFieldRepWarehouse(this.prisma, tenantId, employee);
    if (!vanWarehouse) throw new BadRequestException('No field warehouse linked');

    const transfer = await this.prisma.manufactureStockTransfer.findFirst({
      where: { id: transferId, tenantId },
    });
    if (!transfer) throw new NotFoundException('Transfer not found');
    if (transfer.toWarehouseId !== vanWarehouse.id) {
      throw new ForbiddenException('This transfer is not addressed to your van warehouse');
    }

    return this.warehouse.receiveTransfer(tenantId, transferId, userId);
  }

  async assertActiveVisitAtSite(
    tenantId: string,
    employeeId: string,
    workSiteId: string,
  ) {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    const punch = await this.prisma.manufactureAttendancePunch.findFirst({
      where: {
        tenantId,
        employeeId,
        workSiteId,
        punchType: 'VISIT',
        punchedAt: { gte: since },
      },
      orderBy: { punchedAt: 'desc' },
    });
    if (!punch) {
      throw new ForbiddenException(
        'Punch a shop visit (GPS or face) at this location before billing',
      );
    }
  }
}
