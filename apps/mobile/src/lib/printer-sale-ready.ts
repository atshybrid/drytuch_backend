import type { PrinterConfig } from '@gumasta/thermal-print';

/** True when a thermal printer is configured and native BT print is available. */
export function isSalePrinterReady(nativeAvailable: boolean, config: PrinterConfig): boolean {
  return Boolean(nativeAvailable && config.enabled && config.deviceAddress);
}
