import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import * as SecureStore from 'expo-secure-store';
import {
  DEFAULT_PRINTER_CONFIG,
  normalizeFgLabelLayout,
  type FgUnitLabelData,
  type PrinterConfig,
  type ThermalBillReceipt,
  type ThermalPrintMeta,
} from '@gumasta/thermal-print';
import {
  isNativePrinterAvailable,
  isPrinterDevice,
  listPairedDevices,
  normalizeMacAddress,
  printFgUnitLabelBluetooth,
  printThermalReceipt,
  printPlainTextReceipt,
  type BtDevice,
} from './printer/bluetooth-native';

const STORAGE_KEY = 'gumasta_printer_config';

type PrinterState = {
  config: PrinterConfig;
  nativeAvailable: boolean;
  devices: BtDevice[];
  scanning: boolean;
  printing: boolean;
  lastError: string | null;
  refreshDevices: () => Promise<void>;
  updateConfig: (patch: Partial<PrinterConfig>) => Promise<void>;
  printBill: (meta: ThermalPrintMeta, bill: ThermalBillReceipt) => Promise<void>;
  printPlainText: (text: string) => Promise<void>;
  /** Kitchen KOT / plain text — uses kot MAC when dual-printer mode is on. */
  printKitchenPlainText: (text: string) => Promise<void>;
  printFgLabel: (label: FgUnitLabelData, copies?: number) => Promise<void>;
  testPrint: (meta: ThermalPrintMeta) => Promise<void>;
};

const PrinterContext = createContext<PrinterState | null>(null);

function normalizePrinterConfig(raw: Partial<PrinterConfig>): PrinterConfig {
  return {
    ...DEFAULT_PRINTER_CONFIG,
    ...raw,
    fgLabelLayout: normalizeFgLabelLayout(raw.fgLabelLayout ?? DEFAULT_PRINTER_CONFIG.fgLabelLayout),
    ...(raw.deviceAddress
      ? { deviceAddress: normalizeMacAddress(raw.deviceAddress) }
      : {}),
    ...(raw.kotDeviceAddress
      ? { kotDeviceAddress: normalizeMacAddress(raw.kotDeviceAddress) }
      : {}),
    dualBluetoothPrinters: Boolean(raw.dualBluetoothPrinters),
  };
}

async function loadConfig(): Promise<PrinterConfig> {
  try {
    const raw = await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) return DEFAULT_PRINTER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PrinterConfig>;
    return normalizePrinterConfig(parsed);
  } catch {
    return DEFAULT_PRINTER_CONFIG;
  }
}

async function saveConfig(config: PrinterConfig) {
  await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(config));
}

