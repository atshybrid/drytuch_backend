'use client';

import { useMfgFinanceLegalEntity } from '@/features/manufacturing/legal-entity/use-mfg-finance-legal-entity';
import { MfgCard, MfgField, MfgSelect } from '@/components/manufacturing/manufacturing-ui';

type Props = {
  hint?: string;
};

export function MfgLegalEntityScopeBar({ hint }: Props) {
  const { entities, effectiveEntityId, entityLocked, entityName, setHqEntityId, entitiesLoading } =
    useMfgFinanceLegalEntity();

  if (entitiesLoading && !entityLocked) {
    return null;
  }

  if (entityLocked && entityName) {
    return (
      <MfgCard padding="sm" className="border-emerald-200 bg-emerald-50/60">
        <p className="text-sm text-stone-800">
          <span className="font-semibold">GST company:</span> {entityName}
          {hint ? <span className="block text-xs text-stone-600 mt-1">{hint}</span> : null}
        </p>
      </MfgCard>
    );
  }

  if (!entities.length) return null;

  return (
    <MfgCard padding="sm" className="border-stone-200">
      <div className="flex flex-wrap items-end gap-3">
        <MfgField label="GST company (books scope)" className="min-w-[240px] flex-1">
          <MfgSelect
            value={effectiveEntityId ?? ''}
            onChange={(e) => setHqEntityId(e.target.value)}
            className="text-sm"
          >
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                {e.legalName}
                {e.isPrimary ? ' (plant)' : ''}
                {e.gstin ? ` · ${e.gstin}` : ''}
              </option>
            ))}
          </MfgSelect>
        </MfgField>
        {hint ? <p className="text-xs text-stone-600 pb-2">{hint}</p> : null}
      </div>
    </MfgCard>
  );
}

export { useMfgFinanceLegalEntity };
