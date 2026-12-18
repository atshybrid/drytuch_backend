import { Injectable } from '@nestjs/common';
import { CafePrintStyle, CafeSettings } from '@prisma/client';
import {
  buildEscPosBill,
  buildEscPosBundle,
  buildEscPosCustomerToken,
  buildEscPosKot,
  buildEscPosPaymentSlip,
  buildEscPosTest,
} from './cafe-escpos.util';
import { buildCafeBillPrintHtml } from './cafe-bill-print.util';
import { buildCafeKotPrintHtml } from './cafe-kot-print.util';
import { buildCafeCustomerWaitingTokenHtml } from './cafe-customer-token-print.util';
import { buildCafeTokenSlipHtml } from './cafe-token-slip-print.util';
import { buildCafePrintBundleHtml } from './cafe-print-bundle.util';
import { CafePrinterService, PrintJobResult, PrinterTarget } from './cafe-printer.service';

export interface CafePrintOutcome {
  networkPrinted: boolean;
  printJobs: PrintJobResult[];
  orderPrintHtml?: string | null;
  kotPrintHtmls?: string[];
  billPrintHtml?: string | null;
}

type KotRow = {
  id: string;
  kotNo: string;
  station: string;
  itemsJson: unknown;
  createdAt: Date;
};

type OrderCtx = {
  tokenNo?: string | null;
  customerName?: string | null;
  table?: { tableNo?: string } | null;
  createdAt: Date;
};

@Injectable()
export class CafePrintService {
  constructor(private readonly printer: CafePrinterService) {}

  hasNetworkPrinter(settings: Pick<CafeSettings, 'kotPrinterUrl' | 'billPrinterUrl'>) {
    return !!(settings.kotPrinterUrl?.trim() || settings.billPrinterUrl?.trim());
  }

  resolveTargetUrl(
    settings: Pick<CafeSettings, 'kotPrinterUrl' | 'billPrinterUrl'>,
    target: PrinterTarget,
  ) {
    const kot = settings.kotPrinterUrl?.trim();
    const bill = settings.billPrinterUrl?.trim();
    if (target === 'kot') return kot || bill || null;
    return bill || kot || null;
  }

  async testPrint(
    settings: Pick<CafeSettings, 'cafeName' | 'kotPrinterUrl' | 'billPrinterUrl'>,
    target: PrinterTarget,
    overrideUrl?: string,
  ) {
    const url = overrideUrl?.trim() || this.resolveTargetUrl(settings, target);
    if (!url) {
      return {
        ok: false,
        message: `Enter ${target === 'kot' ? 'kitchen' : 'counter'} printer IP first`,
        printJobs: [] as PrintJobResult[],
      };
    }
    const label = target === 'kot' ? 'Kitchen / KOT printer' : 'Counter / Bill printer';
    const job = await this.printer.trySend(
      url,
      buildEscPosTest(`${settings.cafeName} · ${label}`),
      target,
    );
    return {
      ok: job.ok,
      message: job.ok ? 'Test print sent' : job.error,
      printJobs: [job],
    };
  }

  private kotItems(kot: KotRow) {
    return kot.itemsJson as Array<{ name: string; qty: number; notes?: string }>;
  }

  private timeLabel(d: Date) {
    return d.toISOString().slice(11, 16);
  }

