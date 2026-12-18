'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, X } from 'lucide-react';
import { MfgBtn } from './manufacturing-ui';

type GatePassScannerProps = {
  onScan: (code: string) => void;
  disabled?: boolean;
};

function normalizeScan(raw: string) {
  return raw.trim();
}

export function GatePassScanner({ onScan, disabled }: GatePassScannerProps) {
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
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      scannerRef.current = scanner;

      try {
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: (viewWidth, viewHeight) => {
              const size = Math.min(viewWidth * 0.82, viewHeight * 0.55, 280);
              return { width: size, height: size };
            },
          },
          (decoded) => {
            if (scannedRef.current) return;
            scannedRef.current = true;
            onScanRef.current(normalizeScan(decoded));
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
        size="lg"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="w-full"
      >
        <Camera size={18} /> Scan gate pass QR
      </MfgBtn>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gate-scanner-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p id="gate-scanner-title" className="font-semibold text-stone-900">Scan gate pass</p>
                <p className="text-xs text-stone-500">Point camera at QR on supply bill / gate pass</p>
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
            <div id={regionId} className="w-full overflow-hidden rounded-xl bg-black min-h-[260px]" />
            {error ? (
              <p className="text-sm text-red-600 rounded-lg bg-red-50 px-3 py-2">{error}</p>
            ) : (
              <p className="text-xs text-center text-stone-500">QR will load bill details automatically</p>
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
