import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import {
  ItemSalesBrandSheet,
  ItemSalesBrandSummary,
  ItemSalesFilterBar,
  ItemSalesPeriodSheet,
  ItemSalesRowCard,
  ItemSalesScopeSheet,
} from '../../components/manufacturing/branch-item-sales-ui';
import { ManagerDashboardScroll } from '../../components/manufacturing/branch-manager-dashboard';
import { normalizeSalesPeriod, salesPeriodForPreset } from './sales/sales-report-period';
import type { TreasuryPeriod } from '../../components/manufacturing/treasury-period-picker';
import { loadItemSalesReport, type ItemSalesScopeMode } from './sales/item-sales-load';
import type { BrandSalesRow, ItemSalesRow } from './sales/item-sales-rollup';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';

type LegalEntity = { id: string; legalName: string; isPrimary?: boolean };

export function BranchItemSalesScreen() {
  const { branch, branches } = useBranch();
  const multiOutlet = branches.length > 1;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [period, setPeriod] = useState<TreasuryPeriod>(() => salesPeriodForPreset('month'));
  const [items, setItems] = useState<ItemSalesRow[]>([]);
  const [brands, setBrands] = useState<BrandSalesRow[]>([]);
  const [branchCount, setBranchCount] = useState(0);
  const [brandKey, setBrandKey] = useState<string | null>(null);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [brandOpen, setBrandOpen] = useState(false);
  const [scopeOpen, setScopeOpen] = useState(false);

  const [entities, setEntities] = useState<LegalEntity[]>([]);
  const [scopeMode, setScopeMode] = useState<ItemSalesScopeMode>(() => (multiOutlet ? 'all' : 'branch'));
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);

  useEffect(() => {
    if (branches.length) {
      setSelectedBranchId((prev) => prev ?? branch?.id ?? branches[0].id);
    }
  }, [branches, branch?.id]);

  useEffect(() => {
    void (async () => {
      if (!multiOutlet) return;
      try {
        const res = await manufacturingApi.listLegalEntities();
        const data = unwrapData<{ entities?: LegalEntity[]; legalEntities?: LegalEntity[] }>(res.data);
        const list = data.entities ?? data.legalEntities ?? [];
        setEntities(list);
        if (list.length) setSelectedCompanyId((prev) => prev ?? list[0].id);
      } catch {
        setEntities([]);
      }
    })();
  }, [multiOutlet]);

  const scopeLabel = useMemo(() => {
    if (!multiOutlet) {
      const b = branch ?? branches[0];
      return b?.code ? `${b.name} · ${b.code}` : b?.name ?? 'Branch';
    }
    if (scopeMode === 'company' && selectedCompanyId) {
      const e = entities.find((x) => x.id === selectedCompanyId);
      return e?.legalName ?? 'Child company';
    }
    if (scopeMode === 'branch' && selectedBranchId) {
      const b = branches.find((x) => x.id === selectedBranchId);
      return b?.code ? `${b.name} · ${b.code}` : b?.name ?? 'Branch';
    }
    return 'All companies & branches';
  }, [multiOutlet, scopeMode, selectedCompanyId, selectedBranchId, entities, branches, branch]);

  const companyOptions = useMemo(
    () =>
      entities.map((e) => ({
        id: e.id,
        label: e.legalName,
        subtitle: e.isPrimary ? 'Primary company' : 'Child company',
      })),
    [entities],
  );

  const branchOptions = useMemo(() => {
    let list = branches;
    if (scopeMode === 'company' && selectedCompanyId) {
      list = branches.filter((b) => b.legalEntityId === selectedCompanyId);
    }
    return list.map((b) => ({
      id: b.id,
      label: b.name,
      subtitle: b.code || b.city || undefined,
    }));
  }, [branches, scopeMode, selectedCompanyId]);

  const load = useCallback(
    async (soft = false) => {
      if (!branches.length) return;
      if (soft) setRefreshing(true);
      else setLoading(true);
      try {
        const effectiveScope: ItemSalesScopeMode = multiOutlet ? scopeMode : 'branch';
        const branchId =
          effectiveScope === 'branch'
            ? selectedBranchId ?? branch?.id ?? branches[0].id
            : selectedBranchId;
        const result = await loadItemSalesReport({
          period,
          scopeMode: effectiveScope,
          selectedCompanyId,
          selectedBranchId: branchId,
          branches,
        });
        setItems(result.items);
        setBrands(result.brands);
        setBranchCount(result.branchCount);
      } catch {
        setItems([]);
        setBrands([]);
        setBranchCount(0);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      branches,
      branch?.id,
      period.from,
      period.to,
      scopeMode,
      selectedCompanyId,
      selectedBranchId,
      multiOutlet,
    ],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const filteredItems = useMemo(() => {
    if (!brandKey) return items;
    return items.filter((i) => (i.brandName || 'Unbranded') === brandKey);
  }, [items, brandKey]);

  const brandLabel = brandKey ?? 'All brands';
  const totalSales = useMemo(
    () => filteredItems.reduce((s, i) => s + i.amount, 0),
    [filteredItems],
  );

  const heroSub = useMemo(() => {
    const sku = `${filteredItems.length} SKU`;
    if (multiOutlet && scopeMode === 'all') {
      return `${sku} · ${branchCount} branch${branchCount === 1 ? '' : 'es'}`;
    }
    return `${sku} · ${scopeLabel}`;
  }, [filteredItems.length, multiOutlet, scopeMode, branchCount, scopeLabel]);

  if (loading && !items.length) {
    return <LoadingState message="Loading item sales…" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <ManagerDashboardScroll
        topInset={0}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
      >
        <View
          style={{
            marginHorizontal: spacing.lg,
            marginTop: spacing.md,
            marginBottom: spacing.sm,
            backgroundColor: TRADE_DESK.forest,
            borderRadius: 16,
            padding: spacing.lg,
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.75)' }}>ITEM-WISE</Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: '#fff', marginTop: 4 }}>{formatInr(totalSales)}</Text>
          <Text style={{ fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: 4 }}>{heroSub}</Text>
        </View>

        <ItemSalesFilterBar
          period={period}
          brandLabel={brandLabel}
          scopeLabel={scopeLabel}
          showScope={multiOutlet}
          onOpenPeriod={() => setPeriodOpen(true)}
          onOpenBrand={() => setBrandOpen(true)}
          onOpenScope={() => setScopeOpen(true)}
        />

        <ItemSalesBrandSummary brands={brands} selectedBrandKey={brandKey} onSelectBrand={setBrandKey} />

        <Text
          style={{
            marginHorizontal: spacing.lg,
            marginBottom: spacing.sm,
            fontSize: 15,
            fontWeight: '800',
            color: TRADE_DESK.text,
          }}
        >
          Products ({filteredItems.length})
        </Text>

        {!filteredItems.length ? (
          <Text style={{ textAlign: 'center', color: TRADE_DESK.muted, padding: spacing.xl, fontWeight: '600' }}>
            No sales in this period{brandKey ? ' for this brand' : ''}.
          </Text>
        ) : (
          filteredItems.map((row) => <ItemSalesRowCard key={row.variantId} row={row} />)
        )}
      </ManagerDashboardScroll>

      <ItemSalesPeriodSheet
        visible={periodOpen}
        period={period}
        onClose={() => setPeriodOpen(false)}
        onChange={(p) => setPeriod(normalizeSalesPeriod(p))}
      />
      <ItemSalesBrandSheet
        visible={brandOpen}
        brands={brands}
        selectedBrandKey={brandKey}
        onClose={() => setBrandOpen(false)}
        onSelect={setBrandKey}
      />
      <ItemSalesScopeSheet
        visible={scopeOpen}
        scopeMode={scopeMode}
        onScopeModeChange={setScopeMode}
        companyOptions={companyOptions}
        branchOptions={branchOptions}
        selectedCompanyId={selectedCompanyId}
        selectedBranchId={selectedBranchId}
        onSelectCompany={setSelectedCompanyId}
        onSelectBranch={setSelectedBranchId}
        onClose={() => setScopeOpen(false)}
      />
    </View>
  );
}
