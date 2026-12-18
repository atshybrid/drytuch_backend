declare module 'react-native-bluetooth-escpos-printer' {
  export const BluetoothManager: {
    isBluetoothEnabled: () => Promise<boolean>;
    enableBluetooth: () => Promise<string[]>;
    scanDevices: () => Promise<string>;
    connect: (address: string) => Promise<void>;
    EVENT_DEVICE_ALREADY_PAIRED: string;
    EVENT_DEVICE_FOUND: string;
    EVENT_DEVICE_DISCOVER_DONE: string;
  };

  export const BluetoothEscposPrinter: {
    printerInit: () => Promise<void>;
    setWidth: (width: number) => Promise<void>;
    printerAlign: (align: number) => Promise<void>;
    printText: (text: string, options?: Record<string, unknown>) => Promise<void>;
    printAndFeed: (lines: number) => Promise<void>;
    printBarCode: (
      str: string,
      nType: number,
      nWidthX: number,
      nHeight: number,
      nHriFontType: number,
      nHriFontPosition: number,
    ) => void;
    ALIGN: { LEFT: number; CENTER: number; RIGHT: number };
    width58: number;
    width80: number;
  };

  export const BluetoothTscPrinter: Record<string, unknown>;
}
