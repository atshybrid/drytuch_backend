import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AddressType,
  BusinessType,
  ManufactureLedgerEntryType,
  PartnerRole,
  Prisma,
  RegistrationType,
  SupplierType,
} from '@gumasta/database';
import { TenantContext } from '@gumasta/types';
import { PrismaService } from '../../common/prisma/prisma.service';
import { parseLinkedLegalEntityId } from './manufacturing-org-internal-customer.util';
import { allocateUniqueEntityCode } from './mfg-entity-code.util';
import { GstinLookupService } from '../partner/business-partner/gstin-lookup.service';
import {
  CreateMfgPartnerDto,
  MfgPartnerFinanceDto,
  MfgPartnerKind,
  RecordPartnerReceiptDto,
  UpdateMfgPartnerCreditDto,
  UpdateMfgPartnerDto,
} from './dto/manufacturing.dto';
import { parsePartnerFinance } from './manufacturing-finance-config.util';
import { ManufacturingSalesService } from './manufacturing-sales.service';

type PartnerRow = {
  id: string;
  code: string;
  legalName: string;
  displayName: string;
  mobile: string;
  alternateMobile: string | null;
  email: string | null;
  gstin: string | null;
  pan: string | null;
  registrationType: RegistrationType;
  supplierType: SupplierType | null;
  stateCode: string | null;
  businessType: BusinessType;
  creditLimit: Prisma.Decimal;
  currentOutstanding: Prisma.Decimal;
  paymentTermsDays: number;
  customerStatus: string;
  isActive: boolean;
  remarks: string | null;
  customProfile?: Prisma.JsonValue | null;
  roles: { role: PartnerRole }[];
  addresses: Array<{
    addressLine1: string;
    city: string | null;
    district: string | null;
    state: string | null;
    pincode: string | null;
    addressType: string;
  }>;
};

