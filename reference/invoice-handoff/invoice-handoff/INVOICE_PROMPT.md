# Cursor Composer prompt: thermal invoice

Add the `thermalinvoice/` folder to `src/features/billing/` and wire it into checkout.

1. Keep types.ts, calc.ts, code128.ts, layout.ts, escpos.ts, rasterize.ts untouched (pure TS, no RN imports). Run `sample.ts` through buildInvoice for 58 and 80 and snapshot the text as Jest tests (no line longer than COLS).
2. Build `useInvoiceData(billId)` that maps our bill API response to `InvoiceData`: seller.legalName only for child-company branches, seller.gstin, seller.fssai, biller name, dateTime formatted in Asia/Kolkata as `DD/MM/YYYY HH:mm`, items with variation, batch, expiry (MM/YY), gstRate, discount per line, payments.
3. After a bill is saved show `InvoicePreview` (paper size from branch printer settings) with buttons Print, Share e-bill, New bill. Print calls `printInvoice` from useInvoicePrinter.example.ts with the chosen transport (Bluetooth first). Show inline "Printer not connected" state with retry; never use Alert.
4. Settings screen: paper size (2 inch / 3 inch), printer picker, toggles for logo, batch and expiry, HSN, GST summary, barcode, QR.
5. Logo: when a branch uploads a logo, call `rasterize()` for 58 (max 384 wide, use ~240) and 80 (use ~360) and store both bitmaps; send in seller.logo.
6. Replace the preview's QR/logo placeholders with react-native-qrcode-svg and a bitmap-to-PNG renderer.
Rules: see .cursor/rules/hivery-thermal-invoice.mdc. Reference: reference/hivery-thermal-invoice.html and PNGs.
