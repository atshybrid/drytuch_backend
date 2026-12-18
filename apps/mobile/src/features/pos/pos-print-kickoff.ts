import type { PosBridgeValue } from './pos-bridge';

const inFlight = new Set<string>();

/** Fire Bluetooth print once per bill — safe to call from payment + Print screen. */
export function kickoffPosBillPrint(
  bridge: PosBridgeValue,
  billNo: string,
  billPayload: Record<string, unknown> | undefined,
): boolean {
  if (!billNo || !billPayload || !bridge.printerReady) return false;
  if (inFlight.has(billNo)) return false;
  inFlight.add(billNo);
  void bridge.printSavedBill(billPayload).finally(() => {
    inFlight.delete(billNo);
  });
  return true;
}

export function isPosBillPrintInFlight(billNo: string): boolean {
  return inFlight.has(billNo);
}