  async printOrder(
    settings: CafeSettings,
    order: OrderCtx,
    kots: KotRow[],
    opts: { autoPrintKot: boolean },
  ): Promise<CafePrintOutcome> {
    const jobs: PrintJobResult[] = [];
    const kotUrl = this.resolveTargetUrl(settings, 'kot');
    const billUrl = this.resolveTargetUrl(settings, 'bill');
    const useNetwork = this.hasNetworkPrinter(settings);
    const cafeName = settings.cafeName;
    const time = this.timeLabel(order.createdAt);

    if (useNetwork) {
      if (settings.printStyle === CafePrintStyle.KOT_AND_BILL && opts.autoPrintKot && kots.length) {
        for (const kot of kots) {
          if (!kotUrl) break;
          jobs.push(
            await this.printer.trySend(
              kotUrl,
              buildEscPosKot({
                cafeName,
                kotNo: kot.kotNo,
                tokenNo: order.tokenNo,
                tableNo: order.table?.tableNo,
                station: kot.station,
                items: this.kotItems(kot),
                time: this.timeLabel(kot.createdAt),
              }),
              'kot',
            ),
          );
        }
      } else if (settings.printStyle === CafePrintStyle.TOKEN_BILL_ONLY && kots.length) {
        const tokenBuf =
          order.tokenNo && billUrl
            ? buildEscPosCustomerToken({
                cafeName,
                tokenNo: order.tokenNo,
                customerName: order.customerName,
                tableNo: order.table?.tableNo,
                time,
              })
            : null;

        const kotBufs = kots.map((kot) =>
          buildEscPosKot({
            cafeName,
            kotNo: kot.kotNo,
            tokenNo: order.tokenNo,
            tableNo: order.table?.tableNo,
            station: kot.station,
            items: this.kotItems(kot),
            time: this.timeLabel(kot.createdAt),
          }),
        );

        if (kotUrl && billUrl && kotUrl !== billUrl) {
          if (tokenBuf) {
            jobs.push(await this.printer.trySend(billUrl, tokenBuf, 'bill'));
          }
          for (const buf of kotBufs) {
            jobs.push(await this.printer.trySend(kotUrl, buf, 'kot'));
          }
        } else {
          const bundleUrl = billUrl || kotUrl!;
          const slips = [tokenBuf, ...kotBufs].filter(Boolean) as Buffer[];
          if (slips.length) {
            jobs.push(await this.printer.trySend(bundleUrl, buildEscPosBundle(slips), 'bill'));
          }
        }
      } else if (settings.printStyle === CafePrintStyle.MANUAL_KOT && order.tokenNo && billUrl) {
        jobs.push(
          await this.printer.trySend(
            billUrl,
            buildEscPosCustomerToken({
              cafeName,
              tokenNo: order.tokenNo,
              customerName: order.customerName,
              tableNo: order.table?.tableNo,
              time,
            }),
            'bill',
          ),
        );
      }

      const allOk = jobs.length > 0 && jobs.every((j) => j.ok);
      const anyOk = jobs.some((j) => j.ok);
      if (allOk) {
        return { networkPrinted: true, printJobs: jobs };
      }
      if (anyOk) {
        return {
          networkPrinted: false,
          printJobs: jobs,
          ...this.orderHtmlFallback(settings, order, kots, opts),
        };
      }
    }

    return {
      networkPrinted: false,
      printJobs: jobs,
      ...this.orderHtmlFallback(settings, order, kots, opts),
    };
  }

  private orderHtmlFallback(
    settings: CafeSettings,
    order: OrderCtx,
    kots: KotRow[],
    opts: { autoPrintKot: boolean },
  ) {
    const cafeName = settings.cafeName;
    const kotPrintHtmls: string[] = [];
    let orderPrintHtml: string | null = null;

    const shouldAutoKot =
      settings.printStyle === CafePrintStyle.KOT_AND_BILL && opts.autoPrintKot;

    if (shouldAutoKot && kots.length) {
      for (const kot of kots) {
        kotPrintHtmls.push(
          buildCafeKotPrintHtml({
            cafeName,
            kotNo: kot.kotNo,
            tokenNo: order.tokenNo,
            tableNo: order.table?.tableNo,
            station: kot.station,
            items: this.kotItems(kot),
            createdAt: kot.createdAt.toISOString(),
          }),
        );
      }
    } else if (settings.printStyle === CafePrintStyle.TOKEN_BILL_ONLY && kots.length) {
      const slips: string[] = [];
      if (order.tokenNo) {
        slips.push(
          buildCafeCustomerWaitingTokenHtml({
            cafeName,
            tokenNo: order.tokenNo,
            customerName: order.customerName,
            tableNo: order.table?.tableNo,
            createdAt: order.createdAt.toISOString(),
          }),
        );
      }
      for (const kot of kots) {
        slips.push(
          buildCafeKotPrintHtml({
            cafeName,
            kotNo: kot.kotNo,
            tokenNo: order.tokenNo,
            tableNo: order.table?.tableNo,
            station: kot.station,
            items: this.kotItems(kot),
            createdAt: kot.createdAt.toISOString(),
          }),
        );
      }
      orderPrintHtml = buildCafePrintBundleHtml(slips);
    } else if (settings.printStyle === CafePrintStyle.MANUAL_KOT && order.tokenNo) {
      orderPrintHtml = buildCafeCustomerWaitingTokenHtml({
        cafeName,
        tokenNo: order.tokenNo,
        customerName: order.customerName,
        tableNo: order.table?.tableNo,
        createdAt: order.createdAt.toISOString(),
      });
    }

    return { kotPrintHtmls, orderPrintHtml };
  }

