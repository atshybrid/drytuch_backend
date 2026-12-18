import { Linking, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import {
  buildFgLabelBarcode,
  buildFgUnitLabelPlainText,
  buildThermalReceiptEscPosBase64,
  buildThermalReceiptPlainText,
  DEFAULT_FG_LABEL_LAYOUT,
  estimateFgLabelContentDots,
  fgLabelAdvanceDotsAfterPrint,
  normalizeFgLabelLayout,
  thermalReceiptFooter,
  type FgLabelLayout,
  type FgUnitLabelData,
  type PaperWidth,
  type ThermalBillReceipt,
  type ThermalPrintMeta,
} from '@gumasta/thermal-print';

export type BtDevice = { name: string; address: string };

type AndroidPerm = (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS];

const PRINTER_NAME_RE = /mt580|nivama|seznik|sesnik|printer|pos|thermal|rp80|inner|escpos|label/i;
const ALIGN = { LEFT: 0, CENTER: 1, RIGHT: 2 };
const WIDTH_58 = 384;
const WIDTH_80 = 576;
/** Extra feed after receipt (native `printAndFeed` = lines, not dots). */
const POST_PRINT_FEED_LINES = 6;

async function feedEscPosDots(
  printer: EscposModule['BluetoothEscposPrinter'],
  dots: number,
): Promise<void> {
  let left = Math.max(0, dots);
  while (left > 0) {
    const step = Math.min(255, left);
    await printer.printAndFeed(step);
    await sleep(50);
    left -= step;
  }
}

let printInFlight = false;

type EscposModule = {
  BluetoothManager: {
    isBluetoothEnabled: () => Promise<boolean>;
    enableBluetooth: () => Promise<string[]>;
    scanDevices: () => Promise<string>;
    connect: (address: string) => Promise<void>;
  };
  BluetoothEscposPrinter: {
    printerInit: () => Promise<void>;
    setWidth: (width: number) => Promise<void>;
    printerAlign: (align: number) => Promise<void>;
    printText: (text: string, options?: Record<string, unknown>) => Promise<void>;
    /** ESC J — feed n dots (native module, not receipt lines). */
    printAndFeed: (dots: number) => Promise<void>;
    printRawData?: (base64Data: string) => Promise<void>;
    printBarCode?: (
      str: string,
      nType: number,
      nWidthX: number,
      nHeight: number,
      nHriFontType: number,
      nHriFontPosition: number,
    ) => void;
  };
};

/** ESC/POS CODE128 (type 73 / 0x49). */
const BARCODE_CODE128 = 73;

function getEscposModule(): EscposModule | null {
  if (Platform.OS !== 'android') return null;
  const { BluetoothManager, BluetoothEscposPrinter } = NativeModules;
  if (!BluetoothManager || !BluetoothEscposPrinter) return null;
  return { BluetoothManager, BluetoothEscposPrinter };
}

export function isNativePrinterAvailable(): boolean {
  return getEscposModule() !== null;
}

export function normalizeMacAddress(input: string): string {
  const hex = input.replace(/[^a-fA-F0-9]/g, '').toUpperCase();
  if (hex.length !== 12) return input.trim().toUpperCase();
  return hex.match(/.{1,2}/g)?.join(':') ?? input.trim().toUpperCase();
}

export function isPrinterDevice(device: BtDevice): boolean {
  return PRINTER_NAME_RE.test(device.name);
}

export async function openAppSettings(): Promise<void> {
  await Linking.openSettings();
}

const CONNECT_RATIONALE = {
  title: 'Bluetooth printer access',
  message:
    'Gumasta needs Nearby devices / Bluetooth permission to connect to your thermal printer.',
  buttonPositive: 'Allow',
  buttonNegative: 'Cancel',
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function hasPermission(perm: AndroidPerm | undefined): Promise<boolean> {
  if (!perm) return false;
  return PermissionsAndroid.check(perm);
}

export async function ensureBluetoothConnectPermission(): Promise<{
  ok: boolean;
  blocked: boolean;
}> {
  if (Platform.OS !== 'android') return { ok: false, blocked: false };
  const version = typeof Platform.Version === 'number' ? Platform.Version : 0;

  if (version >= 31) {
    const connect = PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT;
    if (!connect) return { ok: false, blocked: false };
    if (await hasPermission(connect)) return { ok: true, blocked: false };

    const result = await PermissionsAndroid.request(connect, CONNECT_RATIONALE);
    if (result === PermissionsAndroid.RESULTS.GRANTED) return { ok: true, blocked: false };
    if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
      return { ok: false, blocked: true };
    }
    return { ok: false, blocked: false };
  }

  const loc = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
  if (!loc) return { ok: false, blocked: false };
  if (await hasPermission(loc)) return { ok: true, blocked: false };

  const result = await PermissionsAndroid.request(loc, {
    title: 'Location for Bluetooth',
    message: 'Android needs location permission to find paired Bluetooth printers.',
    buttonPositive: 'Allow',
    buttonNegative: 'Cancel',
  });
  if (result === PermissionsAndroid.RESULTS.GRANTED) return { ok: true, blocked: false };
  if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
    return { ok: false, blocked: true };
  }
  return { ok: false, blocked: false };
}

