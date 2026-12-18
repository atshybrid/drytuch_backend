'use client';

import { CheckCircle2, Circle, Printer, Wifi, XCircle } from 'lucide-react';

type SetupMode = 'single' | 'dual';

type PrinterSetupGuideProps = {
  setupMode: SetupMode;
  onSetupMode: (mode: SetupMode) => void;
  kotPrinterUrl: string;
  billPrinterUrl: string;
  onKotUrl: (v: string) => void;
  onBillUrl: (v: string) => void;
  printStyle: string;
  onTestKot: () => void;
  onTestBill: () => void;
  kotTestStatus: 'idle' | 'ok' | 'fail';
  billTestStatus: 'idle' | 'ok' | 'fail';
  kotTesting: boolean;
  billTesting: boolean;
};

const EXAMPLE_SINGLE = { kot: '192.168.1.100:9100', bill: '192.168.1.100:9100' };
const EXAMPLE_DUAL = { kot: '192.168.1.101:9100', bill: '192.168.1.102:9100' };

function StatusDot({ status }: { status: 'idle' | 'ok' | 'fail' }) {
  if (status === 'ok') return <CheckCircle2 size={16} className="text-green-600" />;
  if (status === 'fail') return <XCircle size={16} className="text-red-500" />;
  return <Circle size={16} className="text-stone-300" />;
}