  async printKotsForOrder(
    settings: CafeSettings,
    order: OrderCtx,
    kots: KotRow[],
  ): Promise<CafePrintOutcome> {
    const jobs: PrintJobResult[] = [];
    const kotUrl = this.resolveTargetUrl(settings, 'kot');

    if (kotUrl && kots.length) {
      for (const kot of kots) {
        jobs.push(
          await this.printer.trySend(
            kotUrl,
            buildEscPosKot({
              cafeName: settings.cafeName,
              kotNo: kot.kotNo,
              tokenNo: order.tokenNo,
              tableNo: order.table?.tableNo,
              station: kot.station,
              items: this.kotItems(kot),
              time: this.timeLabel(kot.createdAt),
            }),
            'kot',
          ),
        );
      }
      if (jobs.every((j) => j.ok)) {
        return { networkPrinted: true, printJobs: jobs };
      }
    }

    const kotPrintHtmls = kots.map((kot) =>
      buildCafeKotPrintHtml({
        cafeName: settings.cafeName,
        kotNo: kot.kotNo,
        tokenNo: order.tokenNo,
        tableNo: order.table?.tableNo,
        station: kot.station,
        items: this.kotItems(kot),
        createdAt: kot.createdAt.toISOString(),
      }),
    );
    return { networkPrinted: false, printJobs: jobs, kotPrintHtmls };
  }

  async printSettle(
    settings: CafeSettings,
    order: OrderCtx & {
      lines: Array<{ itemName: string; quantity: unknown; lineTotal: unknown }>;
      subtotal: unknown;
      taxAmount: unknown;
      total: unknown;
    },
    bill: { billNo: string },
    payMethod: string,
    customerName?: string | null,
  ): Promise<CafePrintOutcome> {
    const jobs: PrintJobResult[] = [];
    const billUrl = this.resolveTargetUrl(settings, 'bill');
    const time = new Date().toISOString().slice(11, 16);
    const printStyle = settings.printStyle;

    if (billUrl) {
      const buf =
        printStyle === CafePrintStyle.TOKEN_BILL_ONLY
          ? buildEscPosPaymentSlip({
              cafeName: settings.cafeName,
              billNo: bill.billNo,
              tokenNo: order.tokenNo,
              customerName,
              tableNo: order.table?.tableNo,
              payMethod,
              lines: order.lines.map((l) => ({
                name: l.itemName,
                qty: Number(l.quantity),
              })),
              total: Number(order.total),
              time,
              compact: true,
            })
          : buildEscPosBill({
              cafeName: settings.cafeName,
              billNo: bill.billNo,
              tokenNo: order.tokenNo,
              tableNo: order.table?.tableNo,
              payMethod,
              lines: order.lines.map((l) => ({
                name: l.itemName,
                qty: Number(l.quantity),
                total: Number(l.lineTotal),
              })),
              subtotal: Number(order.subtotal),
              taxAmount: Number(order.taxAmount),
              total: Number(order.total),
              time,
            });

      jobs.push(await this.printer.trySend(billUrl, buf, 'bill'));
      if (jobs[0]?.ok) {
        return { networkPrinted: true, printJobs: jobs };
      }
    }

    const billPrintHtml =
      printStyle === CafePrintStyle.TOKEN_BILL_ONLY
        ? buildCafeTokenSlipHtml({
            cafeName: settings.cafeName,
            billNo: bill.billNo,
            tokenNo: order.tokenNo,
            customerName,
            tableNo: order.table?.tableNo,
            payMethod,
            lines: order.lines.map((l) => ({
              name: l.itemName,
              qty: Number(l.quantity),
            })),
            total: Number(order.total),
            createdAt: new Date().toISOString(),
            slipLabel: '— PAYMENT RECEIPT — · Thank you!',
          })
        : buildCafeBillPrintHtml({
            cafeName: settings.cafeName,
            billNo: bill.billNo,
            tokenNo: order.tokenNo,
            tableNo: order.table?.tableNo,
            payMethod,
            lines: order.lines.map((l) => ({
              name: l.itemName,
              qty: Number(l.quantity),
              total: Number(l.lineTotal),
            })),
            subtotal: Number(order.subtotal),
            taxAmount: Number(order.taxAmount),
            total: Number(order.total),
            createdAt: new Date().toISOString(),
          });

    return { networkPrinted: false, printJobs: jobs, billPrintHtml };
  }
}
