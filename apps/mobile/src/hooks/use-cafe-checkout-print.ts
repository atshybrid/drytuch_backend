import { useCallback } from 'react';
import {
  buildCafeKotPlainText,
  cafeBillFromSettle,
  cafeMetaFromSettings,
  parseCafeKots,
  type CafeCartLine,
} from '../lib/cafe-print';
import { usePrinter } from '../lib/printer-context';

type PrintInput = {
  settings: Record<string, unknown>;
  settleBill: Record<string, unknown>;
  payMethod: string;
  tokenNo?: string | null;
  cart: CafeCartLine[];
  kots: Array<Record<string, unknown>>;
};

type PrintResult =
  | { ok: true }
  | { ok: false; skipped?: true; error?: string };

function printerReady(config: { enabled: boolean; deviceAddress?: string | null }) {
  if (!config.enabled) return { ready: false as const, skipped: true as const };
  if (!config.deviceAddress) {
    return {
      ready: false as const,
      error: 'Printer not set — Account → Printer → select device',
    };
  }
  return { ready: true as const };
}

/** Bill only, then UI prompts for KOT (no auto KOT). */
function kotPrinterReady(config: {
  enabled: boolean;
  deviceAddress?: string | null;
  dualBluetoothPrinters?: boolean;
  kotDeviceAddress?: string | null;
}) {
  if (!config.enabled) return { ready: false as const, skipped: true as const };
  const mac = config.dualBluetoothPrinters ? config.kotDeviceAddress : config.deviceAddress;
  if (!mac) {
    return {
      ready: false as const,
      error: config.dualBluetoothPrinters
        ? 'Kitchen printer not set — More → Printer → KOT printer'
        : 'Printer not set — Account → Printer → select device',
    };
  }
  return { ready: true as const };
}

export function useCafeCheckoutPrint() {
  const { config, printBill, printKitchenPlainText } = usePrinter();

  const printCustomerBill = useCallback(
    async (input: PrintInput): Promise<PrintResult> => {
      const gate = printerReady(config);
      if (!gate.ready) {
        if (gate.skipped) return { ok: false, skipped: true };
        return { ok: false, error: gate.error };
      }

      const meta = cafeMetaFromSettings(input.settings);
      const bill = cafeBillFromSettle(
        input.settleBill,
        input.cart,
        input.payMethod,
        input.tokenNo,
      );

      try {
        await printBill(meta, bill);
        return { ok: true };
      } catch (e) {
        return {
          ok: false,
          error: e instanceof Error ? e.message : 'Bill print failed',
        };
      }
    },
    [config, printBill],
  );

  const printKitchenKots = useCallback(
    async (input: Pick<PrintInput, 'settings' | 'tokenNo' | 'kots'>): Promise<PrintResult> => {
      const gate = kotPrinterReady(config);
      if (!gate.ready) {
        if (gate.skipped) return { ok: false, skipped: true };
        return { ok: false, error: gate.error };
      }

      const cafeName = String(input.settings.cafeName ?? 'Cafe');
      const kotRows = parseCafeKots(input.kots);
      if (!kotRows.length) return { ok: false, error: 'No KOT for this order' };

      try {
        for (const kot of kotRows) {
          const text = buildCafeKotPlainText(
            cafeName,
            kot,
            input.tokenNo,
            null,
            config.paperWidth,
          );
          await printKitchenPlainText(text);
        }
        return { ok: true };
      } catch (e) {
        return {
          ok: false,
          error: e instanceof Error ? e.message : 'KOT print failed',
        };
      }
    },
    [config, printKitchenPlainText],
  );

  return { printCustomerBill, printKitchenKots };
}
