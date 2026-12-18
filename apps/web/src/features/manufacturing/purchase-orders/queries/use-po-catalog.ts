'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import type { SelectOption } from '@/lib/forms/form-types';
import {
  productsForPoCategory,
  resolvePrimaryLegalEntityId,
  warehousesForPoDelivery,
} from '../po-form-calculations';
import type { PoCategory, PoRawProduct } from '../po-form.types';

export function usePoCatalog(poCategory: PoCategory) {
  const vendorsQ = useQuery({ queryKey: ['mfg-vendors'], queryFn: manufacturingApi.vendors });
  const whQ = useQuery({ queryKey: ['mfg-warehouses'], queryFn: manufacturingApi.warehouses });
  const entitiesQ = useQuery({ queryKey: ['mfg-org-entities'], queryFn: manufacturingApi.orgLegalEntities });
  const settingsQ = useQuery({ queryKey: ['mfg-settings'], queryFn: manufacturingApi.settings });
  const rawQ = useQuery({
    queryKey: ['mfg-products-raw'],
    queryFn: () => manufacturingApi.products({ kind: 'RAW_MATERIAL' }),
  });

  const vendors = vendorsQ.data?.vendors ?? [];
  const warehouses = whQ.data?.warehouses ?? [];
  const primaryLegalEntityId = useMemo(() => {
    const entities = entitiesQ.data?.legalEntities ?? [];
    const settingsEntityId =
      (settingsQ.data as { settings?: { legalEntityId?: string | null } })?.settings
        ?.legalEntityId ?? null;
    return resolvePrimaryLegalEntityId(entities, settingsEntityId);
  }, [entitiesQ.data, settingsQ.data]);
  const deliveryWarehouses = useMemo(
    () => warehousesForPoDelivery(warehouses, poCategory, primaryLegalEntityId),
    [warehouses, poCategory, primaryLegalEntityId],
  );
  const allRawProducts = (rawQ.data?.products ?? []) as PoRawProduct[];

  const eligibleProducts = useMemo(
    () => productsForPoCategory(allRawProducts, poCategory),
    [allRawProducts, poCategory],
  );

  const vendorOptions: SelectOption[] = useMemo(
    () =>
      vendors.map((v) => ({
        value: v.id,
        label: v.displayName,
        description: v.gstin ?? undefined,
      })),
    [vendors],
  );

  const warehouseOptions: SelectOption[] = useMemo(
    () => deliveryWarehouses.map((w) => ({ value: w.id, label: w.name })),
    [deliveryWarehouses],
  );

  const productOptions: SelectOption[] = useMemo(
    () =>
      eligibleProducts.map((p) => ({
        value: p.defaultVariantId!,
        label: p.name,
        description: p.honeyVariety ? `${p.honeyVariety}` : p.primaryUom ?? undefined,
      })),
    [eligibleProducts],
  );

  return {
    vendors,
    warehouses: deliveryWarehouses,
    eligibleProducts,
    vendorOptions,
    warehouseOptions,
    productOptions,
    isLoading:
      vendorsQ.isLoading ||
      whQ.isLoading ||
      entitiesQ.isLoading ||
      settingsQ.isLoading ||
      rawQ.isLoading,
    isError:
      vendorsQ.isError || whQ.isError || entitiesQ.isError || settingsQ.isError || rawQ.isError,
  };
}
