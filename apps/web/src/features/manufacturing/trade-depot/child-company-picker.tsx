'use client';

import { Building2, ChevronRight } from 'lucide-react';
import { MfgDeskHero } from '@/components/manufacturing/mfg-desk-ui';

type ChildEntity = { id: string; legalName: string; isPrimary?: boolean };

export function ChildCompanyPicker({
  entities,
  onSelect,
}: {
  entities: ChildEntity[];
  onSelect: (legalEntityId: string) => void;
}) {
  const children = entities.filter((e) => !e.isPrimary);

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-6">
      <MfgDeskHero
        badge="Child trading"
        title="Choose your GST company"
        subtitle="Each child company has its own branches, depot stock, factory purchase requests, and branch replenishment."
      />
      {children.length === 0 ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          No child GST companies yet. Add one under Setup → GST companies, then return here.
        </p>
      ) : (
        <ul className="grid gap-2">
          {children.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => onSelect(e.id)}
                className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-4 text-left shadow-sm mfg-transition hover:border-emerald-500 hover:shadow-md"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                  <Building2 size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-stone-900">{e.legalName}</span>
                  <span className="block text-xs text-stone-500 mt-0.5">Open company dashboard</span>
                </span>
                <ChevronRight className="text-stone-400 shrink-0" size={20} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
