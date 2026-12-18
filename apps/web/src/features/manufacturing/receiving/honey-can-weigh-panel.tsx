'use client';

import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { MfgBtn, MfgField, MfgInput } from '@/components/manufacturing/manufacturing-ui';
import { MfgMobileActionBar } from '@/components/manufacturing/mfg-mobile';
import {
  calcNet,
  canAutoNet,
  effectiveNetKg,
  netVsPoVariance,
  suggestGrossKg,
} from './receiving.utils';
import type { HoneyCanDraft } from './receiving.types';

type Props = {
  currentCan: HoneyCanDraft;
  currentCanIdx: number;
  totalCans: number;
  weighedCount: number;
  sessionTareKg: string;
  onSessionTareChange: (tare: string) => void;
  onUpdate: (patch: Partial<HoneyCanDraft>) => void;
  onConfirm: () => void;
  onPrev: () => void;
  onNext: () => void;
  onApplyTareToAllPending: () => void;
  formatMoney: (n: number) => string;
};

export function HoneyCanWeighPanel({
  currentCan,
  currentCanIdx,
  totalCans,
  weighedCount,
  sessionTareKg,
  onSessionTareChange,
  onUpdate,
  onConfirm,
  onPrev,
  onNext,
  onApplyTareToAllPending,
  formatMoney,
}: Props) {
  const net = effectiveNetKg(currentCan);
  const autoNet = canAutoNet(currentCan.grossWeightKg, currentCan.tareWeightKg);
  const suggestedGross = suggestGrossKg(currentCan.poEstKg, currentCan.tareWeightKg || sessionTareKg);
  const variance = netVsPoVariance(net, currentCan.poEstKg);
  const valid = net > 0 && Number(currentCan.ratePerKg) >= 0;

  useEffect(() => {
    document.getElementById('honey-weigh-gross')?.focus();
  }, [currentCan.key]);

  const handleTareChange = (value: string) => {
    onUpdate({ tareWeightKg: value });
    if (value.trim()) onSessionTareChange(value);
  };

  const focusNext = (field: 'gross' | 'tare') => {
    if (field === 'gross') document.getElementById('honey-weigh-tare')?.focus();
    else if (valid) onConfirm();
  };

  return (
    <>
      <div className="rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50/80 to-white px-3 py-2.5 text-xs text-emerald-900 leading-relaxed">
        <p className="font-semibold mb-1 flex items-center gap-1.5">
          <Sparkles size={14} className="text-emerald-600" />
          Smart weighment
        </p>
        <p>
          Enter <strong>gross</strong> then <strong>tare</strong> — <strong>net</strong> fills automatically. Same empty can?
          Tare carries to the next can. Use quick fills below.
        </p>
      </div>

      {(sessionTareKg || suggestedGross) && (
        <div className="flex flex-wrap gap-2">
          {sessionTareKg && !currentCan.tareWeightKg ? (
            <button
              type="button"
              className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
              onClick={() => handleTareChange(sessionTareKg)}
            >
              Use last tare · {sessionTareKg} kg
            </button>
          ) : null}
          {suggestedGross && !currentCan.grossWeightKg ? (
            <button
              type="button"
              className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              onClick={() => onUpdate({ grossWeightKg: suggestedGross })}
            >
              Fill gross ≈ {suggestedGross} kg (PO {currentCan.poEstKg} + tare)
            </button>
          ) : null}
          {sessionTareKg ? (
            <button
              type="button"
              className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
              onClick={onApplyTareToAllPending}
            >
              Apply tare {sessionTareKg} kg to all pending cans
            </button>
          ) : null}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MfgField label="Gross kg (can + honey)">
          <MfgInput
            id="honey-weigh-gross"
            type="number"
            step="0.01"
            inputMode="decimal"
            placeholder="e.g. 32.5"
            value={currentCan.grossWeightKg}
            onChange={(e) => onUpdate({ grossWeightKg: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                focusNext('gross');
              }
            }}
            className="text-lg font-semibold tabular-nums"
          />
        </MfgField>
        <MfgField label="Tare kg (empty can)">
          <MfgInput
            id="honey-weigh-tare"
            type="number"
            step="0.01"
            inputMode="decimal"
            placeholder="e.g. 2.5"
            value={currentCan.tareWeightKg}
            onChange={(e) => handleTareChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                focusNext('tare');
              }
            }}
            className="text-lg font-semibold tabular-nums"
          />
        </MfgField>
        <MfgField label="Net honey kg">
          <div className="relative">
            <MfgInput
              type="number"
              step="0.001"
              readOnly={autoNet}
              className={`text-lg font-bold tabular-nums ${
                autoNet ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900' : ''
              }`}
              placeholder="gross − tare"
              value={autoNet ? calcNet(currentCan.grossWeightKg, currentCan.tareWeightKg) : currentCan.netWeightKg}
              onChange={(e) => onUpdate({ netWeightKg: e.target.value })}
            />
            {variance ? (
              <span
                className={`absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-2xs font-bold ${
                  variance.tone === 'ok'
                    ? 'bg-emerald-100 text-emerald-800'
                    : variance.tone === 'warn'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-red-100 text-red-800'
                }`}
              >
                {variance.deltaKg >= 0 ? '+' : ''}
                {variance.deltaKg} kg ({variance.pct >= 0 ? '+' : ''}
                {variance.pct}%)
              </span>
            ) : null}
          </div>
          <p className="text-2xs text-stone-400 mt-0.5">PO target {currentCan.poEstKg} kg/can</p>
        </MfgField>
        <MfgField label="Rate ₹/kg">
          <MfgInput
            type="number"
            step="0.01"
            value={currentCan.ratePerKg}
            onChange={(e) => onUpdate({ ratePerKg: e.target.value })}
            className="tabular-nums"
          />
        </MfgField>
      </div>

      {net > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3">
          <div>
            <p className="text-xs text-stone-500">Can amount (live)</p>
            <p className="text-2xl font-bold text-emerald-900 tabular-nums">
              {formatMoney(net * Number(currentCan.ratePerKg || 0))}
            </p>
            <p className="text-2xs text-stone-500">
              {net} kg × ₹{currentCan.ratePerKg}
              {autoNet ? (
                <span className="text-emerald-700">
                  {' '}
                  · {currentCan.grossWeightKg} − {currentCan.tareWeightKg}
                </span>
              ) : null}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-stone-500">Can {currentCanIdx + 1}/{totalCans}</p>
            <p className="text-sm font-semibold text-stone-700">{weighedCount} weighed</p>
            <p className="font-mono text-sm font-bold tracking-wider text-emerald-900 mt-1">
              {currentCan.previewBarcode}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2 hidden lg:flex">
        <MfgBtn variant="secondary" onClick={onPrev} disabled={currentCanIdx === 0}>
          <ChevronLeft size={16} /> Previous
        </MfgBtn>
        <MfgBtn onClick={onConfirm} disabled={!valid}>
          Generate sticker & print
        </MfgBtn>
        {currentCan.weighed ? (
          <MfgBtn variant="secondary" onClick={onNext}>
            Next can <ChevronRight size={16} />
          </MfgBtn>
        ) : null}
      </div>
      <MfgMobileActionBar>
        <MfgBtn variant="secondary" className="shrink-0" onClick={onPrev} disabled={currentCanIdx === 0}>
          <ChevronLeft size={16} />
        </MfgBtn>
        <MfgBtn className="flex-1" onClick={onConfirm} disabled={!valid}>
          Sticker & print
        </MfgBtn>
        {currentCan.weighed ? (
          <MfgBtn variant="secondary" className="shrink-0" onClick={onNext}>
            <ChevronRight size={16} />
          </MfgBtn>
        ) : null}
      </MfgMobileActionBar>
    </>
  );
}
