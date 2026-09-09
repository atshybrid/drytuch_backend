import { Injectable } from '@nestjs/common';
import { ManufactureSupplyBillStatus, Prisma } from '@gumasta/database';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  addGstTotals,
  csvRow,
  emptyGstTotals,
  finalizeGstTotals,
  istDateRange,
  isInterState,
  placeOfSupplyLabel,
  round2,
  splitTaxAmount,
  stateCodeFromGstin,
  type CsvFile,
} from './manufacturing-gst-report.util';

type PartnerGstInfo = {
  id: string;
  gstin: string | null;
  name: string;
  state: string | null;
  isB2B: boolean;
};

@Injectable()
export class ManufacturingAccountingService {
  constructor(private readonly prisma: PrismaService) {}

  /** Legacy summary — now backed by GSTR-3B style output/input */
  async gstSummary(tenantId: string, from?: string, to?: string) {
    const [gstr1, gstr2, dashboard] = await Promise.all([
      this.gstr1Summary(tenantId, from, to),
      this.gstr2Summary(tenantId, from, to),
      this.gstr3bSummary(tenantId, from, to),
    ]);
    return {
      period: dashboard.period,
      company: dashboard.company,
      output: {
        invoiceCount: gstr1.summary.invoiceCount,
        subtotal: gstr1.summary.taxable,
        taxAmount: gstr1.summary.totalTax,
        grandTotal: gstr1.summary.grandTotal,
        invoices: gstr1.invoices.map((inv) => ({
          id: inv.id,
          docNo: inv.invoiceNo,
          date: inv.invoiceDate,
          party: inv.customerName,
          subtotal: inv.taxable,
          taxAmount: inv.totalTax,
          grandTotal: inv.invoiceValue,
        })),
      },
      input: {
        invoiceCount: gstr2.summary.invoiceCount,
        subtotal: gstr2.summary.taxable,
        taxAmount: gstr2.summary.totalTax,
        grandTotal: gstr2.summary.grandTotal,
        invoices: gstr2.invoices.map((inv) => ({
          id: inv.id,
          docNo: inv.invoiceNo,
          date: inv.invoiceDate,
          party: inv.supplierName,
          subtotal: inv.taxable,
          taxAmount: inv.totalTax,
          grandTotal: inv.invoiceValue,
        })),
      },
      netTaxPayable: dashboard.gstr3b.netTaxPayable.total,
      cgst: dashboard.gstr3b.netTaxPayable.cgst,
      sgst: dashboard.gstr3b.netTaxPayable.sgst,
      igst: dashboard.gstr3b.netTaxPayable.igst,
    };
  }

  async gstr1Summary(tenantId: string, from?: string, to?: string) {
    const { from: fromStr, to: toStr, start, end } = istDateRange(from, to);
    const company = await this.companyProfile(tenantId);
    const bills = await this.outwardGstBills(tenantId, start, end);
    const partnerMap = await this.partnerMap(
      tenantId,
      bills.map((b) => b.partnerId).filter(Boolean) as string[],
    );

    const invoices = bills.map((bill) => this.mapOutwardInvoice(bill, partnerMap, company));
    const summary = this.summarizeInvoices(invoices);
    const b2b = invoices.filter((i) => i.isB2B);
    const b2c = invoices.filter((i) => !i.isB2B);
    const hsnBreakdown = this.hsnFromBills(bills, partnerMap, company);

    return {
      period: { from: fromStr, to: toStr },
      company,
      summary,
      b2bCount: b2b.length,
      b2cCount: b2c.length,
      hsnBreakdown,
      invoices,
      excludedSupplyBills: await this.countPendingGstBills(tenantId, start, end),
      note:
        'GSTR-1 includes GST tax invoices only (supply bills converted to tax invoice). Scheme rewards are not deducted from taxable value. Credit bills appear after payment when GST invoice is issued.',
      filingChecklist: [
        'Verify B2B table — recipient GSTIN & place of supply',
        'Review HSN summary (Table 12)',
        'Export B2B CSV for GST portal offline tool',
        'Reconcile output tax with GSTR-3B Table 3.1',
      ],
    };
  }

