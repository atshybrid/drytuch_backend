import { buildFgUnitLabelEscPos, DEFAULT_FG_LABEL_LAYOUT, type FgLabelLayout } from '@gumasta/thermal-print';
import { manufacturingApi } from './api';
import {
  defaultExpiryIso,
  formatLabelDate,
  setFgLabelPrinterUrl,
  setLanPrintBridgeUrl,
} from './fg-label-printer-url';
import { sendEscPosViaLanBridge, shouldUseLanPrintBridge } from './lan-thermal-print';

export type FgLabelPayload = {
  productName: string;
  batchNo: string;
  mrp?: number | null;
  mfgDate?: string | null;
  expiryDate?: string | null;
};

export async function sendFgLabelToPrinter(opts: {
  printerUrl: string;
  bridgeUrl: string;
  payload: FgLabelPayload;
  copies: number;
  test?: boolean;
  layout?: FgLabelLayout;
}): Promise<void> {
  const layout = opts.layout ?? DEFAULT_FG_LABEL_LAYOUT;
  const url = opts.printerUrl.trim();
  if (!url) throw new Error('Enter WiFi printer host, e.g. 192.168.1.50:9100');

  await setFgLabelPrinterUrl(url);

  const mfgIso = opts.payload.mfgDate ?? formatLabelDate(new Date().toISOString());
  const exp =
    opts.payload.expiryDate ??
    formatLabelDate(defaultExpiryIso(new Date().toISOString()) ?? undefined);

  const escposPayload = {
    productName: opts.payload.productName,
    batchNo: opts.payload.batchNo,
    mrp: opts.payload.mrp ?? undefined,
    mfgDate: mfgIso ?? undefined,
    expiryDate: exp ?? undefined,
  };

  const copyN = Math.min(50, Math.max(1, opts.copies));
  const viaBridge = shouldUseLanPrintBridge(url);

  if (viaBridge) {
    const bridge = opts.bridgeUrl.trim();
    if (!bridge) throw new Error('Enter LAN print helper URL (http://192.168.x.x:9277)');
    await setLanPrintBridgeUrl(bridge);
    const data = buildFgUnitLabelEscPos(
      opts.test
        ? {
            productName: escposPayload.productName || 'Test Honey 250g',
            batchNo: escposPayload.batchNo || 'BATCH-TEST',
            mrp: escposPayload.mrp ?? 299,
            mfgDate: escposPayload.mfgDate ?? '01/01/26',
            expiryDate: escposPayload.expiryDate ?? '01/01/28',
          }
        : escposPayload,
      opts.test ? 1 : copyN,
      layout,
    );
    const result = await sendEscPosViaLanBridge(bridge, url, data);
    if (!result.ok) throw new Error(result.error);
    return;
  }

  const body = { printerUrl: url, ...escposPayload, copies: opts.test ? 1 : copyN };
  if (opts.test) await manufacturingApi.testFgLabelPrinter(body);
  else await manufacturingApi.printFgLabelThermal(body);
}

export function productDisplayName(productName: string, variantName?: string | null): string {
  const variant = variantName?.trim();
  return variant ? `${productName} · ${variant}` : productName;
}