async function ensureScanPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || Platform.Version < 31) return true;
  const scan = PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN;
  if (!scan) return false;
  if (await hasPermission(scan)) return true;
  const result = await PermissionsAndroid.request(scan, CONNECT_RATIONALE);
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

function parseDevices(rows: string[]): BtDevice[] {
  const out: BtDevice[] = [];
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row) as { name?: string; address?: string };
      if (parsed.address) {
        out.push({
          name: parsed.name?.trim() || 'Bluetooth printer',
          address: normalizeMacAddress(parsed.address),
        });
      }
    } catch {
      // ignore malformed rows
    }
  }
  return out;
}

async function listPairedOnly(mod: EscposModule): Promise<BtDevice[]> {
  const paired = await mod.BluetoothManager.enableBluetooth();
  return parseDevices(paired ?? []);
}

export async function listPairedDevices(): Promise<BtDevice[]> {
  const mod = getEscposModule();
  if (!mod) {
    throw new Error('Bluetooth printer module not available — use a dev build (expo run:android)');
  }

  const { ok, blocked } = await ensureBluetoothConnectPermission();
  if (!ok) {
    throw new Error(
      blocked
        ? 'Bluetooth blocked. Tap "Open app settings" → Permissions → Nearby devices → Allow.'
        : 'Bluetooth permission denied. Tap Allow when asked, or enable Nearby devices in app settings.',
    );
  }

  const paired = await listPairedOnly(mod);
  if (paired.length) return paired;

  const canScan = await ensureScanPermission();
  if (!canScan) return paired;

  try {
    const scanned = await mod.BluetoothManager.scanDevices();
    const parsed = JSON.parse(scanned) as { paired?: BtDevice[]; found?: BtDevice[] };
    const merged = [...(parsed.paired ?? []), ...(parsed.found ?? [])];
    const seen = new Set<string>();
    return merged
      .filter((d) => {
        if (!d.address || seen.has(d.address)) return false;
        seen.add(d.address);
        return true;
      })
      .map((d) => ({ ...d, address: normalizeMacAddress(d.address) }));
  } catch {
    return paired;
  }
}

export async function connectPrinter(address: string): Promise<void> {
  const mod = getEscposModule();
  if (!mod) throw new Error('Bluetooth printer module not available');
  const { ok } = await ensureBluetoothConnectPermission();
  if (!ok) throw new Error('Bluetooth permission denied — enable Nearby devices in app settings');

  const mac = normalizeMacAddress(address);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await mod.BluetoothManager.connect(mac);
      await sleep(1500);
      return;
    } catch (e) {
      lastErr = e;
      await sleep(500);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Could not connect to printer');
}

async function printReceiptFooter(
  printer: EscposModule['BluetoothEscposPrinter'],
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
): Promise<void> {
  const { thanks, barcode, footerNote } = thermalReceiptFooter(meta, bill);
  await printer.printerAlign(ALIGN.CENTER);
  await sleep(60);
  if (footerNote) {
    await printer.printText(`${footerNote}\n`, { encoding: 'UTF-8' });
  }
  if (barcode.length >= 4 && printer.printBarCode) {
    printer.printBarCode(barcode, BARCODE_CODE128, 2, 72, 0, 2);
    await sleep(280);
  } else {
    await printer.printText(`${barcode}\n`, { encoding: 'UTF-8' });
  }
  await printer.printText(`${thanks.primary}\n`, { encoding: 'UTF-8' });
  await printer.printText(`${thanks.secondary}\n`, { encoding: 'UTF-8' });
  await printer.printText('Powered by Gumasta\n', { encoding: 'UTF-8' });
}

