import { Injectable } from '@nestjs/common';
import { GstReturnClassification, Prisma } from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import { csvRow, istDateRange } from '../manufacturing/manufacturing-gst-report.util';
import { gstr3bLabel } from './engines/gst-return-mapping.engine';
import type { PurchaseRegisterQueryDto } from './dto/purchase-gst.dto';

@Injectable()
export class PurchaseGstRegisterService {
  constructor(private readonly prisma: PrismaService) {}

  async purchaseRegister(tenantId: string, query: PurchaseRegisterQueryDto) {
    const { start, end } = istDateRange(query.from, query.to);
    const where: Prisma.PurchaseInvoiceWhereInput = {
      tenantId,
      invoiceDate: { gte: start, lte: end },
    };
    if (query.supplierId) where.supplierId = query.supplierId;
    if (query.supplierGstin) where.supplierGstinSnapshot = { contains: query.supplierGstin, mode: 'insensitive' };
    if (query.supplierType) where.supplierTypeSnapshot = query.supplierType;
    if (query.invoiceNo) {
      where.OR = [
        { purchaseNo: { contains: query.invoiceNo, mode: 'insensitive' } },
        { externalInvoiceNo: { contains: query.invoiceNo, mode: 'insensitive' } },
      ];
    }
    if (query.returnClassification) {
      where.returnClassification = query.returnClassification as GstReturnClassification;
    }
    if (query.rcm === true) where.isReverseCharge = true;
    if (query.rcm === false) where.isReverseCharge = false;
    if (query.itcEligible === true) where.itcEligible = true;
    if (query.itcEligible === false) where.itcEligible = false;
    if (query.gstr2bStatus) {
      where.gstr2bStatus = query.gstr2bStatus as import('@gumasta/database').Gstr2bStatus;
    }

    const purchases = await this.prisma.purchaseInvoice.findMany({
      where,
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ invoiceDate: 'asc' }, { purchaseNo: 'asc' }],
      take: 5000,
    });

    const rows = purchases.flatMap((p) => {
      if (query.hsn) {
        const matched = p.lines.filter((l) => l.hsnCode?.includes(query.hsn!));
        if (!matched.length) return [];
        return matched.map((l) => this.registerRow(p, l));
      }
      return p.lines.map((l) => this.registerRow(p, l));
    });

    const summary = {
      count: purchases.length,
      taxableValue: rows.reduce((s, r) => s + r.taxableValue, 0),
      gstAmount: rows.reduce((s, r) => s + r.gstAmount, 0),
      rcmGst: rows.reduce((s, r) => s + r.rcmGst, 0),
      itcEligibleGst: rows.reduce((s, r) => s + (r.itcEligible ? r.gstAmount + r.rcmGst : 0), 0),
    };

    return { summary, rows };
  }

  async caPurchaseReport(tenantId: string, from?: string, to?: string) {
    const { start, end, from: f, to: t } = istDateRange(from, to);
    const purchases = await this.prisma.purchaseInvoice.findMany({
      where: { tenantId, invoiceDate: { gte: start, lte: end } },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { invoiceDate: 'asc' },
    });

    const normalRegistered = purchases.filter(
      (p) => p.returnClassification === GstReturnClassification.NORMAL_REGISTERED_INWARD,
    );
    const unregistered = purchases.filter(
      (p) =>
        p.returnClassification === GstReturnClassification.NORMAL_UNREGISTERED_INWARD ||
        (!p.supplierGstinSnapshot && !p.isReverseCharge),
    );
    const rcm = purchases.filter((p) => p.returnClassification === GstReturnClassification.RCM_INWARD);
    const exemptNil = purchases.filter((p) => {
      const c = p.returnClassification;
      return (
        c === GstReturnClassification.EXEMPT_INWARD ||
        c === GstReturnClassification.NIL_RATED_INWARD ||
        c === GstReturnClassification.NON_GST_INWARD
      );
    });

    return {
      period: { from: f, to: t },
      sections: {
        normalRegistered: normalRegistered.map((p) => this.sectionA(p)),
        unregistered: unregistered.map((p) => this.sectionB(p)),
        rcm: rcm.map((p) => this.sectionC(p)),
        exemptNilNonGst: exemptNil.map((p) => this.sectionD(p)),
      },
      csv: this.buildCaCsv(purchases),
    };
  }

  private registerRow(
    p: {
      purchaseNo: string;
      externalInvoiceNo: string | null;
      invoiceDate: Date;
      supplierName: string | null;
      supplierGstinSnapshot: string | null;
      supplierTypeSnapshot: import('@gumasta/database').SupplierType | null;
      isReverseCharge: boolean;
      itcEligible: boolean;
      gstr2bStatus: import('@gumasta/database').Gstr2bStatus;
      returnClassification: GstReturnClassification | null;
      gstr3bTableMapping: string | null;
    },
    l: {
      productName: string;
      hsnCode: string | null;
      taxableValue: Prisma.Decimal | null;
      amount: Prisma.Decimal;
      gstRatePercent: Prisma.Decimal | null;
      igstAmount: Prisma.Decimal;
      cgstAmount: Prisma.Decimal;
      sgstAmount: Prisma.Decimal;
      rcmApplicable: boolean;
      rcmIgstAmount: Prisma.Decimal;
      rcmCgstAmount: Prisma.Decimal;
      rcmSgstAmount: Prisma.Decimal;
      itcEligible: boolean;
      returnClassification: GstReturnClassification | null;
      taxability: import('@gumasta/database').GstTaxability | null;
    },
  ) {
    const taxableValue = Number(l.taxableValue ?? l.amount);
    const gstAmount = Number(l.igstAmount) + Number(l.cgstAmount) + Number(l.sgstAmount);
    const rcmGst =
      Number(l.rcmIgstAmount) + Number(l.rcmCgstAmount) + Number(l.rcmSgstAmount);
    return {
      date: p.invoiceDate,
      purchaseNo: p.purchaseNo,
      invoiceNo: p.externalInvoiceNo,
      supplier: p.supplierName,
      supplierGstin: p.supplierGstinSnapshot,
      supplierType: p.supplierTypeSnapshot,
      product: l.productName,
      hsn: l.hsnCode,
      taxability: l.taxability,
      taxableValue,
      gstRate: l.gstRatePercent != null ? Number(l.gstRatePercent) : null,
      gstAmount,
      rcm: l.rcmApplicable,
      rcmGst,
      itcEligible: l.itcEligible,
      gstr2bStatus: p.gstr2bStatus,
      returnClassification: l.returnClassification ?? p.returnClassification,
      gstr3bMapping: p.gstr3bTableMapping ?? gstr3bLabel(l.returnClassification ?? p.returnClassification!),
    };
  }

  private sectionA(p: {
    supplierGstinSnapshot: string | null;
    externalInvoiceNo: string | null;
    invoiceDate: Date;
    subtotal: Prisma.Decimal;
    lines: Array<{ igstAmount: Prisma.Decimal; cgstAmount: Prisma.Decimal; sgstAmount: Prisma.Decimal; itcEligible: boolean }>;
    gstr2bStatus: import('@gumasta/database').Gstr2bStatus;
  }) {
    return {
      supplierGstin: p.supplierGstinSnapshot,
      invoiceNumber: p.externalInvoiceNo,
      invoiceDate: p.invoiceDate,
      taxableValue: Number(p.subtotal),
      igst: p.lines.reduce((s, l) => s + Number(l.igstAmount), 0),
      cgst: p.lines.reduce((s, l) => s + Number(l.cgstAmount), 0),
      sgst: p.lines.reduce((s, l) => s + Number(l.sgstAmount), 0),
      itcEligible: p.lines.some((l) => l.itcEligible),
      gstr2bMatchStatus: p.gstr2bStatus,
    };
  }

  private sectionB(p: {
    supplierName: string | null;
    supplierPanSnapshot: string | null;
    supplierTypeSnapshot: import('@gumasta/database').SupplierType | null;
    externalInvoiceNo: string | null;
    invoiceDate: Date;
    lines: Array<{
      productName: string;
      hsnCode: string | null;
      taxableValue: Prisma.Decimal | null;
      amount: Prisma.Decimal;
      gstRatePercent: Prisma.Decimal | null;
      igstAmount: Prisma.Decimal;
      cgstAmount: Prisma.Decimal;
      sgstAmount: Prisma.Decimal;
      rcmApplicable: boolean;
      rcmIgstAmount: Prisma.Decimal;
      rcmCgstAmount: Prisma.Decimal;
      rcmSgstAmount: Prisma.Decimal;
      itcEligible: boolean;
      returnClassification: GstReturnClassification | null;
    }>;
    gstr3bTableMapping: string | null;
  }) {
    return {
      supplierName: p.supplierName,
      pan: p.supplierPanSnapshot,
      supplierType: p.supplierTypeSnapshot,
      invoiceNo: p.externalInvoiceNo,
      date: p.invoiceDate,
      lines: p.lines.map((l) => ({
        product: l.productName,
        hsn: l.hsnCode,
        value: Number(l.taxableValue ?? l.amount),
        gstRate: l.gstRatePercent != null ? Number(l.gstRatePercent) : 0,
        gstAmount: Number(l.igstAmount) + Number(l.cgstAmount) + Number(l.sgstAmount),
        rcmApplicable: l.rcmApplicable,
        rcmTaxableValue: l.rcmApplicable ? Number(l.taxableValue ?? l.amount) : 0,
        rcmGst:
          Number(l.rcmIgstAmount) + Number(l.rcmCgstAmount) + Number(l.rcmSgstAmount),
        itcEligibility: l.itcEligible,
        gstr3bMapping: p.gstr3bTableMapping,
        returnClassification: l.returnClassification,
      })),
    };
  }

  private sectionC(p: {
    supplierName: string | null;
    externalInvoiceNo: string | null;
    invoiceDate: Date;
    rcmTaxableValue: Prisma.Decimal;
    rcmIgstAmount: Prisma.Decimal;
    rcmCgstAmount: Prisma.Decimal;
    rcmSgstAmount: Prisma.Decimal;
    itcIgstAmount: Prisma.Decimal;
    itcCgstAmount: Prisma.Decimal;
    itcSgstAmount: Prisma.Decimal;
    lines: Array<{ hsnCode: string | null; gstRatePercent: Prisma.Decimal | null; taxableValue: Prisma.Decimal | null; amount: Prisma.Decimal }>;
  }) {
    const rcmGst =
      Number(p.rcmIgstAmount) + Number(p.rcmCgstAmount) + Number(p.rcmSgstAmount);
    const itcGst =
      Number(p.itcIgstAmount) + Number(p.itcCgstAmount) + Number(p.itcSgstAmount);
    return {
      supplier: p.supplierName,
      invoice: p.externalInvoiceNo,
      date: p.invoiceDate,
      hsn: p.lines.map((l) => l.hsnCode).filter(Boolean).join(', '),
      taxableValue: Number(p.rcmTaxableValue),
      gstRate: p.lines[0]?.gstRatePercent != null ? Number(p.lines[0].gstRatePercent) : null,
      igst: Number(p.rcmIgstAmount),
      cgst: Number(p.rcmCgstAmount),
      sgst: Number(p.rcmSgstAmount),
      rcmLiability: rcmGst,
      table31dAmount: rcmGst,
      eligibleItc: itcGst,
      table4a3Amount: itcGst,
    };
  }

  private sectionD(p: {
    supplierName: string | null;
    lines: Array<{
      productName: string;
      hsnCode: string | null;
      taxableValue: Prisma.Decimal | null;
      amount: Prisma.Decimal;
      taxability: import('@gumasta/database').GstTaxability | null;
      returnClassification: GstReturnClassification | null;
      igstAmount: Prisma.Decimal;
      cgstAmount: Prisma.Decimal;
      sgstAmount: Prisma.Decimal;
    }>;
    placeOfSupplyStateCode: string | null;
    gstr3bTableMapping: string | null;
  }) {
    return {
      supplier: p.supplierName,
      lines: p.lines.map((l) => ({
        product: l.productName,
        hsn: l.hsnCode,
        value: Number(l.taxableValue ?? l.amount),
        classification: l.taxability ?? l.returnClassification,
        gstr3bTable5Mapping: p.gstr3bTableMapping ?? 'Table 5',
      })),
      placeOfSupplyStateCode: p.placeOfSupplyStateCode,
    };
  }

  private buildCaCsv(
    purchases: Array<{
      purchaseNo: string;
      invoiceDate: Date;
      supplierName: string | null;
      supplierGstinSnapshot: string | null;
      supplierTypeSnapshot: import('@gumasta/database').SupplierType | null;
      isReverseCharge: boolean;
      itcEligible: boolean;
      gstr2bStatus: import('@gumasta/database').Gstr2bStatus;
      returnClassification: GstReturnClassification | null;
      gstr3bTableMapping: string | null;
      lines: Array<{
        productName: string;
        hsnCode: string | null;
        taxableValue: Prisma.Decimal | null;
        amount: Prisma.Decimal;
        gstRatePercent: Prisma.Decimal | null;
        igstAmount: Prisma.Decimal;
        cgstAmount: Prisma.Decimal;
        sgstAmount: Prisma.Decimal;
        rcmApplicable: boolean;
        rcmIgstAmount: Prisma.Decimal;
        rcmCgstAmount: Prisma.Decimal;
        rcmSgstAmount: Prisma.Decimal;
        itcEligible: boolean;
      }>;
    }>,
  ) {
    const header = csvRow([
      'Date',
      'Purchase No',
      'Supplier',
      'Supplier GSTIN',
      'Supplier Type',
      'Product',
      'HSN',
      'Taxable Value',
      'GST Rate',
      'GST Amount',
      'RCM',
      'RCM GST',
      'ITC Eligible',
      'GSTR-2B Status',
      'Return Mapping',
    ]);
    const body = purchases.flatMap((p) =>
      p.lines.map((l) => {
        const gst =
          Number(l.igstAmount) + Number(l.cgstAmount) + Number(l.sgstAmount);
        const rcmGst =
          Number(l.rcmIgstAmount) + Number(l.rcmCgstAmount) + Number(l.rcmSgstAmount);
        return csvRow([
          p.invoiceDate.toISOString().slice(0, 10),
          p.purchaseNo,
          p.supplierName,
          p.supplierGstinSnapshot,
          p.supplierTypeSnapshot,
          l.productName,
          l.hsnCode,
          Number(l.taxableValue ?? l.amount),
          l.gstRatePercent != null ? Number(l.gstRatePercent) : '',
          gst + rcmGst,
          l.rcmApplicable ? 'Yes' : 'No',
          rcmGst,
          l.itcEligible ? 'Yes' : 'No',
          p.gstr2bStatus,
          p.gstr3bTableMapping ?? gstr3bLabel(p.returnClassification!),
        ]);
      }),
    );
    return [header, ...body].join('\n');
  }
}