  async gstr2Summary(tenantId: string, from?: string, to?: string) {
    const { from: fromStr, to: toStr, start, end } = istDateRange(from, to);
    const company = await this.companyProfile(tenantId);

    const purchases = await this.prisma.purchaseInvoice.findMany({
      where: {
        tenantId,
        invoiceDate: { gte: start, lte: end },
        status: { not: 'CANCELLED' },
      },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ invoiceDate: 'asc' }, { purchaseNo: 'asc' }],
      take: 2000,
    });

    const partnerMap = await this.partnerMap(
      tenantId,
      purchases.map((p) => p.supplierId).filter(Boolean) as string[],
    );

    const invoices = purchases.map((p) => {
      const partner = p.supplierId ? partnerMap.get(p.supplierId) : undefined;
      const taxable = Number(p.subtotal);
      const totalTax = Number(p.taxAmount);
      const interstate = isInterState(
        company.state,
        partner?.state,
        company.gstin,
        partner?.gstin,
      );
      const split = splitTaxAmount(totalTax, interstate);
      const supplierGstin = partner?.gstin ?? null;
      return {
        id: p.id,
        invoiceNo: p.externalInvoiceNo ?? p.purchaseNo,
        internalRef: p.purchaseNo,
        invoiceDate: p.invoiceDate.toISOString().slice(0, 10),
        supplierName: p.supplierName ?? partner?.name ?? 'Supplier',
        supplierGstin,
        placeOfSupply: placeOfSupplyLabel(partner?.state, supplierGstin),
        taxable,
        cgst: split.cgst,
        sgst: split.sgst,
        igst: split.igst,
        totalTax,
        invoiceValue: Number(p.grandTotal),
        itcEligible: Boolean(supplierGstin),
        reverseCharge: 'N',
        lineCount: p.lines.length,
      };
    });

    const summary = this.summarizeInvoices(
      invoices.map((i) => ({
        ...i,
        customerName: i.supplierName,
        isB2B: Boolean(i.supplierGstin),
      })),
    );

    return {
      period: { from: fromStr, to: toStr },
      company,
      summary,
      invoices,
      itcSummary: {
        eligibleTax: round2(invoices.filter((i) => i.itcEligible).reduce((s, i) => s + i.totalTax, 0)),
        ineligibleTax: round2(invoices.filter((i) => !i.itcEligible).reduce((s, i) => s + i.totalTax, 0)),
      },
      note:
        'GSTR-2 / ITC from purchase invoices recorded in the period. Verify supplier GSTIN before claiming ITC in GSTR-3B Table 4.',
      filingChecklist: [
        'Match purchase register with supplier GSTR-1',
        'Reconcile ITC with GSTR-2B (when available)',
        'Flag reverse charge & ineligible ITC with CA',
      ],
    };
  }

  async gstr3bSummary(tenantId: string, from?: string, to?: string) {
    const gstr1 = await this.gstr1Summary(tenantId, from, to);
    const gstr2 = await this.gstr2Summary(tenantId, from, to);

    const out = gstr1.summary;
    const inp = gstr2.summary;

    const netCgst = round2(out.cgst - inp.cgst);
    const netSgst = round2(out.sgst - inp.sgst);
    const netIgst = round2(out.igst - inp.igst);
    const netTotal = round2(netCgst + netSgst + netIgst);

    return {
      period: gstr1.period,
      company: gstr1.company,
      gstr1: { summary: gstr1.summary, b2bCount: gstr1.b2bCount, b2cCount: gstr1.b2cCount },
      gstr2: { summary: gstr2.summary, itcSummary: gstr2.itcSummary },
      gstr3b: {
        table31: {
          label: '3.1 Outward taxable supplies (other than zero rated, nil rated and exempted)',
          taxable: out.taxable,
          integratedTax: out.igst,
          centralTax: out.cgst,
          stateTax: out.sgst,
          cess: out.cess,
        },
        table4: {
          label: '4 ITC Available — import of goods / inward supplies',
          taxable: inp.taxable,
          integratedTax: inp.igst,
          centralTax: inp.cgst,
          stateTax: inp.sgst,
          cess: inp.cess,
          eligibleItc: gstr2.itcSummary.eligibleTax,
        },
        netTaxPayable: {
          igst: netIgst,
          cgst: netCgst,
          sgst: netSgst,
          total: netTotal,
        },
        interestAndLateFee: { igst: 0, cgst: 0, sgst: 0, cess: 0 },
      },
      note:
        'Approximate GSTR-3B summary from your books. Scheme commercial rewards do not reduce output GST. Verify with CA before filing — adjust for advances, reverse charge, and ineligible ITC.',
      filingChecklist: [
        'Table 3.1 — outward supplies vs GSTR-1',
        'Table 4 — ITC vs GSTR-2 / 2B',
        'Pay net liability (cash + ITC offset) on GST portal',
      ],
    };
  }

  async gstr1Csv(tenantId: string, from?: string, to?: string): Promise<CsvFile> {
    const data = await this.gstr1Summary(tenantId, from, to);
    const header = [
      'GSTIN/UIN of Recipient',
      'Receiver Name',
      'Invoice Number',
      'Invoice Date',
      'Invoice Value',
      'Place Of Supply',
      'Reverse Charge',
      'Invoice Type',
      'Rate',
      'Taxable Value',
      'Integrated Tax',
      'Central Tax',
      'State/UT Tax',
      'Cess Amount',
      'Supply Bill No',
    ];
    const lines = data.invoices.map((inv) =>
      csvRow([
        inv.recipientGstin ?? 'URP',
        inv.customerName,
        inv.invoiceNo,
        inv.invoiceDate,
        inv.invoiceValue,
        inv.placeOfSupply,
        'N',
        inv.isB2B ? 'Regular B2B' : 'B2C',
        inv.effectiveRate,
        inv.taxable,
        inv.igst,
        inv.cgst,
        inv.sgst,
        0,
        inv.supplyBillNo,
      ]),
    );
    return this.csvFile(`mfg-gstr1-b2b-${data.period.from}-${data.period.to}.csv`, header, lines);
  }

  async gstr1B2bCsv(tenantId: string, from?: string, to?: string): Promise<CsvFile> {
    const data = await this.gstr1Summary(tenantId, from, to);
    const b2b = data.invoices.filter((i) => i.isB2B);
    const header = [
      'GSTIN of Recipient',
      'Receiver Name',
      'Invoice Number',
      'Invoice Date',
      'Invoice Value',
      'Place Of Supply',
      'Reverse Charge',
      'Taxable Value',
      'IGST',
      'CGST',
      'SGST',
    ];
    const lines = b2b.map((inv) =>
      csvRow([
        inv.recipientGstin,
        inv.customerName,
        inv.invoiceNo,
        inv.invoiceDate,
        inv.invoiceValue,
        inv.placeOfSupply,
        'N',
        inv.taxable,
        inv.igst,
        inv.cgst,
        inv.sgst,
      ]),
    );
    return this.csvFile(`mfg-gstr1-b2b-only-${data.period.from}-${data.period.to}.csv`, header, lines);
  }

  async gstr1HsnCsv(tenantId: string, from?: string, to?: string): Promise<CsvFile> {
    const data = await this.gstr1Summary(tenantId, from, to);
    const header = [
      'HSN',
      'Description',
      'UQC',
      'Total Quantity',
      'Total Value',
      'Taxable Value',
      'Integrated Tax',
      'Central Tax',
      'State/UT Tax',
      'Cess',
      'Rate %',
    ];
    const lines = data.hsnBreakdown.map((h) =>
      csvRow([
        h.hsnCode,
        h.description,
        h.uqc,
        h.quantity,
        h.totalValue,
        h.taxable,
        h.igst,
        h.cgst,
        h.sgst,
        0,
        h.gstPercent,
      ]),
    );
    return this.csvFile(`mfg-gstr1-hsn-${data.period.from}-${data.period.to}.csv`, header, lines);
  }

  async gstr2Csv(tenantId: string, from?: string, to?: string): Promise<CsvFile> {
    const data = await this.gstr2Summary(tenantId, from, to);
    const header = [
      'GSTIN of Supplier',
      'Supplier Name',
      'Invoice Number',
      'Invoice Date',
      'Invoice Value',
      'Place Of Supply',
      'Reverse Charge',
      'ITC Eligible',
      'Taxable Value',
      'IGST',
      'CGST',
      'SGST',
      'Internal Ref',
    ];
    const lines = data.invoices.map((inv) =>
      csvRow([
        inv.supplierGstin ?? '',
        inv.supplierName,
        inv.invoiceNo,
        inv.invoiceDate,
        inv.invoiceValue,
        inv.placeOfSupply,
        inv.reverseCharge,
        inv.itcEligible ? 'Y' : 'N',
        inv.taxable,
        inv.igst,
        inv.cgst,
        inv.sgst,
        inv.internalRef,
      ]),
    );
    return this.csvFile(`mfg-gstr2-${data.period.from}-${data.period.to}.csv`, header, lines);
  }

  async gstr3bCsv(tenantId: string, from?: string, to?: string): Promise<CsvFile> {
    const data = await this.gstr3bSummary(tenantId, from, to);
    const lines = [
      csvRow(['Section', 'Description', 'Taxable', 'IGST', 'CGST', 'SGST', 'Cess']),
      csvRow([
        '3.1',
        data.gstr3b.table31.label,
        data.gstr3b.table31.taxable,
        data.gstr3b.table31.integratedTax,
        data.gstr3b.table31.centralTax,
        data.gstr3b.table31.stateTax,
        data.gstr3b.table31.cess,
      ]),
      csvRow([
        '4',
        data.gstr3b.table4.label,
        data.gstr3b.table4.taxable,
        data.gstr3b.table4.integratedTax,
        data.gstr3b.table4.centralTax,
        data.gstr3b.table4.stateTax,
        data.gstr3b.table4.cess,
      ]),
      csvRow(['', 'Eligible ITC (approx)', '', '', '', '', data.gstr3b.table4.eligibleItc]),
      csvRow([
        'Net payable',
        'Output tax minus ITC',
        '',
        data.gstr3b.netTaxPayable.igst,
        data.gstr3b.netTaxPayable.cgst,
        data.gstr3b.netTaxPayable.sgst,
        '',
      ]),
    ];
    return {
      contentType: 'text/csv; charset=utf-8',
      filename: `mfg-gstr3b-${data.period.from}-${data.period.to}.csv`,
      body: lines.join('\n'),
    };
  }

  private async companyProfile(tenantId: string) {
    const settings = await this.prisma.manufactureSettings.findUnique({ where: { tenantId } });
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { gstin: true, businessName: true },
    });
    return {
      legalName: settings?.legalName ?? settings?.businessName ?? tenant?.businessName ?? 'Company',
      businessName: settings?.businessName ?? tenant?.businessName,
      gstin: settings?.gstin ?? tenant?.gstin ?? null,
      state: settings?.state ?? null,
      stateCode: settings?.stateCode ?? stateCodeFromGstin(settings?.gstin ?? tenant?.gstin),
      pan: settings?.pan ?? null,
      defaultGstPercent: Number(settings?.defaultGstPercent ?? 18),
    };
  }

  private async outwardGstBills(tenantId: string, start: Date, end: Date) {
    return this.prisma.manufactureSupplyBill.findMany({
      where: {
        tenantId,
        gstInvoiceNo: { not: null },
        billDate: { gte: start, lte: end },
        status: { not: ManufactureSupplyBillStatus.CANCELLED },
      },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ billDate: 'asc' }, { gstInvoiceNo: 'asc' }],
      take: 2000,
    });
  }

  private async countPendingGstBills(tenantId: string, start: Date, end: Date) {
    return this.prisma.manufactureSupplyBill.count({
      where: {
        tenantId,
        gstInvoiceNo: null,
        billDate: { gte: start, lte: end },
        status: {
          in: [
            ManufactureSupplyBillStatus.OPEN,
            ManufactureSupplyBillStatus.PARTIALLY_PAID,
            ManufactureSupplyBillStatus.PAID,
          ],
        },
      },
    });
  }

  private async partnerMap(tenantId: string, partnerIds: string[]) {
    const unique = [...new Set(partnerIds)];
    if (!unique.length) return new Map<string, PartnerGstInfo>();

    const partners = await this.prisma.businessPartner.findMany({
      where: { tenantId, id: { in: unique }, deletedAt: null },
      select: {
        id: true,
        gstin: true,
        legalName: true,
        displayName: true,
        registrationType: true,
        addresses: {
          where: { deletedAt: null },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
          take: 1,
          select: { state: true },
        },
      },
    });

    const map = new Map<string, PartnerGstInfo>();
    for (const p of partners) {
      map.set(p.id, {
        id: p.id,
        gstin: p.gstin,
        name: p.displayName || p.legalName,
        state: p.addresses[0]?.state ?? null,
        isB2B: Boolean(p.gstin?.trim()),
      });
    }
    return map;
  }

  private mapOutwardInvoice(
    bill: Prisma.ManufactureSupplyBillGetPayload<{ include: { lines: true } }>,
    partnerMap: Map<string, PartnerGstInfo>,
    company: { state: string | null; gstin: string | null },
  ) {
    const partner = bill.partnerId ? partnerMap.get(bill.partnerId) : undefined;
    const interstate = isInterState(
      company.state,
      partner?.state,
      company.gstin,
      partner?.gstin,
    );

    let taxable = 0;
    let totalTax = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    for (const line of bill.lines) {
      if (line.isFree) continue;
      const lineTaxable = Number(line.taxableAmount);
      const lineTax = Number(line.taxAmount);
      const split = splitTaxAmount(lineTax, interstate);
      taxable += lineTaxable;
      totalTax += lineTax;
      cgst += split.cgst;
      sgst += split.sgst;
      igst += split.igst;
    }

    const invoiceValue = Number(bill.grandTotal);
    const effectiveRate = taxable > 0 ? round2((totalTax / taxable) * 100) : 0;

    return {
      id: bill.id,
      supplyBillNo: bill.billNo,
      invoiceNo: bill.gstInvoiceNo!,
      invoiceDate: bill.billDate.toISOString().slice(0, 10),
      customerName: bill.customerName ?? partner?.name ?? 'Customer',
      recipientGstin: partner?.gstin ?? null,
      placeOfSupply: placeOfSupplyLabel(partner?.state, partner?.gstin),
      isB2B: Boolean(partner?.gstin?.trim()),
      isInterState: interstate,
      taxable: round2(taxable),
      cgst: round2(cgst),
      sgst: round2(sgst),
      igst: round2(igst),
      totalTax: round2(totalTax),
      invoiceValue,
      effectiveRate,
      lineCount: bill.lines.filter((l) => !l.isFree).length,
      paymentMode: bill.paymentMode,
    };
  }

  private summarizeInvoices(
    invoices: Array<{
      taxable: number;
      cgst: number;
      sgst: number;
      igst: number;
      totalTax: number;
      invoiceValue: number;
    }>,
  ) {
    const acc = emptyGstTotals();
    for (const inv of invoices) {
      addGstTotals(acc, {
        taxable: inv.taxable,
        cgst: inv.cgst,
        sgst: inv.sgst,
        igst: inv.igst,
        totalTax: inv.totalTax,
        grandTotal: inv.invoiceValue,
      });
    }
    const finalized = finalizeGstTotals(acc);
    return {
      invoiceCount: invoices.length,
      ...finalized,
      outputTax: finalized.totalTax,
    };
  }

  private hsnFromBills(
    bills: Prisma.ManufactureSupplyBillGetPayload<{ include: { lines: true } }>[],
    partnerMap: Map<string, PartnerGstInfo>,
    company: { state: string | null; gstin: string | null },
  ) {
    type HsnRow = {
      hsnCode: string;
      description: string;
      uqc: string;
      quantity: number;
      totalValue: number;
      taxable: number;
      igst: number;
      cgst: number;
      sgst: number;
      gstPercent: number;
    };

    const map = new Map<string, HsnRow>();

    for (const bill of bills) {
      const partner = bill.partnerId ? partnerMap.get(bill.partnerId) : undefined;
      const interstate = isInterState(
        company.state,
        partner?.state,
        company.gstin,
        partner?.gstin,
      );

      for (const line of bill.lines) {
        if (line.isFree) continue;
        const hsn = (line.hsnCode ?? 'NA').trim() || 'NA';
        const key = `${hsn}:${Number(line.gstPercent)}`;
        const prev = map.get(key) ?? {
          hsnCode: hsn,
          description: line.productName,
          uqc: (line.uom ?? 'PCS').toUpperCase(),
          quantity: 0,
          totalValue: 0,
          taxable: 0,
          igst: 0,
          cgst: 0,
          sgst: 0,
          gstPercent: Number(line.gstPercent),
        };
        const lineTaxable = Number(line.taxableAmount);
        const lineTax = Number(line.taxAmount);
        const split = splitTaxAmount(lineTax, interstate);
        prev.quantity += Number(line.quantity);
        prev.totalValue += Number(line.lineTotal);
        prev.taxable += lineTaxable;
        prev.igst += split.igst;
        prev.cgst += split.cgst;
        prev.sgst += split.sgst;
        map.set(key, prev);
      }
    }

    return [...map.values()]
      .map((r) => ({
        ...r,
        quantity: round2(r.quantity),
        totalValue: round2(r.totalValue),
        taxable: round2(r.taxable),
        igst: round2(r.igst),
        cgst: round2(r.cgst),
        sgst: round2(r.sgst),
      }))
      .sort((a, b) => b.taxable - a.taxable);
  }

  private csvFile(filename: string, header: string[], lines: string[]): CsvFile {
    return {
      contentType: 'text/csv; charset=utf-8',
      filename,
      body: [header.join(','), ...lines].join('\n'),
    };
  }
}