async function printReceiptText(
  printer: EscposModule['BluetoothEscposPrinter'],
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
  paperWidth: PaperWidth,
): Promise<void> {
  const widthDots = paperWidth === '58mm' ? WIDTH_58 : WIDTH_80;

  await printer.printerInit();
  await sleep(80);
  await printer.setWidth(widthDots);
  await printer.printerAlign(ALIGN.LEFT);

  if (printer.printRawData) {
    const b64 = buildThermalReceiptEscPosBase64(meta, bill, paperWidth);
    await printer.printRawData(b64);
    await sleep(200);
    await printer.printAndFeed(POST_PRINT_FEED_LINES);
    return;
  }

  const body = buildThermalReceiptPlainText(meta, bill, paperWidth).trimEnd();
  await printer.printText(`${body}\n`, { encoding: 'UTF-8' });
  await sleep(120);
  await printReceiptFooter(printer, meta, bill);
  await sleep(80);
  await printer.printAndFeed(POST_PRINT_FEED_LINES);
}

async function printLinesText(
  printer: EscposModule['BluetoothEscposPrinter'],
  paperWidth: PaperWidth,
  text: string,
): Promise<void> {
  const widthDots = paperWidth === '58mm' ? WIDTH_58 : WIDTH_80;
  const body = text.trimEnd();

  await printer.printerInit();
  await sleep(80);
  await printer.setWidth(widthDots);
  await printer.printerAlign(ALIGN.LEFT);

  await printer.printText(`${body}\n`, { encoding: 'UTF-8' });
  await sleep(120);
  await printer.printAndFeed(POST_PRINT_FEED_LINES);
}

export async function printThermalReceipt(
  meta: ThermalPrintMeta,
  bill: ThermalBillReceipt,
  paperWidth: PaperWidth,
  deviceAddress: string,
): Promise<void> {
  if (printInFlight) return;
  printInFlight = true;
  try {
    const mod = getEscposModule();
    if (!mod) throw new Error('Bluetooth printer module not available');
    const { ok } = await ensureBluetoothConnectPermission();
    if (!ok) throw new Error('Bluetooth permission denied');

    const mac = normalizeMacAddress(deviceAddress);
    if (!mac.includes(':') || mac.length < 17) {
      throw new Error('Invalid printer MAC address — use format AA:BB:CC:DD:EE:FF');
    }

    await connectPrinter(mac);
    await printReceiptText(mod.BluetoothEscposPrinter, meta, bill, paperWidth);
  } finally {
    printInFlight = false;
  }
}

/** Raw plain-text slip (KOT, token, etc.) */
/** 50×25mm-style FG unit sticker on 58mm Bluetooth ESC/POS (Seznik / Nivama). */
export async function printFgUnitLabelBluetooth(
  label: FgUnitLabelData,
  deviceAddress: string,
  paperWidth: PaperWidth = '58mm',
  layoutInput: FgLabelLayout = DEFAULT_FG_LABEL_LAYOUT,
): Promise<void> {
  if (printInFlight) return;
  printInFlight = true;
  try {
    const mod = getEscposModule();
    if (!mod) throw new Error('Bluetooth printer module not available');
    const { ok } = await ensureBluetoothConnectPermission();
    if (!ok) throw new Error('Bluetooth permission denied');

    const mac = normalizeMacAddress(deviceAddress);
    await connectPrinter(mac);

    const layout = normalizeFgLabelLayout(layoutInput);
    const printer = mod.BluetoothEscposPrinter;
    const widthDots = paperWidth === '58mm' ? WIDTH_58 : WIDTH_80;
    const body = buildFgUnitLabelPlainText(label).trimEnd();
    const barcode = buildFgLabelBarcode(label);
    const lineCount = body.split('\n').filter(Boolean).length;
    const printedDots = estimateFgLabelContentDots(lineCount, barcode.length >= 4);
    const advanceDots = fgLabelAdvanceDotsAfterPrint(layout, printedDots);

    await printer.printerInit();
    await sleep(80);
    await printer.setWidth(widthDots);
    await printer.printerAlign(ALIGN.CENTER);
    await printer.printText(`${body}\n`, { encoding: 'UTF-8' });
    await sleep(80);
    if (barcode.length >= 4 && printer.printBarCode) {
      await printer.printerAlign(ALIGN.CENTER);
      printer.printBarCode(barcode, BARCODE_CODE128, 1, 40, 0, 2);
      await sleep(400);
      await printer.printText('\n', { encoding: 'UTF-8' });
    }
    await feedEscPosDots(printer, advanceDots);
  } finally {
    printInFlight = false;
  }
}

export async function printPlainTextReceipt(
  text: string,
  paperWidth: PaperWidth,
  deviceAddress: string,
): Promise<void> {
  const mod = getEscposModule();
  if (!mod) throw new Error('Bluetooth printer module not available');
  const { ok } = await ensureBluetoothConnectPermission();
  if (!ok) throw new Error('Bluetooth permission denied');

  const mac = normalizeMacAddress(deviceAddress);
  await connectPrinter(mac);
  await printLinesText(mod.BluetoothEscposPrinter, paperWidth, text);
}
