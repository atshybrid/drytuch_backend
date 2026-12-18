'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { getMfgLegalEntityId, isMfgLegalEntityScopeLocked } from '@/lib/mfg-permissions';

export const MFG_FINANCE_ENTITY_VIEW_KEY = 'gumasta_mfg_finance_entity_view';

export function setMfgFinanceEntityView(legalEntityId: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(MFG_FINANCE_ENTITY_VIEW_KEY, legalEntityId);
}

export type MfgLegalEntityRow = {
  id: string;
  legalName: string;
  isPrimary: boolean;
  gstin?: string | null;
};

export function useMfgFinanceLegalEntity() {
  const locked = isMfgLegalEntityScopeLocked();
  const jwtEntity = getMfgLegalEntityId();

  const entitiesQ = useQuery({
    queryKey: ['mfg-legal-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
    staleTime: 120_000,
  });

  const entities = (entitiesQ.data?.legalEntities ?? []) as MfgLegalEntityRow[];
  const primaryId = entities.find((e) => e.isPrimary)?.id ?? entities[0]?.id;

  const [hqEntityId, setHqEntityIdState] = useState(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem(MFG_FINANCE_ENTITY_VIEW_KEY) ?? '';
  });

  useEffect(() => {
    if (locked || !primaryId) return;
    if (!hqEntityId) {
      setHqEntityIdState(primaryId);
      localStorage.setItem(MFG_FINANCE_ENTITY_VIEW_KEY, primaryId);
    }
  }, [locked, primaryId, hqEntityId]);

  const setHqEntityId = useCallback((id: string) => {
    setHqEntityIdState(id);
    if (typeof window !== 'undefined') localStorage.setItem(MFG_FINANCE_ENTITY_VIEW_KEY, id);
  }, []);

  const effectiveEntityId = locked ? jwtEntity : hqEntityId || primaryId || undefined;

  const entityName = useMemo(() => {
    if (!effectiveEntityId) return undefined;
    return entities.find((e) => e.id === effectiveEntityId)?.legalName;
  }, [effectiveEntityId, entities]);

  return {
    entities,
    entitiesLoading: entitiesQ.isLoading,
    effectiveEntityId,
    entityLocked: locked,
    entityName,
    setHqEntityId,
    primaryId,
  };
}
