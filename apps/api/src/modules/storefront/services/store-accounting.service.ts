import { Injectable } from '@nestjs/common';
import { StoreOrderStatus, StorePaymentStatus } from '@gumasta/database';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorefrontTenantService } from './storefront-tenant.service';

function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function normalizeState(s: string | null | undefined) {
  return (s ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function istPeriodRange(from: string, to: string) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(`${to}T23:59:59.999+05:30`);
  return { start, end };
}

function splitInclusiveGst(
  total: number,
  rate: number,
  buyerState: string,
  sellerState: string,
) {
  if (rate <= 0 || total <= 0) {
    return {
      taxableAmount: round2(total),
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      gstPercent: 0,
    };
  }
  const taxableAmount = round2(total / (1 + rate / 100));
  const tax = round2(total - taxableAmount);
  const sameState =
    normalizeState(buyerState) &&
    normalizeState(sellerState) &&
    normalizeState(buyerState) === normalizeState(sellerState);
  if (sameState) {
    const half = round2(tax / 2);
    return {
      taxableAmount,
      cgstAmount: half,
      sgstAmount: round2(tax - half),
      igstAmount: 0,
      gstPercent: rate,
    };
  }
  return {
    taxableAmount,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: tax,
    gstPercent: rate,
  };
}

export function computeOrderGst(params: {
  total: number;
  shippingState: string;
  placeOfSupplyState: string | null;
  defaultGstPercent: number;
}) {
  return splitInclusiveGst(
    params.total,
    params.defaultGstPercent,
    params.shippingState,
    params.placeOfSupplyState ?? '',
  );
}

@Injectable()
export class StoreAccountingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: StorefrontTenantService,
  ) {}

  async gstr1Summary(from?: string, to?: string) {
    const tenantId = await this.tenant.getTenantId();
    const now = new Date();
    const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1)
      .toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const f = from ?? defaultFrom;
    const t =
      to ?? now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const { start, end } = istPeriodRange(f, t);

    const [settings, tenant] = await Promise.all([
      this.prisma.storeSettings.findUnique({ where: { tenantId } }),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { gstin: true, businessName: true },
      }),
    ]);

    const defaultGstPercent = Number(settings?.defaultGstPercent ?? 0);
    const placeOfSupplyState = settings?.placeOfSupplyState ?? null;
    const gstin = settings?.gstin || tenant?.gstin || null;

    const orders = await this.prisma.storeOrder.findMany({
      where: {
        tenantId,
        createdAt: { gte: start, lte: end },
        OR: [
          { paymentStatus: StorePaymentStatus.PAID },
          { status: { in: [StoreOrderStatus.CONFIRMED, StoreOrderStatus.SHIPPED, StoreOrderStatus.DELIVERED] } },
        ],
      },
      include: {
        items: { select: { name: true, quantity: true, price: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const rows = orders.map((o) => {
      const storedTax =
        Number(o.taxableAmount) > 0 ||
        Number(o.cgstAmount) > 0 ||
        Number(o.sgstAmount) > 0 ||
        Number(o.igstAmount) > 0;
      const split = storedTax
        ? {
            taxableAmount: Number(o.taxableAmount),
            cgstAmount: Number(o.cgstAmount),
            sgstAmount: Number(o.sgstAmount),
            igstAmount: Number(o.igstAmount),
            gstPercent: Number(o.gstPercent),
          }
        : computeOrderGst({
            total: Number(o.total),
            shippingState: o.shippingState,
            placeOfSupplyState,
            defaultGstPercent,
          });

      return {
        id: o.id,
        invoiceNo: o.orderNumber,
        date: o.createdAt.toISOString(),
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        placeOfSupply: o.shippingState,
        taxable: split.taxableAmount,
        cgst: split.cgstAmount,
        sgst: split.sgstAmount,
        igst: split.igstAmount,
        gstPercent: split.gstPercent,
        total: Number(o.total),
        paymentStatus: o.paymentStatus,
        status: o.status,
        itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
      };
    });

    const summary = rows.reduce(
      (acc, r) => {
        acc.invoiceCount += 1;
        acc.taxable += r.taxable;
        acc.cgst += r.cgst;
        acc.sgst += r.sgst;
        acc.igst += r.igst;
        acc.total += r.total;
        return acc;
      },
      {
        invoiceCount: 0,
        taxable: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        total: 0,
      },
    );

    return {
      period: { from: f, to: t },
      store: {
        gstin,
        name: settings?.storeName ?? tenant?.businessName ?? 'Store',
        placeOfSupplyState,
        defaultGstPercent,
      },
      summary: {
        ...summary,
        taxable: round2(summary.taxable),
        cgst: round2(summary.cgst),
        sgst: round2(summary.sgst),
        igst: round2(summary.igst),
        total: round2(summary.total),
        outputTax: round2(summary.cgst + summary.sgst + summary.igst),
      },
      invoices: rows,
      note:
        defaultGstPercent <= 0 && rows.every((r) => r.gstPercent <= 0)
          ? 'Set default GST % and place of supply in Settings for tax breakup on new orders.'
          : undefined,
    };
  }

  async gstr1Csv(from?: string, to?: string) {
    const data = await this.gstr1Summary(from, to);
    const header = [
      'Invoice',
      'Date',
      'Customer',
      'Phone',
      'PlaceOfSupply',
      'Taxable',
      'CGST',
      'SGST',
      'IGST',
      'GST%',
      'Total',
      'Payment',
      'Status',
    ];
    const lines = [
      header.join(','),
      ...data.invoices.map((i) =>
        [
          csvEscape(i.invoiceNo),
          i.date.slice(0, 10),
          csvEscape(i.customerName),
          csvEscape(i.customerPhone),
          csvEscape(i.placeOfSupply),
          i.taxable,
          i.cgst,
          i.sgst,
          i.igst,
          i.gstPercent,
          i.total,
          i.paymentStatus,
          i.status,
        ].join(','),
      ),
    ];
    return {
      filename: `gstr1-${data.store.name.replace(/\s+/g, '-').toLowerCase()}-${data.period.from}-${data.period.to}.csv`,
      contentType: 'text/csv; charset=utf-8',
      body: lines.join('\n'),
      meta: {
        period: data.period,
        summary: data.summary,
        gstin: data.store.gstin,
      },
    };
  }
}

function csvEscape(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
