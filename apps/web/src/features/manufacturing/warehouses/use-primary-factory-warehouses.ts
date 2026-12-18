'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  resolvePrimaryLegalEntityId,
  warehousesForPoDelivery,
  type PoWarehouseOption,
} from '../purchase-orders/po-form-calculations';

/** Factory godowns on the primary GST company — plant PO, tanks, QC, packing inward, etc. */
export function usePrimaryFactoryWarehouses() {
  const whQ = useQuery({ queryKey: ['mfg-warehouses'], queryFn: manufacturingApi.warehouses });
  const entitiesQ = useQuery({ queryKey: ['mfg-org-entities'], queryFn: manufacturingApi.orgLegalEntities });
  const settingsQ = useQuery({ queryKey: ['mfg-settings'], queryFn: manufacturingApi.settings });

  const warehouses = useMemo(() => {
    const all = (whQ.data?.warehouses ?? []) as PoWarehouseOption[];
    const entities = entitiesQ.data?.legalEntities ?? [];
    const settingsEntityId =
      (settingsQ.data as { settings?: { legalEntityId?: string | null } })?.settings?.legalEntityId ??
      null;
    const primaryId = resolvePrimaryLegalEntityId(entities, settingsEntityId);
    return warehousesForPoDelivery(all, 'HONEY_PROCUREMENT', primaryId);
  }, [whQ.data, entitiesQ.data, settingsQ.data]);

  return {
    warehouses,
    isLoading: whQ.isLoading || entitiesQ.isLoading || settingsQ.isLoading,
  };
}
