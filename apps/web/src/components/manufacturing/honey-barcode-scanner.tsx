'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, X } from 'lucide-react';
import { MfgBtn } from './manufacturing-ui';

type HoneyBarcodeScannerProps = {
  onScan: (code: string) => void;
  disabled?: boolean;
};

function normalizeBarcode(raw: string) {
  return raw.replace(/\s/g, '').trim();
}

export function HoneyBarcodeScanner({ onScan, disabled }: HoneyBarcodeScannerProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onScanRef = useRef(onScan);
  const regionId = useId().replace(/:/g, '');
  const scannedRef = useRef(false);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const stopScanner = useCallback(async () => {
    if (!scannerRef.current) return;
    try {
      if (scannerRef.current.isScanning) {
        await scannerRef.current.stop();
      }
    } catch {
      // already stopped
    }
    try {
      scannerRef.current.clear();
    } catch {
      // ignore
    }
    scannerRef.current = null;
  }, []);

  const close = useCallback(async () => {
    await stopScanner();
    setOpen(false);
    setError('');
    scannedRef.current = false;
  }, [stopScanner]);

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;
    scannedRef.current = false;

    const start = async () => {
      setError('');
      await new Promise((r) => setTimeout(r, 80));
      if (cancelled) return;

      const scanner = new Html5Qrcode(regionId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
        verbose: false,
      });
      scannerRef.current = scanner;

      try {
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: (viewWidth, viewHeight) => ({
              width: Math.min(viewWidth * 0.92, 340),
              height: Math.min(viewHeight * 0.38, 150),
            }),
            aspectRatio: 1.777,
          },
          (decoded) => {
            if (scannedRef.current) return;
            scannedRef.current = true;
            const code = normalizeBarcode(decoded);
            onScanRef.current(code);
            void close();
          },
          () => {},
        );
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Camera not available — allow camera permission');
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      void stopScanner();
    };
  }, [open, regionId, close, stopScanner]);

  return (
    <>
      <MfgBtn
        type="button"
        variant="secondary"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="shrink-0"
      >
        <Camera size={16} /> Scan
      </MfgBtn>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="honey-scanner-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p id="honey-scanner-title" className="font-semibold text-stone-900">Scan can barcode</p>
                <p className="text-xs text-stone-500">EAN-13 on honey can sticker</p>
              </div>
              <button
                type="button"
                className="rounded-lg p-2 text-stone-500 hover:bg-stone-100"
                onClick={() => void close()}
                aria-label="Close scanner"
              >
                <X size={20} />
              </button>
            </div>
            <div id={regionId} className="w-full overflow-hidden rounded-xl bg-black min-h-[220px]" />
            {error ? (
              <p className="text-sm text-red-600 rounded-lg bg-red-50 px-3 py-2">{error}</p>
            ) : (
              <p className="text-xs text-center text-stone-500">
                Hold phone steady · barcode in the box · good light helps
              </p>
            )}
            <MfgBtn type="button" variant="secondary" className="w-full" onClick={() => void close()}>
              Cancel
            </MfgBtn>
          </div>
        </div>
      ) : null}
    </>
  );
}
