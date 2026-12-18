'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';

export type SetupWizardStep = {
  id: string;
  order: number;
  title: string;
  description: string;
  href: string;
  done: boolean;
  optional?: boolean;
};

export function useSetupWizardStatus() {
  const settingsQ = useQuery({ queryKey: ['mfg-settings'], queryFn: manufacturingApi.settings });
  const entitiesQ = useQuery({ queryKey: ['mfg-org-entities'], queryFn: manufacturingApi.orgLegalEntities });
  const brandsQ = useQuery({ queryKey: ['mfg-org-brands'], queryFn: () => manufacturingApi.orgBrands() });
  const branchesQ = useQuery({ queryKey: ['mfg-org-branches'], queryFn: manufacturingApi.orgBranches });
  const warehousesQ = useQuery({ queryKey: ['mfg-warehouses'], queryFn: manufacturingApi.warehouses });
  const productsQ = useQuery({ queryKey: ['mfg-products-all'], queryFn: () => manufacturingApi.products() });
  const fgQ = useQuery({ queryKey: ['mfg-products-fg'], queryFn: () => manufacturingApi.products({ kind: 'FINISHED_GOOD' }) });
  const rawQ = useQuery({
    queryKey: ['mfg-products-raw'],
    queryFn: () => manufacturingApi.products({ kind: 'RAW_MATERIAL' }),
  });
  const bomsQ = useQuery({ queryKey: ['mfg-boms'], queryFn: manufacturingApi.boms });
  const vendorsQ = useQuery({
    queryKey: ['mfg-partners-vendors'],
    queryFn: () => manufacturingApi.partners({ group: 'suppliers', activeOnly: true }),
  });
  const customersQ = useQuery({
    queryKey: ['mfg-partners-customers'],
    queryFn: () => manufacturingApi.partners({ group: 'customers', activeOnly: true }),
  });
  const retailQ = useQuery({
    queryKey: ['mfg-retail-branches'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const dashboardQ = useQuery({ queryKey: ['mfg-dashboard'], queryFn: manufacturingApi.dashboard });

  const steps = useMemo((): SetupWizardStep[] => {
    const settings = (settingsQ.data?.settings ?? {}) as Record<string, unknown>;
    const entities = (entitiesQ.data?.legalEntities ?? []) as Array<{ id: string; isPrimary?: boolean }>;
    const brands = (brandsQ.data?.brands ?? []) as Array<{ legalEntityId?: string | null }>;
    const orgBranches = (branchesQ.data?.branches ?? []) as Array<{ legalEntityId?: string | null }>;
    const warehouses = (warehousesQ.data?.warehouses ?? []) as unknown[];
    const allProducts = (productsQ.data?.products ?? []) as unknown[];
    const fgProducts = (fgQ.data?.products ?? []) as unknown[];
    const rawProducts = (rawQ.data?.products ?? []) as unknown[];
    const boms = (bomsQ.data?.boms ?? []) as unknown[];
    const vendors = (vendorsQ.data?.partners ?? []) as unknown[];
    const customers = (customersQ.data?.partners ?? []) as unknown[];
    const retailBranches = (retailQ.data?.branches ?? []) as unknown[];
    const stats = (dashboardQ.data?.stats ?? {}) as Record<string, number>;

    const companyDone = Boolean(
      String(settings.businessName ?? settings.legalName ?? '').trim() &&
        String(settings.gstin ?? '').trim().length >= 15,
    );
    const orgDone =
      entities.length > 0 && orgBranches.some((b) => Boolean(b.legalEntityId));
    const childEntities = entities.filter((e) => !e.isPrimary);
    const brandsDone =
      brands.length > 0 &&
      childEntities.every((e) => brands.some((b) => b.legalEntityId === e.id));
    const warehousesDone = warehouses.length > 0;
    const productsDone = fgProducts.length > 0 && rawProducts.length > 0;
    const bomsDone = boms.length > 0;
    const partnersDone = vendors.length > 0 && customers.length > 0;
    const retailDone = retailBranches.length > 0;
    const opsStarted =
      (stats.approvedPos ?? 0) > 0 ||
      (stats.draftGrns ?? 0) > 0 ||
      (stats.workOrdersCompleted ?? 0) > 0 ||
      allProducts.length > 0;

    return [
      {
        id: 'company',
        order: 1,
        title: 'Company profile & GST',
        description: 'Business name, GSTIN, address — your main invoice identity.',
        href: '/manufacturing/setup',
        done: companyDone,
      },
      {
        id: 'org',
        order: 2,
        title: 'Group structure',
        description: 'Legal entities (state GST), business units, map Main Plant to entity.',
        href: '/manufacturing/setup/org',
        done: orgDone,
      },
      {
        id: 'brands',
        order: 3,
        title: 'Brands per child company',
        description:
          'Each child GST unit needs at least one brand — branch stock requests and IC purchases use only those SKUs.',
        href: '/manufacturing/setup/org#brands',
        done: brandsDone,
      },
      {
        id: 'warehouses',
        order: 4,
        title: 'Warehouses',
        description: 'Factory & branch stock locations — link each to a legal entity.',
        href: '/manufacturing/warehouses',
        done: warehousesDone,
      },
      {
        id: 'products',
        order: 5,
        title: 'Products catalog',
        description: 'At least one raw material and one finished good (with brand).',
        href: '/manufacturing/products',
        done: productsDone,
      },
      {
        id: 'bom',
        order: 6,
        title: 'BOM recipe',
        description: 'How raw honey + packaging becomes a finished bottle.',
        href: '/manufacturing/boms',
        done: bomsDone,
      },
      {
        id: 'partners',
        order: 7,
        title: 'Vendors & customers',
        description: 'Suppliers for PO and buyers for HQ / B2B sales.',
        href: '/manufacturing/partners',
        done: partnersDone,
      },
      {
        id: 'retail',
        order: 8,
        title: 'Retail branch (outlet)',
        description: 'Counter sales desk — link identity branch + warehouse.',
        href: '/manufacturing/branches/new',
        done: retailDone,
      },
      {
        id: 'invoice',
        order: 9,
        title: 'Group print templates',
        description: 'Default A5 layout, footers, stamp & bank — same for all legal entities.',
        href: '/manufacturing/settings/invoice',
        done: Boolean(settings.invoicePrefix ?? settings.bankName),
        optional: true,
      },
      {
        id: 'finance',
        order: 10,
        title: 'Finance schemes',
        description: 'Cash discount, interest slabs, credit-note rules (optional).',
        href: '/manufacturing/settings/finance',
        done: false,
        optional: true,
      },
      {
        id: 'operations',
        order: 11,
        title: 'Run first production cycle',
        description: 'PO → receive → QC → tank → pack — follow the guided flow.',
        href: '/manufacturing/operations',
        done: opsStarted && (stats.workOrdersCompleted ?? 0) > 0,
      },
    ];
  }, [
    settingsQ.data,
    entitiesQ.data,
    brandsQ.data,
    branchesQ.data,
    warehousesQ.data,
    productsQ.data,
    fgQ.data,
    rawQ.data,
    bomsQ.data,
    vendorsQ.data,
    customersQ.data,
    retailQ.data,
    dashboardQ.data,
  ]);

  const requiredSteps = steps.filter((s) => !s.optional);
  const completedRequired = requiredSteps.filter((s) => s.done).length;
  const isLoading =
    settingsQ.isLoading ||
    entitiesQ.isLoading ||
    warehousesQ.isLoading ||
    productsQ.isLoading;

  return {
    steps,
    completedRequired,
    totalRequired: requiredSteps.length,
    allRequiredDone: completedRequired === requiredSteps.length,
    isLoading,
    refetch: () => {
      void settingsQ.refetch();
      void entitiesQ.refetch();
      void brandsQ.refetch();
      void branchesQ.refetch();
      void warehousesQ.refetch();
      void productsQ.refetch();
      void fgQ.refetch();
      void rawQ.refetch();
      void bomsQ.refetch();
      void vendorsQ.refetch();
      void customersQ.refetch();
      void retailQ.refetch();
      void dashboardQ.refetch();
    },
  };
}
