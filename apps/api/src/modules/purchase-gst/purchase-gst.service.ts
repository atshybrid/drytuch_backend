import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GstTaxability,
  PartnerRole,
  PurchaseSource,
  Prisma,
  RegistrationType,
  SupplierType,
} from '@gumasta/database';
import { TenantContext } from '@gumasta/types';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InventoryRepository } from '../inventory/repositories/inventory.repository';
import {
  CreatePurchaseGstInvoiceDto,
  PreviewPurchaseGstDto,
} from './dto/purchase-gst.dto';
import { computePurchaseTax } from './engines/gst-purchase-tax.engine';
import type {
  PurchaseHeaderTaxResult,
  SupplierGstContext,
  TaxRuleSnapshot,
} from './engines/gst-types';
import { stateCodeFromGstin } from '../manufacturing/manufacturing-gst-report.util';
import { ProductGstConfigService } from './product-gst-config.service';

@Injectable()
export class PurchaseGstService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly productGst: ProductGstConfigService,
    private readonly inventory: InventoryRepository,
  ) {}

  async previewPurchase(ctx: TenantContext, dto: PreviewPurchaseGstDto) {
    const tax = await this.buildTaxComputation(ctx, dto);
    return { preview: tax, supplier: tax.supplierSnapshot };
  }

  async createPurchase(ctx: TenantContext, dto: CreatePurchaseGstInvoiceDto, userId?: string) {
    if (!dto.lines?.length) throw new BadRequestException('Add at least one line');

    const tax = await this.buildTaxComputation(ctx, dto);
    const invoiceDate = new Date(dto.invoiceDate);

    let warehouseId = dto.warehouseId;
    let branchId = ctx.branchId;
    if (warehouseId) {
      const wh = await this.inventory.findWarehouse(ctx.tenantId, warehouseId);
      if (!wh) throw new NotFoundException('Warehouse not found');
      branchId = wh.branchId;
    } else {
      const defaultWh = await this.inventory.findDefaultWarehouse(ctx.tenantId);
      if (!defaultWh) throw new BadRequestException('No warehouse configured');
      warehouseId = defaultWh.id;
      branchId = defaultWh.branchId;
    }

    const count = await this.prisma.purchaseInvoice.count({
      where: { tenantId: ctx.tenantId, invoiceDate },
    });
    const purchaseNo = `PI-${dto.invoiceDate.replace(/-/g, '')}-${String(count + 1).padStart(4, '0')}`;
    const calculatedAt = new Date();

    const purchase = await this.prisma.purchaseInvoice.create({
      data: {
        tenantId: ctx.tenantId,
        branchId: branchId ?? undefined,
        warehouseId,
        purchaseNo,
        supplierId: tax.supplierSnapshot.supplierId,
        supplierName: tax.supplierSnapshot.supplierName,
        externalInvoiceNo: dto.invoiceNo?.trim() || null,
        invoiceDate,
        source: dto.source ?? PurchaseSource.MANUAL,
        subtotal: tax.subtotal,
        taxAmount: tax.taxAmount,
        grandTotal: tax.grandTotal,
        placeOfSupply: dto.placeOfSupply?.trim() || tax.placeOfSupplyLabel,
        placeOfSupplyStateCode: dto.placeOfSupplyStateCode?.trim() || tax.placeOfSupplyStateCode,
        isReverseCharge: tax.isReverseCharge,
        supplierTypeSnapshot: tax.supplierSnapshot.supplierType,
        registrationTypeSnapshot: tax.supplierSnapshot.registrationType,
        supplierGstinSnapshot: tax.supplierSnapshot.gstin,
        supplierPanSnapshot: tax.supplierSnapshot.pan,
        supplierStateCodeSnapshot: tax.supplierSnapshot.stateCode,
        returnClassification: tax.returnClassification,
        itcEligible: tax.itcEligible,
        itcIgstAmount: tax.itcIgstAmount,
        itcCgstAmount: tax.itcCgstAmount,
        itcSgstAmount: tax.itcSgstAmount,
        rcmTaxableValue: tax.rcmTaxableValue,
        rcmIgstAmount: tax.rcmIgstAmount,
        rcmCgstAmount: tax.rcmCgstAmount,
        rcmSgstAmount: tax.rcmSgstAmount,
        gstr2bStatus: tax.gstr2bStatus,
        gstr3bTableMapping: tax.gstr3bTableMapping,
        taxRuleId: tax.taxRuleId,
        taxRuleVersion: tax.taxRuleVersion,
        taxCalculatedAt: calculatedAt,
        notes: dto.notes?.trim(),
        createdBy: userId,
        lines: {
          create: dto.lines.map((line, i) => {
            const t = tax.lines[i];
            return {
              tenantProductVariantId: line.tenantProductVariantId ?? null,
              productName: line.productName,
              quantity: line.quantity,
              uom: line.uom,
              rate: line.rate,
              amount: t.taxableValue,
              hsnCode: t.hsnCode,
              gstRatePercent: t.gstRatePercent,
              taxability: t.taxability,
              taxableValue: t.taxableValue,
              igstAmount: t.igstAmount,
              cgstAmount: t.cgstAmount,
              sgstAmount: t.sgstAmount,
              cessAmount: t.cessAmount,
              supplierGstCharged: t.supplierGstCharged,
              rcmApplicable: t.rcmApplicable,
              rcmIgstAmount: t.rcmIgstAmount,
              rcmCgstAmount: t.rcmCgstAmount,
              rcmSgstAmount: t.rcmSgstAmount,
              itcEligible: t.itcEligible,
              returnClassification: t.returnClassification,
              taxRuleId: t.taxRuleId,
              taxRuleVersion: t.taxRuleVersion,
              taxCalculatedAt: calculatedAt,
              sortOrder: i,
            };
          }),
        },
      },
      include: { lines: true },
    });

    for (let i = 0; i < dto.lines.length; i++) {
      const line = dto.lines[i];
      if (!line.tenantProductVariantId) continue;
      await this.inventory.postPurchaseIn({
        tenantId: ctx.tenantId,
        warehouseId: warehouseId!,
        variantId: line.tenantProductVariantId,
        quantityIn: line.quantity,
        entryDate: invoiceDate,
        unitCost: line.rate,
        notes: `Purchase ${purchaseNo}`,
        createdBy: userId,
      });
    }

    return { purchase: this.formatPurchase(purchase) };
  }

  async getPurchase(tenantId: string, id: string) {
    const p = await this.prisma.purchaseInvoice.findFirst({
      where: { id, tenantId },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!p) throw new NotFoundException('Purchase not found');
    return { purchase: this.formatPurchase(p) };
  }

  async listTaxRules(tenantId: string) {
    const rules = await this.prisma.gstTaxRule.findMany({
      where: { OR: [{ tenantId }, { tenantId: null }], isActive: true },
      orderBy: [{ code: 'asc' }, { version: 'desc' }],
    });
    return { rules: rules.map((r) => this.formatTaxRule(r)) };
  }

  private async buildTaxComputation(
    ctx: TenantContext,
    dto: PreviewPurchaseGstDto,
  ): Promise<
    PurchaseHeaderTaxResult & {
      supplierSnapshot: SupplierGstContext;
      placeOfSupplyLabel: string | null;
      placeOfSupplyStateCode: string | null;
    }
  > {
    const invoiceDate = new Date(dto.invoiceDate);
    const supplier = await this.resolveSupplier(ctx.tenantId, dto);
    const company = await this.resolveCompanyGst(ctx.tenantId);

    const productSnapshots = await Promise.all(
      dto.lines.map((l) =>
        this.productGst.resolveProductGst(ctx.tenantId, l.tenantProductVariantId, invoiceDate),
      ),
    );

    const taxRules = await Promise.all(
      productSnapshots.map((p, i) =>
        this.resolveTaxRule(
          ctx.tenantId,
          p,
          supplier,
          dto.lines[i].forceRcm ?? dto.isReverseCharge,
          invoiceDate,
        ),
      ),
    );

    const posCode =
      dto.placeOfSupplyStateCode?.trim() ||
      supplier.stateCode ||
      stateCodeFromGstin(supplier.gstin) ||
      stateCodeFromGstin(company.gstin);

    const tax = computePurchaseTax({
      lines: dto.lines.map((l) => ({
        productName: l.productName,
        quantity: l.quantity,
        rate: l.rate,
        supplierGstCharged: l.supplierGstCharged,
        forceRcm: l.forceRcm ?? dto.isReverseCharge,
      })),
      productClassifications: productSnapshots,
      supplier,
      taxRules,
      companyState: company.state,
      companyGstin: company.gstin,
      placeOfSupplyStateCode: posCode,
      forceRcm: dto.isReverseCharge,
    });

    return {
      ...tax,
      supplierSnapshot: supplier,
      placeOfSupplyLabel: dto.placeOfSupply?.trim() || company.state,
      placeOfSupplyStateCode: posCode,
    };
  }

  private async resolveSupplier(tenantId: string, dto: PreviewPurchaseGstDto): Promise<SupplierGstContext> {
    if (dto.supplierId) {
      const partner = await this.prisma.businessPartner.findFirst({
        where: {
          id: dto.supplierId,
          tenantId,
          deletedAt: null,
          roles: { some: { role: { in: [PartnerRole.VENDOR, PartnerRole.CUSTOMER_VENDOR] } } },
        },
        include: { addresses: { where: { isDefault: true }, take: 1 } },
      });
      if (!partner) throw new NotFoundException('Supplier not found');
      const addr = partner.addresses[0];
      const stateCode =
        partner.stateCode?.trim() ||
        stateCodeFromGstin(partner.gstin) ||
        null;
      return {
        supplierId: partner.id,
        supplierName: partner.displayName,
        supplierType:
          dto.supplierTypeOverride ??
          partner.supplierType ??
          this.inferSupplierType(partner.registrationType, partner.gstin),
        registrationType: dto.registrationTypeOverride ?? partner.registrationType,
        gstin: partner.gstin,
        pan: partner.pan,
        stateCode,
        stateName: addr?.state ?? null,
      };
    }

    return {
      supplierId: null,
      supplierName: dto.supplierName?.trim() || 'Walk-in supplier',
      supplierType: dto.supplierTypeOverride ?? SupplierType.OTHER,
      registrationType: dto.registrationTypeOverride ?? RegistrationType.UNREGISTERED,
      gstin: null,
      pan: null,
      stateCode: dto.placeOfSupplyStateCode?.trim() || null,
      stateName: dto.placeOfSupply?.trim() || null,
    };
  }

  private inferSupplierType(
    registrationType: RegistrationType,
    gstin: string | null,
  ): SupplierType {
    if (registrationType === RegistrationType.COMPOSITION) return SupplierType.COMPOSITION;
    if (registrationType === RegistrationType.REGISTERED && gstin) return SupplierType.REGISTERED;
    if (registrationType === RegistrationType.UNREGISTERED) return SupplierType.UNREGISTERED;
    return SupplierType.OTHER;
  }

  private async resolveCompanyGst(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({
      where: { tenantId },
    });
    return {
      gstin: settings?.gstin ?? null,
      state: settings?.state ?? null,
    };
  }

  private async resolveTaxRule(
    tenantId: string,
    product: { taxability: GstTaxability; defaultRcmApplicable: boolean; taxRuleId?: string | null },
    supplier: SupplierGstContext,
    forceRcm?: boolean,
    transactionDate?: Date,
  ): Promise<TaxRuleSnapshot | null> {
    if (product.taxRuleId) {
      const rule = await this.prisma.gstTaxRule.findFirst({
        where: { id: product.taxRuleId, isActive: true },
      });
      if (rule) return this.formatTaxRule(rule);
    }

    const ruleCode = this.selectRuleCode(product, supplier, forceRcm);
    const rule = await this.prisma.gstTaxRule.findFirst({
      where: {
        code: ruleCode,
        OR: [{ tenantId }, { tenantId: null }],
        isActive: true,
        ...(transactionDate
          ? {
              effectiveFrom: { lte: transactionDate },
              OR: [{ effectiveTo: null }, { effectiveTo: { gte: transactionDate } }],
            }
          : {}),
      },
      orderBy: [{ tenantId: 'desc' }, { version: 'desc' }],
    });
    return rule ? this.formatTaxRule(rule) : null;
  }

  /** Rule code from product taxability + supplier status — never supplier type alone for GST rate. */
  private selectRuleCode(
    product: { taxability: GstTaxability; defaultRcmApplicable: boolean },
    supplier: SupplierGstContext,
    forceRcm?: boolean,
  ): string {
    if (product.taxability === GstTaxability.EXEMPT) return 'EXEMPT_INWARD';
    if (product.taxability === GstTaxability.NIL_RATED) return 'NIL_RATED_INWARD';
    if (product.taxability === GstTaxability.NON_GST) return 'NON_GST_INWARD';

    const unregisteredLike =
      supplier.registrationType === RegistrationType.UNREGISTERED ||
      supplier.supplierType === SupplierType.FARMER_AGRICULTURIST ||
      supplier.supplierType === SupplierType.UNREGISTERED ||
      !supplier.gstin;

    const rcmCandidate =
      (product.defaultRcmApplicable || forceRcm === true) && unregisteredLike;

    if (rcmCandidate) return 'TAXABLE_RCM';
    if (supplier.registrationType === RegistrationType.REGISTERED && supplier.gstin) {
      return 'TAXABLE_REGISTERED';
    }
    return 'TAXABLE_UNREGISTERED';
  }

  private formatTaxRule(rule: {
    id: string;
    code: string;
    version: number;
    rcmApplicable: boolean;
    itcEligible: boolean;
    returnClassification: import('@gumasta/database').GstReturnClassification;
    gstr3bTableMapping: string | null;
  }): TaxRuleSnapshot {
    return {
      id: rule.id,
      code: rule.code,
      version: rule.version,
      rcmApplicable: rule.rcmApplicable,
      itcEligible: rule.itcEligible,
      returnClassification: rule.returnClassification,
      gstr3bTableMapping: rule.gstr3bTableMapping,
    };
  }

  private formatPurchase(p: {
    id: string;
    purchaseNo: string;
    supplierId: string | null;
    supplierName: string | null;
    externalInvoiceNo: string | null;
    invoiceDate: Date;
    subtotal: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    grandTotal: Prisma.Decimal;
    placeOfSupply: string | null;
    isReverseCharge: boolean;
    returnClassification: import('@gumasta/database').GstReturnClassification | null;
    itcEligible: boolean;
    gstr2bStatus: import('@gumasta/database').Gstr2bStatus;
    gstr3bTableMapping: string | null;
    supplierTypeSnapshot: SupplierType | null;
    registrationTypeSnapshot: RegistrationType | null;
    lines: unknown[];
  }) {
    return {
      ...p,
      subtotal: Number(p.subtotal),
      taxAmount: Number(p.taxAmount),
      grandTotal: Number(p.grandTotal),
      lines: (p.lines as Array<Record<string, unknown>>).map((l) => ({
        ...l,
        quantity: Number(l.quantity),
        rate: Number(l.rate),
        amount: Number(l.amount),
        taxableValue: l.taxableValue != null ? Number(l.taxableValue) : Number(l.amount),
        gstRatePercent: l.gstRatePercent != null ? Number(l.gstRatePercent) : null,
        igstAmount: Number(l.igstAmount ?? 0),
        cgstAmount: Number(l.cgstAmount ?? 0),
        sgstAmount: Number(l.sgstAmount ?? 0),
      })),
    };
  }
}
