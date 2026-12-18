'use client';

import type { MaterialLine, ProductionWizardStep } from './production-types';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgGuidedPanel,
  MfgInput,
  MfgProgressBar,
  MfgSelect,
  MfgStatusChip,
} from '@/components/manufacturing/manufacturing-ui';
import { CheckCircle2, AlertTriangle, Package, Droplets } from 'lucide-react';
import { cn } from '@/lib/utils';

export function MaterialLinesTable({
  lines,
  title,
  icon,
  showReserved,
}: {
  lines: MaterialLine[];
  title: string;
  icon: 'honey' | 'pack';
  showReserved?: boolean;
}) {
  const Icon = icon === 'honey' ? Droplets : Package;
  return (
    <MfgCard className="overflow-hidden">
      <div className="flex items-center gap-2 border-b border-stone-100 pb-3 mb-3">
        <Icon size={18} className="text-amber-800" />
        <h3 className="font-bold text-stone-900">{title}</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-2xs uppercase tracking-wide text-stone-500">
              <th scope="col" className="pb-2 pr-3">Material</th>
              <th scope="col" className="pb-2 pr-3">Per unit</th>
              <th scope="col" className="pb-2 pr-3">Need</th>
              <th scope="col" className="pb-2 pr-3">Available</th>
              {showReserved ? <th scope="col" className="pb-2 pr-3">Reserved</th> : null}
              <th scope="col" className="pb-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {lines.map((line) => (
              <tr key={line.componentProductId}>
                <td className="py-2.5 pr-3">
                  <p className="font-medium text-stone-900">{line.name}</p>
                  <p className="text-2xs text-stone-400 font-mono">{line.code}</p>
                </td>
                <td className="py-2.5 pr-3 font-mono text-stone-600">{line.qtyPerUnit}</td>
                <td className="py-2.5 pr-3 font-mono font-semibold text-amber-900">
                  {line.requiredQty}
                </td>
                <td className="py-2.5 pr-3 font-mono">{line.availableQty}</td>
                {showReserved ? (
                  <td className="py-2.5 pr-3 font-mono text-indigo-800">{line.reservedQty}</td>
                ) : null}
                <td className="py-2.5">
                  {line.sufficient ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 text-xs font-semibold">
                      <CheckCircle2 size={14} /> OK
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-red-700 text-xs font-semibold">
                      <AlertTriangle size={14} /> Short {line.shortfall}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {lines.some((l) => l.lots.length > 0) ? (
        <div className="mt-3 border-t border-stone-100 pt-3">
          <p className="text-2xs font-bold uppercase text-stone-400 mb-2">FIFO lots (available)</p>
          <ul className="space-y-1 text-xs text-stone-600">
            {lines.flatMap((l) =>
              l.lots.map((lot) => (
                <li key={`${l.code}-${lot.lotNo}`}>
                  <span className="font-mono text-amber-800">{lot.lotNo}</span>
                  {' · '}
                  {l.name}: <span className="font-mono">{lot.quantityRemaining}</span>
                </li>
              )),
            )}
          </ul>
        </div>
      ) : null}
      {showReserved && lines.some((l) => l.reservations.length > 0) ? (
        <div className="mt-3 border-t border-stone-100 pt-3">
          <p className="text-2xs font-bold uppercase text-stone-400 mb-2">Allocated for this order</p>
          <ul className="space-y-1 text-xs">
            {lines.flatMap((l) =>
              l.reservations.map((r) => (
                <li key={`${l.code}-${r.lotNo}`}>
                  {l.name}: <span className="font-mono">{r.quantity}</span> from{' '}
                  <span className="font-mono text-indigo-700">{r.lotNo}</span>
                </li>
              )),
            )}
          </ul>
        </div>
      ) : null}
    </MfgCard>
  );
}

export const WIZARD_STEPS: Array<{ id: ProductionWizardStep; label: string; hint: string }> = [
  { id: 'output', label: 'Output qty', hint: 'Which FG & how many jars?' },
  { id: 'honey', label: 'Bulk honey', hint: 'Process raw — honey consumed' },
  { id: 'packaging', label: 'Packaging', hint: 'Bottle · label · cap' },
  { id: 'reserve', label: 'Reserve stock', hint: 'Lock lots (FIFO)' },
  { id: 'run', label: 'Run line', hint: 'Start shop floor' },
  { id: 'finish', label: 'Finish output', hint: 'Actual qty produced' },
];

export function WizardStepRail({
  current,
  maxReachable,
}: {
  current: ProductionWizardStep;
  maxReachable: ProductionWizardStep;
}) {
  const order = WIZARD_STEPS.map((s) => s.id);
  const curIdx = order.indexOf(current);
  const maxIdx = order.indexOf(maxReachable);

  return (
    <div className="flex flex-wrap gap-2">
      {WIZARD_STEPS.map((step, i) => {
        const done = i < curIdx;
        const active = step.id === current;
        const reachable = i <= maxIdx;
        return (
          <div
            key={step.id}
            className={cn(
              'rounded-xl border px-3 py-2 min-w-[7rem]',
              active
                ? 'border-amber-600 bg-amber-50 ring-1 ring-amber-600/30'
                : done
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : reachable
                    ? 'border-stone-200 bg-white'
                    : 'border-stone-100 bg-stone-50 opacity-60',
            )}
          >
            <p className="text-2xs font-bold uppercase text-stone-400">Step {i + 1}</p>
            <p className="text-sm font-semibold text-stone-900">{step.label}</p>
            <p className="text-2xs text-stone-500 line-clamp-1">{step.hint}</p>
          </div>
        );
      })}
    </div>
  );
}

export function OutputQtyPanel({
  finishedProductName,
  qtyPlanned,
  qtyProduced,
  onQtyChange,
  onConfirm,
  confirmLabel,
  disabled,
}: {
  finishedProductName: string;
  qtyPlanned: number;
  qtyProduced: string;
  onQtyChange: (v: string) => void;
  onConfirm: () => void;
  confirmLabel: string;
  disabled?: boolean;
}) {
  const planned = Number(qtyPlanned);
  const actual = Number(qtyProduced);
  const yieldPct = planned > 0 ? Math.round((actual / planned) * 100) : 0;

  return (
    <MfgGuidedPanel
      step={6}
      title="Finished goods output"
      description={`How many units of ${finishedProductName} did you actually pack? Remaining raw is calculated from BOM consumption.`}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <MfgField label="Planned output" hint="From step 1">
          <p className="text-2xl font-bold font-mono text-stone-800">{qtyPlanned}</p>
        </MfgField>
        <MfgField label="Actual output (jars / pcs)">
          <MfgInput
            type="number"
            min={1}
            value={qtyProduced}
            onChange={(e) => onQtyChange(e.target.value)}
          />
        </MfgField>
      </div>
      {planned > 0 ? (
        <MfgProgressBar pct={Math.min(100, yieldPct)} label={`Yield vs plan (${yieldPct}%)`} className="mt-4" />
      ) : null}
      <MfgBtn size="lg" className="mt-4" onClick={onConfirm} disabled={disabled}>
        <CheckCircle2 size={18} /> {confirmLabel}
      </MfgBtn>
    </MfgGuidedPanel>
  );
}
