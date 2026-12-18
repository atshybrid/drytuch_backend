'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  apiRunsOnRemoteHost,
  pingLanPrintBridge,
  sendEscPosViaLanBridge,
  shouldUseLanPrintBridge,
} from '@/lib/lan-thermal-print';
import { buildFgUnitLabelEscPos } from '@gumasta/thermal-print';
import { MfgBtn, MfgField, MfgInput } from '@/components/manufacturing/manufacturing-ui';
import {
  FgUnitLabel,
  printFgUnitLabel,
  type FgUnitLabelProps,
} from '@/components/manufacturing/fg-unit-label';

const PRINTER_KEY = 'mfg-fg-label-printer-url';

export function formatLabelDate(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function defaultExpiryIso(mfgIso: string, months = 24) {
  const d = new Date(mfgIso);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

export function FgUnitLabelPrintPanel(props: FgUnitLabelProps & { defaultCopies?: number }) {
  const mfg = formatLabelDate(props.mfgDate ?? undefined);
  const exp =
    formatLabelDate(props.expiryDate ?? undefined) ??
    (props.mfgDate ? formatLabelDate(defaultExpiryIso(props.mfgDate)) : null);

  const label = {
    productName: props.productName,
    batchNo: props.batchNo,
    mrp: props.mrp,
    mfgDate: mfg,
    expiryDate: exp,
  };

  const [printerUrl, setPrinterUrl] = useState('');
  const [copies, setCopies] = useState(String(props.defaultCopies ?? 1));
  const [busy, setBusy] = useState(false);
  const [bridgeOnline, setBridgeOnline] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      setPrinterUrl(localStorage.getItem(PRINTER_KEY) ?? '');
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!apiRunsOnRemoteHost()) {
      setBridgeOnline(null);
      return;
    }
    let cancelled = false;
    pingLanPrintBridge().then((ok) => {
      if (!cancelled) setBridgeOnline(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const savePrinter = (url: string) => {
    setPrinterUrl(url);
    try {
      localStorage.setItem(PRINTER_KEY, url);
    } catch {
      /* ignore */
    }
  };

  const thermalPrint = async (test = false) => {
    const url = printerUrl.trim();
    if (!url) {
      toast.error('Enter printer IP (e.g. 192.168.1.50:9100)');
      return;
    }
    const copyN = Math.min(50, Math.max(1, Number(copies) || 1));
    const escposPayload = {
      productName: label.productName,
      batchNo: label.batchNo,
      mrp: label.mrp ?? undefined,
      mfgDate: label.mfgDate ?? undefined,
      expiryDate: label.expiryDate ?? undefined,
    };
    setBusy(true);
    try {
      if (shouldUseLanPrintBridge(url)) {
        const data = buildFgUnitLabelEscPos(
          test
            ? {
                productName: escposPayload.productName || 'Test Honey 250g',
                batchNo: escposPayload.batchNo || 'BATCH-TEST',
                mrp: escposPayload.mrp ?? 299,
                mfgDate: escposPayload.mfgDate ?? '01/01/26',
                expiryDate: escposPayload.expiryDate ?? '01/01/28',
              }
            : escposPayload,
          test ? 1 : copyN,
        );
        const viaBridge = await sendEscPosViaLanBridge(url, data);
        if (!viaBridge.ok) throw new Error(viaBridge.error);
        toast.success(test ? 'Test label sent (via this PC)' : 'Label(s) sent (via this PC)');
        setBridgeOnline(true);
        return;
      }

      const body = { printerUrl: url, ...escposPayload, copies: copyN };
      if (test) {
        await manufacturingApi.testFgLabelPrinter(body);
        toast.success('Test label sent to printer');
      } else {
        await manufacturingApi.printFgLabelThermal(body);
        toast.success('Label(s) sent to WiFi printer');
      }
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? e.message
          : e instanceof Error
            ? e.message
            : 'Thermal print failed';
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3">
      <p className="text-xs font-semibold text-stone-800">Unit label 50×25 mm</p>
      <div className="flex justify-center overflow-hidden rounded border border-dashed border-stone-300 bg-white p-2">
        <FgUnitLabel {...label} />
      </div>
      <div className="flex flex-wrap gap-2">
        <MfgBtn size="sm" variant="secondary" onClick={() => printFgUnitLabel()}>
          Browser print
        </MfgBtn>
      </div>
      {apiRunsOnRemoteHost() ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-950">
          Cloud web (cofoods) cannot reach your shop WiFi printer directly. On this laptop run{' '}
          <code className="rounded bg-white px-1">node scripts/gumasta-lan-print-bridge.mjs</code>
          , then Test WiFi print.{' '}
          {bridgeOnline === true ? (
            <span className="font-semibold text-green-800">Helper running.</span>
          ) : bridgeOnline === false ? (
            <span className="font-semibold text-red-800">Helper not detected — start it first.</span>
          ) : null}
        </p>
      ) : null}
      <MfgField
        label="WiFi thermal printer"
        hint="Seznik / Nivama / ESC-POS · port 9100 · same WiFi as this PC · Bluetooth: use mobile app"
      >
        <MfgInput
          value={printerUrl}
          onChange={(e) => savePrinter(e.target.value)}
          placeholder="192.168.1.50:9100"
          className="font-mono text-sm"
        />
      </MfgField>
      <MfgField label="Copies">
        <MfgInput
          type="number"
          min={1}
          max={50}
          value={copies}
          onChange={(e) => setCopies(e.target.value)}
          className="w-24"
        />
      </MfgField>
      <div className="flex flex-wrap gap-2">
        <MfgBtn size="sm" variant="secondary" disabled={busy} onClick={() => thermalPrint(true)}>
          Test WiFi print
        </MfgBtn>
        <MfgBtn size="sm" disabled={busy} onClick={() => thermalPrint(false)}>
          Print on WiFi
        </MfgBtn>
      </div>
    </div>
  );
}
