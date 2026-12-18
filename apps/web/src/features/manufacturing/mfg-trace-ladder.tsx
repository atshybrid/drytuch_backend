'use client';

import { MfgCard } from '@/components/manufacturing/manufacturing-ui';

/** How raw → tank lot → FG batch numbers relate (plant traceability). */
export function MfgTraceLadder({ compact }: { compact?: boolean }) {
  const steps = [
    {
      n: '1',
      title: 'Raw / honey can lot',
      code: 'RL-YYYYMM-####',
      note: 'GRN & QC at receiving',
    },
    {
      n: '2',
      title: 'Tank lot (bulk honey)',
      code: 'TL-YYYY-####',
      note: 'Seal tank after pour — same honey, one TL per fill session',
    },
    {
      n: '3',
      title: 'FG production batch',
      code: 'A4H4N3A',
      note: '7-char alpha+digit code (L-D-L-D-L-D-L) — unique per pack; brand/SKU/day in seed',
    },
    {
      n: '4',
      title: 'Packing run',
      code: 'PK-YYYYMM-####',
      note: 'Links tank lot + FG batch + costing',
    },
  ];

  if (compact) {
    return (
      <p className="text-2xs text-stone-600 leading-relaxed">
        <strong>Tank lot (TL)</strong> = sealed honey in tank.{' '}
        <strong>FG batch</strong> = new number each time you pack bottles (per brand/SKU). They are different on purpose.
      </p>
    );
  }

  return (
    <MfgCard padding="sm" className="bg-stone-50 border-stone-200">
      <p className="text-xs font-bold uppercase text-stone-500 mb-3">Lot vs batch — how numbers work</p>
      <ol className="space-y-2.5">
        {steps.map((s) => (
          <li key={s.n} className="flex gap-3 text-sm">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-800 text-2xs font-bold text-white">
              {s.n}
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-stone-900">{s.title}</p>
              <p className="font-mono text-xs text-emerald-800">{s.code}</p>
              <p className="text-2xs text-stone-500">{s.note}</p>
            </div>
          </li>
        ))}
      </ol>
    </MfgCard>
  );
}
