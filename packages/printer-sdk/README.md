# Bluetooth thermal printer SDK references

Gumasta mobile uses **standard ESC/POS over Bluetooth SPP** (e.g. Nivama BT-58, **Seznik** label/receipt printers, 58mm).

**FG unit labels (50×25mm):** Manufacturing web → **FG batches** → batch detail → Browser print or **WiFi :9100** via API. Mobile: `printFgUnitLabelBluetooth()` after pairing in **More → Printer**.

## App integration

- Shared receipt builder: `packages/thermal-print`
- Mobile Bluetooth layer: `apps/mobile/src/lib/printer/`
- Settings: **More → Printer** in the manufacturing branch app

## Pairing (Android)

1. Android **Settings → Bluetooth** — pair the Nivama printer (PIN often `0000` or `1234`).
2. Open Gumasta → **More → Printer** → refresh list → select printer.
3. Enable **Auto-print on bill**.

## Dev build required

Bluetooth native modules do **not** work in Expo Go:

```bash
cd apps/mobile
npx expo run:android
```

## Vendor / tutorial references

- [Android Bluetooth tutorial](https://www.androidcode.ninja/android-bluetooth-tutorial/) — SPP UUID `00001101-0000-1000-8000-00805f9b34fb`
- AutoReplyPrint Android SDK (sample APK + source in vendor zip `android_as_20201026`)

## Paper

| Width | Chars | Dots |
|-------|-------|------|
| 58mm  | 32    | 384  |
| 80mm  | 48    | 576  |