export function PrinterProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<PrinterConfig>(DEFAULT_PRINTER_CONFIG);
  const [devices, setDevices] = useState<BtDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [nativeAvailable, setNativeAvailable] = useState(false);

  useEffect(() => {
    setNativeAvailable(isNativePrinterAvailable());
  }, []);

  useEffect(() => {
    void loadConfig().then(setConfig);
  }, []);

  const updateConfig = useCallback(async (patch: Partial<PrinterConfig>) => {
    setConfig((prev) => {
      const next = normalizePrinterConfig({ ...prev, ...patch });
      void saveConfig(next);
      return next;
    });
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!nativeAvailable) {
      setDevices([]);
      return;
    }
    setScanning(true);
    setLastError(null);
    try {
      const list = await listPairedDevices();
      setDevices(list);

      const pick =
        list.find((d) => isPrinterDevice(d)) ??
        list.find((d) => /mt580/i.test(d.name)) ??
        list[0];
      if (pick) {
        setConfig((prev) => {
          if (prev.deviceAddress) return prev;
          const next = normalizePrinterConfig({
            ...prev,
            deviceAddress: pick.address,
            deviceName: pick.name,
            enabled: true,
          });
          void saveConfig(next);
          return next;
        });
      }

      if (!list.length) {
        setLastError(
          'No printers in list. MT580P paired? Copy MAC from Bluetooth (i) icon → paste below.',
        );
      } else if (!config.deviceAddress && pick) {
        setLastError(null);
      }
    } catch (e) {
      setLastError(e instanceof Error ? e.message : 'Could not scan printers');
      setDevices([]);
    } finally {
      setScanning(false);
    }
  }, [nativeAvailable, config]);

  const printBill = useCallback(
    async (meta: ThermalPrintMeta, bill: ThermalBillReceipt) => {
      if (!config.enabled) {
        throw new Error('Printer is disabled in settings');
      }
      if (!config.deviceAddress) {
        throw new Error('No printer selected — open More → Printer and select MT580P');
      }
      setPrinting(true);
      setLastError(null);
      try {
        await printThermalReceipt(meta, bill, config.paperWidth, config.deviceAddress);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Print failed';
        setLastError(msg);
        throw e;
      } finally {
        setPrinting(false);
      }
    },
    [config],
  );

  const printPlainText = useCallback(
    async (text: string) => {
      if (!config.enabled) {
        throw new Error('Printer is disabled in settings');
      }
      if (!config.deviceAddress) {
        throw new Error('No printer selected — open Account → Printer and select your device');
      }
      setPrinting(true);
      setLastError(null);
      try {
        await printPlainTextReceipt(text, config.paperWidth, config.deviceAddress);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Print failed';
        setLastError(msg);
        throw e;
      } finally {
        setPrinting(false);
      }
    },
    [config],
  );

  const printKitchenPlainText = useCallback(
    async (text: string) => {
      if (!config.enabled) {
        throw new Error('Printer is disabled in settings');
      }
      const mac = config.dualBluetoothPrinters
        ? config.kotDeviceAddress
        : config.deviceAddress;
      if (!mac) {
        throw new Error(
          config.dualBluetoothPrinters
            ? 'No kitchen printer selected — open More → Printer → KOT printer'
            : 'No printer selected — open Account → Printer and select your device',
        );
      }
      setPrinting(true);
      setLastError(null);
      try {
        await printPlainTextReceipt(text, config.paperWidth, mac);
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Kitchen print failed';
        setLastError(msg);
        throw e;
      } finally {
        setPrinting(false);
      }
    },
    [config],
  );

  const printFgLabel = useCallback(
    async (label: FgUnitLabelData, copies = 1) => {
      if (!config.enabled) {
        throw new Error('Printer is disabled — open More → Printer');
      }
      if (!config.deviceAddress) {
        throw new Error('No printer selected — open More → Printer and pair your label printer');
      }
      setPrinting(true);
      setLastError(null);
      try {
        const n = Math.min(50, Math.max(1, copies));
        for (let i = 0; i < n; i++) {
          await printFgUnitLabelBluetooth(
            label,
            config.deviceAddress,
            config.paperWidth,
            normalizeFgLabelLayout(config.fgLabelLayout),
          );
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Label print failed';
        setLastError(msg);
        throw e;
      } finally {
        setPrinting(false);
      }
    },
    [config],
  );

  const testPrint = useCallback(
    async (meta: ThermalPrintMeta) => {
      await printBill(meta, {
        billNo: 'TEST-001031',
        billDate: new Date().toISOString(),
        customerName: 'Test customer',
        paymentMode: 'UPI',
        subtotal: 850,
        taxAmount: 42.5,
        grandTotal: 892.5,
        cgstAmount: 21.25,
        sgstAmount: 21.25,
        lines: [
          {
            productName: 'Litchi Honey — 500 g',
            quantity: 1,
            rate: 450,
            lineTotal: 400,
            batchNo: 'LH2609A',
            expiryDate: '2028-09-01',
          },
          {
            productName: 'Wild Forest Honey (1 kg)',
            quantity: 1,
            rate: 820,
            lineTotal: 820,
            batchNo: 'WF2608C',
            expiryDate: '2028-08-01',
          },
        ],
        footerNote: 'Printer test — same layout as preview',
      });
    },
    [printBill],
  );

  const value = useMemo(
    () => ({
      config,
      nativeAvailable,
      devices,
      scanning,
      printing,
      lastError,
      refreshDevices,
      updateConfig,
      printBill,
      printPlainText,
      printKitchenPlainText,
      printFgLabel,
      testPrint,
    }),
    [
      config,
      nativeAvailable,
      devices,
      scanning,
      printing,
      lastError,
      refreshDevices,
      updateConfig,
      printBill,
      printPlainText,
      printKitchenPlainText,
      printFgLabel,
      testPrint,
    ],
  );

  return <PrinterContext.Provider value={value}>{children}</PrinterContext.Provider>;
}

export function usePrinter() {
  const ctx = useContext(PrinterContext);
  if (!ctx) throw new Error('usePrinter must be used within PrinterProvider');
  return ctx;
}