export function PrinterSetupGuide({
  setupMode,
  onSetupMode,
  kotPrinterUrl,
  billPrinterUrl,
  onKotUrl,
  onBillUrl,
  printStyle,
  onTestKot,
  onTestBill,
  kotTestStatus,
  billTestStatus,
  kotTesting,
  billTesting,
}: PrinterSetupGuideProps) {
  function applyExample(ex: typeof EXAMPLE_SINGLE) {
    onKotUrl(ex.kot);
    onBillUrl(ex.bill);
  }

  const hasKot = Boolean(kotPrinterUrl.trim());
  const hasBill = Boolean(billPrinterUrl.trim());

  return (
    <div className="space-y-4 rounded-2xl border border-amber-200 bg-linear-to-b from-amber-50/80 to-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
            <Wifi size={18} /> Printer connect — step by step
          </div>
          <p className="mt-1 text-xs text-stone-600">
            Upwade / 58mm WiFi thermal · port <code className="rounded bg-white px-1">9100</code>{' '}
            · same WiFi as this laptop. On cofoods / cloud web, run{' '}
            <code className="rounded bg-white px-1">node scripts/gumasta-lan-print-bridge.mjs</code>{' '}
            on this PC so Test print can reach the printer.
          </p>
        </div>
      </div>

      {/* Setup mode picker */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            onSetupMode('single');
            applyExample(EXAMPLE_SINGLE);
          }}
          className={`rounded-xl border p-3 text-left transition ${
            setupMode === 'single'
              ? 'border-amber-600 bg-white ring-2 ring-amber-200'
              : 'border-stone-200 bg-white/60 hover:border-amber-300'
          }`}
        >
          <p className="text-xs font-bold text-amber-950">1 printer</p>
          <p className="mt-0.5 text-2xs text-stone-500">Token + KOT same machine · auto-cut</p>
          <p className="mt-1 font-mono text-2xs text-stone-400">192.168.1.100</p>
        </button>
        <button
          type="button"
          onClick={() => {
            onSetupMode('dual');
            applyExample(EXAMPLE_DUAL);
          }}
          className={`rounded-xl border p-3 text-left transition ${
            setupMode === 'dual'
              ? 'border-amber-600 bg-white ring-2 ring-amber-200'
              : 'border-stone-200 bg-white/60 hover:border-amber-300'
          }`}
        >
          <p className="text-xs font-bold text-amber-950">2 printers (best)</p>
          <p className="mt-0.5 text-2xs text-stone-500">Kitchen KOT · Counter token/bill</p>
          <p className="mt-1 font-mono text-2xs text-stone-400">.101 kitchen · .102 counter</p>
        </button>
      </div>

      {/* Flow diagram */}
      <div className="rounded-xl border border-stone-100 bg-white p-3">
        <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-stone-400">
          Print flow (example)
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 text-center text-2xs">
          <div className="rounded-lg bg-amber-100 px-3 py-2 font-medium text-amber-900">
            Counter
            <br />
            <span className="font-normal text-stone-600">Send order</span>
          </div>
          <span className="text-stone-400">→</span>
          <div className="rounded-lg bg-stone-100 px-3 py-2 font-medium text-stone-800">
            Gumasta API
            <br />
            <span className="font-normal text-stone-500">WiFi print</span>
          </div>
          <span className="text-stone-400">→</span>
          {setupMode === 'dual' ? (
            <>
              <div className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2">
                <Printer size={12} className="mx-auto mb-0.5 text-orange-700" />
                Kitchen
                <br />
                <span className="font-mono text-stone-600">{kotPrinterUrl || '192.168.1.101'}</span>
                <br />
                <span className="text-orange-700">KOT</span>
              </div>
              <span className="text-stone-400">+</span>
              <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2">
                <Printer size={12} className="mx-auto mb-0.5 text-green-700" />
                Counter
                <br />
                <span className="font-mono text-stone-600">{billPrinterUrl || '192.168.1.102'}</span>
                <br />
                <span className="text-green-700">Token / Bill</span>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
              <Printer size={12} className="mx-auto mb-0.5 text-amber-800" />
              One printer
              <br />
              <span className="font-mono text-stone-600">{billPrinterUrl || '192.168.1.100'}</span>
              <br />
              <span className="text-amber-800">Token + KOT (cut)</span>
            </div>
          )}
        </div>
      </div>

      {/* Steps */}
      <ol className="space-y-2 text-xs text-stone-700">
        {[
          'Printer power ON → hold WiFi button 3 sec → connect phone to printer hotspot',
          'Open Upwade app / printer self-test page → join office WiFi → note IP (e.g. 192.168.1.101)',
          'Enter IP below (:9100 optional) → Test → slip print avvali',
          'Save settings → Counter lo order test — browser dialog radu if WiFi OK',
        ].map((step, i) => (
          <li key={step} className="flex gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-700 text-2xs font-bold text-white">
              {i + 1}
            </span>
            <span className="pt-0.5 leading-relaxed">{step}</span>
          </li>
        ))}
      </ol>

      {/* IP inputs */}
      <div className="space-y-3 rounded-xl border border-stone-100 bg-white p-3">
        <label className="block">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-700">
              {setupMode === 'dual' ? '① Kitchen printer (KOT)' : 'Printer IP (KOT + token)'}
            </span>
            <StatusDot status={kotTestStatus} />
          </div>
          <div className="mt-1 flex gap-2">
            <input
              placeholder="192.168.1.101:9100"
              className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2.5 text-sm font-mono"
              value={kotPrinterUrl}
              onChange={(e) => onKotUrl(e.target.value)}
            />
            <button
              type="button"
              disabled={!hasKot || kotTesting}
              onClick={onTestKot}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
            >
              <Printer size={14} />
              {kotTesting ? '…' : 'Test KOT'}
            </button>
          </div>
          {setupMode === 'single' && (
            <p className="mt-1 text-2xs text-stone-400">
              Single printer: same IP counter field lo kuda pettandi (below)
            </p>
          )}
        </label>

        <label className="block">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-700">
              {setupMode === 'dual' ? '② Counter printer (Token + Bill)' : 'Same IP (confirm)'}
            </span>
            <StatusDot status={billTestStatus} />
          </div>
          <div className="mt-1 flex gap-2">
            <input
              placeholder={setupMode === 'dual' ? '192.168.1.102:9100' : '192.168.1.100:9100'}
              className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2.5 text-sm font-mono"
              value={billPrinterUrl}
              onChange={(e) => onBillUrl(e.target.value)}
            />
            <button
              type="button"
              disabled={!hasBill || billTesting}
              onClick={onTestBill}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-green-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
            >
              <Printer size={14} />
              {billTesting ? '…' : 'Test Bill'}
            </button>
          </div>
        </label>
      </div>

      {/* What prints when */}
      <div className="rounded-xl bg-stone-50 p-3 text-2xs text-stone-600">
        <p className="font-semibold text-stone-700">Your mode: {printStyle.replace(/_/g, ' ')}</p>
        <ul className="mt-1.5 space-y-1">
          {printStyle === 'TOKEN_BILL_ONLY' && (
            <>
              <li>• Order → Token to counter printer · KOT to kitchen printer</li>
              <li>• Settle → Payment slip to counter printer</li>
            </>
          )}
          {printStyle === 'KOT_AND_BILL' && (
            <>
              <li>• Order → KOT to kitchen (if auto-print ON)</li>
              <li>• Settle → Full bill to counter printer</li>
            </>
          )}
          {printStyle === 'MANUAL_KOT' && (
            <>
              <li>• Order → Customer token to counter printer</li>
              <li>• KOT → Reprint button only</li>
            </>
          )}
        </ul>
      </div>

      {(kotTestStatus === 'ok' || billTestStatus === 'ok') && (
        <p className="flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2 text-xs font-medium text-green-800">
          <CheckCircle2 size={16} /> Printer connected — Save settings, then counter test cheyandi
        </p>
      )}
    </div>
  );
}

export { EXAMPLE_SINGLE, EXAMPLE_DUAL };
