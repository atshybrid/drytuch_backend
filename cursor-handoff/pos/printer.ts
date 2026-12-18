/**
 * printer.ts: real Bluetooth thermal printing.
 *
 * npm i react-native-thermal-receipt-printer-image-qr react-native-view-shot
 * Android needs BLUETOOTH_CONNECT / BLUETOOTH_SCAN permissions at runtime (API 31+).
 *
 * ESC/POS printers have no Telugu font. Render the Telugu line as a small <View>, capture it with
 * react-native-view-shot (result: 'base64') and send it with printImageBase64. The API calls below match
 * that library's README, but confirm them against the version you install.
 */
import { BLEPrinter } from 'react-native-thermal-receipt-printer-image-qr';
import { Bill, Item } from './store';
import { receiptRows, receiptText } from './receipt';

let connected: string | null = null;

export async function listPrinters() {
  await BLEPrinter.init();
  return BLEPrinter.getDeviceList(); // [{ device_name, inner_mac_address }]
}
export async function connect(mac: string) {
  await BLEPrinter.connectPrinter(mac);
  connected = mac;
}
export const isConnected = () => !!connected;

/** Resolves when the bytes are sent. Throws when no printer is connected so the UI can show "Printer not found".
 *  The Telugu thank-you line is skipped in plain text, so it prints as an image after the body when provided. */
export async function printBill(bill: Bill, items: Item[], teImageBase64?: string) {
  if (!connected) throw new Error('PRINTER_OFFLINE');
  const text = receiptText(receiptRows(bill, items));
  BLEPrinter.printText(text + '\n', {});
  if (teImageBase64) BLEPrinter.printImageBase64(teImageBase64, { imageWidth: 384 });
  BLEPrinter.printBill('\n\n\n', { beep: false, cut: true });
}