@Injectable()
export class ManufacturingPartnerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gstinLookup: GstinLookupService,
    private readonly sales: ManufacturingSalesService,
  ) {}

  async listPartners(
    tenantId: string,
    opts: {
      kind?: MfgPartnerKind | 'all';
      group?: 'suppliers' | 'customers';
      search?: string;
      overCredit?: boolean;
      activeOnly?: boolean;
      groupInternal?: boolean;
    },
  ) {
    const and: Prisma.BusinessPartnerWhereInput[] = [];

    if (opts.activeOnly !== false) {
      and.push({ isActive: true });
    }

    if (opts.groupInternal) {
      and.push({
        roles: {
          some: { role: { in: [PartnerRole.CUSTOMER, PartnerRole.CUSTOMER_VENDOR] } },
        },
      });
    }

    if (opts.group === 'suppliers') {
      and.push({
        OR: [
          { roles: { some: { role: PartnerRole.VENDOR } } },
          { roles: { some: { role: PartnerRole.CUSTOMER_VENDOR } } },
        ],
      });
    } else if (opts.group === 'customers') {
      and.push({
        OR: [
          { roles: { some: { role: PartnerRole.CUSTOMER } } },
          { roles: { some: { role: PartnerRole.CUSTOMER_VENDOR } } },
        ],
      });
    }

    if (opts.kind && opts.kind !== 'all') {
      and.push(this.kindWhere(opts.kind));
    }

    if (opts.search?.trim()) {
      const q = opts.search.trim();
      and.push({
        OR: [
          { displayName: { contains: q, mode: 'insensitive' } },
          { legalName: { contains: q, mode: 'insensitive' } },
          { mobile: { contains: q } },
          { gstin: { contains: q, mode: 'insensitive' } },
          { pan: { contains: q, mode: 'insensitive' } },
          { code: { contains: q, mode: 'insensitive' } },
        ],
      });
    }

    const where: Prisma.BusinessPartnerWhereInput = {
      tenantId,
      deletedAt: null,
      ...(and.length ? { AND: and } : {}),
    };

    const partners = await this.prisma.businessPartner.findMany({
      where,
      include: {
        roles: true,
        addresses: { where: { isDefault: true }, take: 1 },
      },
      orderBy: { displayName: 'asc' },
      take: 300,
    });

    let rows = partners.map((p) => this.formatPartner(p as PartnerRow));

    if (opts.groupInternal) {
      rows = rows.filter((p) => p.linkedLegalEntityId);
    }

    const customerIds = rows
      .filter((p) => p.isCustomer)
      .map((p) => p.id);
    const receiptStats = await this.receiptStatsByPartner(tenantId, customerIds);
    rows = rows.map((p) => {
      if (!p.isCustomer) return p;
      const stats = receiptStats.get(p.id) ?? { count: 0, total: 0 };
      const trust = this.computeCustomerTrust({
        creditLimit: p.creditLimit,
        currentOutstanding: p.currentOutstanding,
        isOverCreditLimit: p.isOverCreditLimit,
        paymentTermsDays: p.paymentTermsDays,
        receiptCount: stats.count,
        totalReceiptAmount: stats.total,
        mfgFinance: p.mfgFinance,
      });
      return { ...p, ...trust };
    });

    if (opts.overCredit) {
      rows = rows.filter((p) => p.isOverCreditLimit);
    }

    if (opts.kind === 'b2b_customer' || opts.kind === 'b2c_customer') {
      rows = rows.filter((p) => p.partnerKind === opts.kind);
    }

    const summary = {
      total: rows.length,
      suppliers: rows.filter((p) => p.partnerKind === 'supplier' || p.partnerKind === 'both').length,
      b2bCustomers: rows.filter((p) => p.partnerKind === 'b2b_customer').length,
      b2cCustomers: rows.filter((p) => p.partnerKind === 'b2c_customer').length,
      overCredit: rows.filter((p) => p.isOverCreditLimit).length,
    };

    return { partners: rows, summary };
  }

  async getPartner(tenantId: string, id: string) {
    const partner = await this.prisma.businessPartner.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        roles: true,
        addresses: { orderBy: { isDefault: 'desc' } },
        contacts: { orderBy: { isPrimary: 'desc' } },
      },
    });
    if (!partner) throw new NotFoundException('Partner not found');

    const ledgerBalance = await this.ledgerBalance(tenantId, id);
    return {
      partner: {
        ...this.formatPartner(partner as PartnerRow),
        addresses: partner.addresses,
        contacts: partner.contacts,
      },
      ledgerBalance,
    };
  }

  async quickCreateCustomer(
    ctx: TenantContext,
    dto: { displayName: string; mobile: string; gstin?: string },
    userId?: string,
  ) {
    const mobile = dto.mobile.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      throw new BadRequestException('Enter a valid 10-digit Indian mobile number');
    }
    const name = dto.displayName.trim();
    if (!name) throw new BadRequestException('Customer name is required');

    const existing = await this.prisma.businessPartner.findFirst({
      where: { tenantId: ctx.tenantId, mobile, deletedAt: null },
      include: { roles: true, addresses: true },
    });
    if (existing) {
      const isCustomer = existing.roles.some(
        (r) => r.role === PartnerRole.CUSTOMER || r.role === PartnerRole.CUSTOMER_VENDOR,
      );
      if (!isCustomer) {
        throw new ConflictException('This mobile belongs to a supplier — use a different number');
      }
      return {
        partner: this.formatPartner(existing as unknown as PartnerRow),
        ledgerBalance: await this.ledgerBalance(ctx.tenantId, existing.id),
        existing: true,
      };
    }

    return this.createPartner(
      ctx,
      {
        partnerKind: 'b2c_customer',
        legalName: name,
        displayName: name,
        mobile,
        gstin: dto.gstin?.trim(),
      },
      userId,
    );
  }

  async createPartner(ctx: TenantContext, dto: CreateMfgPartnerDto, userId?: string) {
    const mobile = this.normalizePartnerMobile(dto.mobile);
    const gstin = dto.gstin?.trim().toUpperCase() || undefined;

    const duplicate = await this.findDuplicate(ctx.tenantId, { mobile, gstin });
    if (duplicate) {
      const msg =
        gstin && duplicate.gstin === gstin
          ? 'A partner with this GSTIN already exists'
          : 'A partner with this mobile number already exists';
      throw new ConflictException(msg);
    }

    const roles = this.rolesForKind(dto.partnerKind);
    const isSupplier =
      roles.includes(PartnerRole.VENDOR) || roles.includes(PartnerRole.CUSTOMER_VENDOR);
    if ((dto.advanceAmount ?? 0) > 0 && !isSupplier) {
      throw new BadRequestException('Advance amount applies to suppliers and farmers only');
    }

    const code =
      dto.code?.trim().toUpperCase() ??
      (await this.generateCode(ctx.tenantId, dto.partnerKind, dto.displayName || dto.legalName));
    const businessType = this.businessTypeForKind(dto.partnerKind, dto.businessType);
    const registrationType =
      dto.registrationType ??
      (dto.gstin ? RegistrationType.REGISTERED : businessType === BusinessType.B2C
        ? RegistrationType.UNREGISTERED
        : RegistrationType.REGISTERED);

    const partner = await this.prisma.businessPartner.create({
      data: {
        tenantId: ctx.tenantId,
        businessUnitId: ctx.businessUnitId,
        branchId: ctx.branchId,
        code,
        legalName: dto.legalName.trim(),
        displayName: dto.displayName.trim(),
        mobile,
        alternateMobile: dto.alternateMobile?.trim(),
        email: dto.email?.trim(),
        gstin,
        pan: dto.pan?.trim().toUpperCase(),
        registrationType,
        supplierType: dto.supplierType,
        stateCode: dto.stateCode?.trim() || this.stateCodeFromGstin(gstin),
        businessType,
        creditLimit: dto.creditLimit ?? 0,
        paymentTermsDays: dto.paymentTermsDays ?? 0,
        remarks: dto.remarks?.trim(),
        customProfile: dto.mfgFinance
          ? this.mergeCustomProfileMfgFinance(null, dto.mfgFinance)
          : undefined,
        createdBy: userId,
        roles: { create: roles.map((role) => ({ role })) },
        addresses: dto.billingAddress
          ? {
              create: {
                addressType: AddressType.BILLING,
                addressLine1: dto.billingAddress.addressLine1,
                city: dto.billingAddress.city,
                district: dto.billingAddress.district,
                state: dto.billingAddress.state,
                pincode: dto.billingAddress.pincode,
                country: dto.billingAddress.country ?? 'India',
                isDefault: true,
              },
            }
          : undefined,
      },
      include: { roles: true, addresses: true },
    });

    let ledgerBalance = 0;
    if (isSupplier && (dto.advanceAmount ?? 0) > 0) {
      await this.postLedgerEntry(ctx.tenantId, partner.id, {
        entryType: ManufactureLedgerEntryType.ADVANCE_PAID,
        refType: 'OPENING_ADVANCE',
        refNo: code,
        debit: 0,
        credit: dto.advanceAmount!,
        notes: 'Opening advance on partner creation',
        createdBy: userId,
      });
      ledgerBalance = await this.ledgerBalance(ctx.tenantId, partner.id);
    }

    return {
      partner: this.formatPartner(partner as PartnerRow),
      ledgerBalance,
    };
  }

  async previewPartnerCode(tenantId: string, kind: MfgPartnerKind, nameHint?: string) {
    const code = await this.generateCode(tenantId, kind, nameHint || kind);
    return { code };
  }

  async listDistrictsByState(stateName: string) {
    if (!stateName?.trim()) {
      return { districts: [] as Array<{ id: string; name: string; code: string }> };
    }
    const state = await this.prisma.state.findFirst({
      where: { name: { equals: stateName.trim(), mode: 'insensitive' }, isActive: true },
    });
    if (!state) {
      return { districts: [] as Array<{ id: string; name: string; code: string }> };
    }
    const districts = await this.prisma.district.findMany({
      where: { stateId: state.id, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true },
    });
    return { districts };
  }

  async updatePartner(ctx: TenantContext, id: string, dto: UpdateMfgPartnerDto, userId?: string) {
    const existing = await this.prisma.businessPartner.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      include: { roles: true },
    });
    if (!existing) throw new NotFoundException('Partner not found');

    const mobile =
      dto.mobile !== undefined ? this.normalizePartnerMobile(dto.mobile) : undefined;
    const gstin =
      dto.gstin !== undefined ? dto.gstin?.trim().toUpperCase() || undefined : undefined;

    if (mobile !== undefined || gstin !== undefined) {
      const duplicate = await this.findDuplicate(
        ctx.tenantId,
        {
          mobile: mobile ?? existing.mobile,
          gstin: gstin ?? existing.gstin ?? undefined,
        },
        id,
      );
      if (duplicate) {
        throw new ConflictException(
          gstin && duplicate.gstin === gstin
            ? 'A partner with this GSTIN already exists'
            : 'A partner with this mobile number already exists',
        );
      }
    }

    await this.prisma.businessPartner.update({
      where: { id },
      data: {
        legalName: dto.legalName?.trim(),
        displayName: dto.displayName?.trim(),
        mobile,
        alternateMobile: dto.alternateMobile?.trim(),
        email: dto.email?.trim(),
        gstin: dto.gstin?.trim().toUpperCase(),
        pan: dto.pan?.trim().toUpperCase(),
        registrationType: dto.registrationType,
        supplierType: dto.supplierType,
        stateCode:
          dto.stateCode?.trim() ||
          this.stateCodeFromGstin(dto.gstin ?? existing.gstin),
        businessType: dto.businessType,
        creditLimit: dto.creditLimit,
        paymentTermsDays: dto.paymentTermsDays,
        remarks: dto.remarks?.trim(),
        isActive: dto.isActive,
        customerStatus: dto.customerStatus,
        customProfile: dto.mfgFinance
          ? this.mergeCustomProfileMfgFinance(existing.customProfile, dto.mfgFinance)
          : undefined,
        updatedBy: userId,
      },
      include: { roles: true, addresses: true },
    });

    if (dto.billingAddress?.addressLine1?.trim()) {
      const existingAddr = await this.prisma.businessPartnerAddress.findFirst({
        where: { businessPartnerId: id, addressType: AddressType.BILLING, deletedAt: null },
        orderBy: { isDefault: 'desc' },
      });
      if (existingAddr) {
        await this.prisma.businessPartnerAddress.update({
          where: { id: existingAddr.id },
          data: {
            addressLine1: dto.billingAddress.addressLine1.trim(),
            city: dto.billingAddress.city,
            district: dto.billingAddress.district,
            state: dto.billingAddress.state,
            pincode: dto.billingAddress.pincode,
            country: dto.billingAddress.country ?? 'India',
          },
        });
      } else {
        await this.prisma.businessPartnerAddress.create({
          data: {
            businessPartnerId: id,
            addressType: AddressType.BILLING,
            addressLine1: dto.billingAddress.addressLine1.trim(),
            city: dto.billingAddress.city,
            district: dto.billingAddress.district,
            state: dto.billingAddress.state,
            pincode: dto.billingAddress.pincode,
            country: dto.billingAddress.country ?? 'India',
            isDefault: true,
          },
        });
      }
    }

    if (dto.partnerKind) {
      const roles = this.rolesForKind(dto.partnerKind);
      await this.prisma.businessPartnerRole.deleteMany({ where: { businessPartnerId: id } });
      await this.prisma.businessPartnerRole.createMany({
        data: roles.map((role) => ({ businessPartnerId: id, role })),
      });
    }

    const refreshed = await this.prisma.businessPartner.findFirst({
      where: { id },
      include: { roles: true, addresses: true },
    });

    return { partner: this.formatPartner(refreshed! as PartnerRow) };
  }

  async updateCredit(
    ctx: TenantContext,
    id: string,
    dto: UpdateMfgPartnerCreditDto,
    userId?: string,
  ) {
    const existing = await this.prisma.businessPartner.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Partner not found');

    const partner = await this.prisma.businessPartner.update({
      where: { id },
      data: {
        creditLimit: dto.creditLimit,
        paymentTermsDays: dto.paymentTermsDays ?? existing.paymentTermsDays,
        updatedBy: userId,
      },
      include: { roles: true, addresses: true },
    });

    return { partner: this.formatPartner(partner as PartnerRow) };
  }

  async lookupGstin(gstin: string) {
    return this.gstinLookup.lookup(gstin);
  }

  async recordReceipt(ctx: TenantContext, dto: RecordPartnerReceiptDto, userId?: string) {
    return this.sales.allocatePartnerReceipt(ctx, dto, userId);
  }

  private async postLedgerEntry(
    tenantId: string,
    partnerId: string,
    data: {
      entryType: ManufactureLedgerEntryType;
      refType?: string;
      refId?: string | null;
      refNo?: string | null;
      debit: number;
      credit: number;
      notes?: string;
      entryDate?: Date;
      createdBy?: string;
    },
  ) {
    const last = await this.prisma.manufacturePartnerLedgerEntry.findFirst({
      where: { tenantId, partnerId },
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
    });
    const prev = last ? Number(last.balanceAfter) : 0;
    const balanceAfter = prev + data.debit - data.credit;

    return this.prisma.manufacturePartnerLedgerEntry.create({
      data: {
        tenantId,
        partnerId,
        entryType: data.entryType,
        refType: data.refType,
        refId: data.refId,
        refNo: data.refNo,
        debit: data.debit,
        credit: data.credit,
        balanceAfter,
        notes: data.notes,
        entryDate: data.entryDate ?? new Date(),
        createdBy: data.createdBy,
      },
    });
  }

  private async ledgerBalance(tenantId: string, partnerId: string) {
    const last = await this.prisma.manufacturePartnerLedgerEntry.findFirst({
      where: { tenantId, partnerId },
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
    });
    return last ? Number(last.balanceAfter) : 0;
  }

  private stateCodeFromGstin(gstin?: string | null) {
    const g = (gstin ?? '').trim();
    return g.length >= 2 ? g.slice(0, 2) : null;
  }

  private formatPartner(partner: PartnerRow) {
    const creditLimit = Number(partner.creditLimit);
    const currentOutstanding = Number(partner.currentOutstanding);
    const roles = partner.roles.map((r) => r.role);
    const partnerKind = this.inferKind(roles, partner.businessType);
    const isCustomer =
      roles.includes(PartnerRole.CUSTOMER) || roles.includes(PartnerRole.CUSTOMER_VENDOR);
    const isSupplier =
      roles.includes(PartnerRole.VENDOR) || roles.includes(PartnerRole.CUSTOMER_VENDOR);

    return {
      id: partner.id,
      code: partner.code,
      legalName: partner.legalName,
      displayName: partner.displayName,
      mobile: partner.mobile,
      alternateMobile: partner.alternateMobile,
      email: partner.email,
      gstin: partner.gstin,
      pan: partner.pan,
      registrationType: partner.registrationType,
      supplierType: partner.supplierType,
      stateCode: partner.stateCode,
      businessType: partner.businessType,
      partnerKind,
      isCustomer,
      isSupplier,
      ledgerSide: isCustomer && !isSupplier ? 'receivable' : isSupplier ? 'payable' : 'neutral',
      creditLimit,
      currentOutstanding,
      availableCredit: Math.max(0, creditLimit - currentOutstanding),
      isOverCreditLimit: creditLimit > 0 && currentOutstanding > creditLimit,
      paymentTermsDays: partner.paymentTermsDays,
      customerStatus: partner.customerStatus,
      isActive: partner.isActive,
      remarks: partner.remarks,
      roles,
      billingAddress: partner.addresses?.[0] ?? null,
      mfgFinance: parsePartnerFinance(partner.customProfile),
      linkedLegalEntityId: parseLinkedLegalEntityId(partner.customProfile),
      isGroupInternalCustomer: Boolean(parseLinkedLegalEntityId(partner.customProfile)),
    };
  }

  private mergeCustomProfileMfgFinance(
    existing: unknown,
    finance: MfgPartnerFinanceDto,
  ): Prisma.InputJsonValue {
    const root =
      existing && typeof existing === 'object'
        ? { ...(existing as Record<string, unknown>) }
        : {};
    const prev = parsePartnerFinance(existing);
    root.mfgFinance = {
      interestSlabId:
        finance.interestSlabId !== undefined ? finance.interestSlabId : prev.interestSlabId,
      interestEnabled:
        finance.interestEnabled !== undefined ? finance.interestEnabled : prev.interestEnabled,
      dealerKind: finance.dealerKind !== undefined ? finance.dealerKind : prev.dealerKind,
    };
    return root as Prisma.InputJsonValue;
  }

  private inferKind(roles: PartnerRole[], businessType: BusinessType): MfgPartnerKind {
    const hasVendor = roles.includes(PartnerRole.VENDOR);
    const hasCustomer = roles.includes(PartnerRole.CUSTOMER);
    if (roles.includes(PartnerRole.CUSTOMER_VENDOR) || (hasVendor && hasCustomer)) return 'both';
    if (hasVendor) return 'supplier';
    if (businessType === BusinessType.B2C) return 'b2c_customer';
    return 'b2b_customer';
  }

  private kindWhere(kind: MfgPartnerKind): Prisma.BusinessPartnerWhereInput {
    switch (kind) {
      case 'supplier':
        return { roles: { some: { role: PartnerRole.VENDOR } } };
      case 'b2b_customer':
        return {
          roles: { some: { role: PartnerRole.CUSTOMER } },
          businessType: { not: BusinessType.B2C },
        };
      case 'b2c_customer':
        return {
          roles: { some: { role: PartnerRole.CUSTOMER } },
          businessType: BusinessType.B2C,
        };
      case 'both':
        return { roles: { some: { role: PartnerRole.CUSTOMER_VENDOR } } };
      default:
        return {};
    }
  }

  private rolesForKind(kind: MfgPartnerKind): PartnerRole[] {
    switch (kind) {
      case 'supplier':
        return [PartnerRole.VENDOR];
      case 'b2b_customer':
      case 'b2c_customer':
        return [PartnerRole.CUSTOMER];
      case 'both':
        return [PartnerRole.CUSTOMER_VENDOR];
      default:
        return [PartnerRole.CUSTOMER];
    }
  }

  private businessTypeForKind(kind: MfgPartnerKind, override?: BusinessType) {
    if (override) return override;
    return kind === 'b2c_customer' ? BusinessType.B2C : BusinessType.B2B;
  }

  private codePrefixForKind(kind: MfgPartnerKind): string {
    switch (kind) {
      case 'supplier':
        return 'VND';
      case 'b2b_customer':
        return 'B2B';
      case 'b2c_customer':
        return 'B2C';
      case 'both':
        return 'PTR';
      default:
        return 'BP';
    }
  }

  private async generateCode(tenantId: string, kind: MfgPartnerKind, nameToken: string) {
    const prefix = this.codePrefixForKind(kind);
    return allocateUniqueEntityCode(
      async (code) => {
        const row = await this.prisma.businessPartner.findFirst({
          where: { tenantId, code, deletedAt: null },
          select: { id: true },
        });
        return Boolean(row);
      },
      prefix,
      nameToken,
    );
  }

  private async receiptStatsByPartner(tenantId: string, partnerIds: string[]) {
    const map = new Map<string, { count: number; total: number }>();
    if (!partnerIds.length) return map;

    const rows = await this.prisma.manufacturePartnerLedgerEntry.groupBy({
      by: ['partnerId'],
      where: {
        tenantId,
        partnerId: { in: partnerIds },
        entryType: ManufactureLedgerEntryType.RECEIPT,
      },
      _count: { id: true },
      _sum: { credit: true },
    });

    for (const row of rows) {
      map.set(row.partnerId, {
        count: row._count.id,
        total: Number(row._sum.credit ?? 0),
      });
    }
    return map;
  }

  private computeCustomerTrust(p: {
    creditLimit: number;
    currentOutstanding: number;
    isOverCreditLimit: boolean;
    paymentTermsDays: number;
    receiptCount: number;
    totalReceiptAmount: number;
    mfgFinance?: { trustBonusPoints?: number };
  }) {
    const trustBonus = p.mfgFinance?.trustBonusPoints ?? 0;

    let points = 45 + trustBonus;
    points += Math.min(20, p.receiptCount * 4);
    if (p.totalReceiptAmount >= 50_000) points += 5;
    if (p.totalReceiptAmount >= 200_000) points += 5;
    if (p.currentOutstanding <= 0) points += 18;
    else if (p.creditLimit > 0) {
      const util = p.currentOutstanding / p.creditLimit;
      if (util <= 0.3) points += 8;
      else if (util >= 0.85) points -= 12;
    }
    if (p.isOverCreditLimit) points -= 22;
    if (p.paymentTermsDays > 0 && p.receiptCount >= 3) points += 5;
    points = Math.max(5, Math.min(100, Math.round(points)));

    const trustLevel =
      points >= 85 ? 'Platinum' :
      points >= 70 ? 'Gold' :
      points >= 55 ? 'Silver' :
      points >= 40 ? 'Bronze' : 'Risk';

    return { trustPoints: points, trustLevel };
  }

  /** Ten-digit mobile for partner identity; display names may repeat across customers. */
  private normalizePartnerMobile(raw: string): string {
    const mobile = raw.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      throw new BadRequestException('Enter a valid 10-digit Indian mobile number');
    }
    return mobile;
  }

  private async findDuplicate(
    tenantId: string,
    fields: { mobile?: string; gstin?: string },
    excludeId?: string,
  ) {
    const or: Prisma.BusinessPartnerWhereInput[] = [];
    if (fields.mobile) or.push({ mobile: fields.mobile });
    const gst = fields.gstin?.trim().toUpperCase();
    if (gst) or.push({ gstin: gst });
    if (!or.length) return null;

    return this.prisma.businessPartner.findFirst({
      where: {
        tenantId,
        deletedAt: null,
        OR: or,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
  }
}
