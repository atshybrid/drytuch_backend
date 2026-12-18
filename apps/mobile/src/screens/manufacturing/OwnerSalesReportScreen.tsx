import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import {
  SalesReportBillCard,
  SalesReportInvoiceSheet,
  type SalesReportBillRow,
} from '../../components/manufacturing/branch-sales-report-ui';
import { ManagerDashboardScroll } from '../../components/manufacturing/branch-manager-dashboard';
import {
  OwnerSalesReportHeader,
  type OwnerSalesScopeOption,
} from '../../components/manufacturing/owner-sales-report-header';
import type { TreasuryPeriod } from '../../components/manufacturing/treasury-period-picker';
import { loadOwnerSalesReport } from './sales/owner-sales-report-load';
import { normalizeSalesPeriod, salesPeriodForPreset } from './sales/sales-report-period';
import { rollupSalesPaymentMix } from './sales/sales-report-rollup';
import { useSalesReportFetch } from './sales/use-sales-report-fetch';
import { useSalesReportReprint } from '../../hooks/use-sales-report-reprint';
import { OwnerSalesReportListSkeleton } from '../../components/manufacturing/owner-sales-report-skeleton';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';

type LegalEntity = { id: string; legalName: string; isPrimary?: boolean };
type ScopeMode = 'all' | 'company' | 'branch';

export function OwnerSalesReportScreen() {
  const { branches } = useBranch();

  const [entities, setEntities] = useState<LegalEntity[]>([]);
  const [period, setPeriod] = useState<TreasuryPeriod>(() => salesPeriodForPreset('week'));
  const [scopeMode, setScopeMode] = useState<ScopeMode>('all');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [bills, setBills] = useState<SalesReportBillRow[]>([]);
  const [summary, setSummary] = useState({ billCount: 0, grandTotal: 0, taxAmount: 0 });
  const [loadError, setLoadError] = useState<string | null>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [selectedBill, setSelectedBill] = useState<Record<string, unknown> | null>(null);
  const [previewRow, setPreviewRow] = useState<SalesReportBillRow | null>(null);

  useEffect(() => {
    void (async () => {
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
  }, []);

  useEffect(() => {
    if (branches.length) setSelectedBranchId((prev) => prev ?? branches[0].id);
  }, [branches]);

  const scopeLabel = useMemo(() => {
    if (scopeMode === 'company' && selectedCompanyId) {
      const e = entities.find((x) => x.id === selectedCompanyId);
      return e?.legalName ?? 'Child company';
    }
    if (scopeMode === 'branch' && selectedBranchId) {
      const b = branches.find((x) => x.id === selectedBranchId);
      return b?.code ? `${b.name} · ${b.code}` : b?.name ?? 'Branch';
    }
    return 'All companies & branches';
  }, [scopeMode, selectedCompanyId, selectedBranchId, entities, branches]);

  const companyOptions: OwnerSalesScopeOption[] = useMemo(
    () =>
      entities.map((e) => ({
        id: e.id,
        label: e.legalName,
        subtitle: e.isPrimary ? 'Primary company' : 'Child company',
      })),
    [entities],
  );

  const branchOptions: OwnerSalesScopeOption[] = useMemo(() => {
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

  const onPeriodChange = useCallback((p: TreasuryPeriod) => {
    setPeriod(normalizeSalesPeriod(p));
  }, []);

  const load = useCallback(
    async (isStale: () => boolean) => {
      setLoadError(null);
      try {
        const result = await loadOwnerSalesReport({
          period,
          scopeMode,
          selectedCompanyId,
          selectedBranchId,
          branches,
        });
        if (isStale()) return;
        setBills(result.bills);
        setSummary(result.summary);
      } catch (e) {
        if (isStale()) return;
        setBills([]);
        setSummary({ billCount: 0, grandTotal: 0, taxAmount: 0 });
        setLoadError(e instanceof Error ? e.message : 'Could not load sales report');
      }
    },
    [period, scopeMode, selectedCompanyId, selectedBranchId, branches],
  );

  const { loading, refreshing, reload } = useSalesReportFetch(load, [
    period.from,
    period.to,
    scopeMode,
    selectedCompanyId,
    selectedBranchId,
    branches.length,
  ]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bills;
    return bills.filter(
      (b) =>
        b.billNo.toLowerCase().includes(q) ||
        (b.customerName ?? '').toLowerCase().includes(q) ||
        (b.soldByName ?? '').toLowerCase().includes(q) ||
        (b.branchName ?? '').toLowerCase().includes(q),
    );
  }, [bills, search]);

  const displayTotals = useMemo(() => {
    const grandTotal = filtered.reduce((s, b) => s + b.grandTotal, 0);
    const ratio = summary.grandTotal > 0 ? grandTotal / summary.grandTotal : 0;
    return {
      billCount: filtered.length,
      grandTotal,
      taxAmount: Math.round(summary.taxAmount * ratio * 100) / 100,
    };
  }, [filtered, summary]);

  const paymentMix = useMemo(() => {
    const mix = rollupSalesPaymentMix(filtered);
    return { cash: mix.cash, upi: mix.upi, card: mix.card + mix.other };
  }, [filtered]);

  const openBill = useCallback(async (row: SalesReportBillRow) => {
    setSheetOpen(true);
    setSheetLoading(true);
    setPreviewRow(row);
    setSelectedBill(null);
    try {
      const res = await manufacturingApi.getSupplyBill(row.id);
      const data = unwrapData<Record<string, unknown>>(res.data);
      const nested = data.bill as Record<string, unknown> | undefined;
      setSelectedBill(nested ?? (data.id != null ? data : null));
    } catch {
      setSelectedBill(null);
    } finally {
      setSheetLoading(false);
    }
  }, []);

  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    setSelectedBill(null);
    setPreviewRow(null);
  }, []);

  const showSkeleton = (loading || refreshing) && bills.length === 0;
  const metricsLoading = loading || refreshing;

  const isTodayPeriod = useMemo(() => {
    const t = salesPeriodForPreset('today');
    return period.from === t.from && period.to === t.to;
  }, [period]);

  const sheetBranchName =
    previewRow?.branchName ?? branches.find((b) => b.id === previewRow?.retailBranchId)?.name ?? 'Branch';

  const reprintBranchId = useMemo(() => {
    if (selectedBill?.retailBranchId != null) return String(selectedBill.retailBranchId);
    if (previewRow?.retailBranchId) return previewRow.retailBranchId;
    if (selectedBranchId) return selectedBranchId;
    return branches[0]?.id;
  }, [selectedBill, previewRow, selectedBranchId, branches]);

  const { reprint, printing: reprintBusy, printerReady } = useSalesReportReprint(reprintBranchId);

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <ManagerDashboardScroll
        topInset={0}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void reload()} />}
      >
        <OwnerSalesReportHeader
          period={period}
          onPeriodChange={onPeriodChange}
          scopeMode={scopeMode}
          onScopeModeChange={setScopeMode}
          scopeLabel={scopeLabel}
          companyOptions={companyOptions}
          branchOptions={branchOptions}
          selectedCompanyId={selectedCompanyId}
          selectedBranchId={selectedBranchId}
          onSelectCompany={setSelectedCompanyId}
          onSelectBranch={setSelectedBranchId}
          totalSales={displayTotals.grandTotal}
          billCount={displayTotals.billCount}
          taxTotal={displayTotals.taxAmount}
          paymentMix={paymentMix}
          search={search}
          onSearchChange={setSearch}
          metricsLoading={metricsLoading && bills.length === 0}
        />
        {showSkeleton ? (
          <OwnerSalesReportListSkeleton count={5} />
        ) : (
          <>
            <Text
              style={{
                marginHorizontal: spacing.lg,
                marginTop: spacing.lg,
                marginBottom: spacing.sm,
                fontSize: 15,
                fontWeight: '800',
                color: TRADE_DESK.text,
              }}
            >
              Invoices ({filtered.length})
            </Text>
            <View style={{ opacity: refreshing && bills.length > 0 ? 0.55 : 1 }}>
              {filtered.map((item) => (
                <SalesReportBillCard key={item.id} bill={item} onPress={() => void openBill(item)} />
              ))}
            </View>
          </>
        )}
        {loadError ? (
          <Text
            style={{
              textAlign: 'center',
              color: TRADE_DESK.alert,
              paddingHorizontal: spacing.xl,
              paddingTop: spacing.lg,
              fontWeight: '700',
            }}
          >
            {loadError}
          </Text>
        ) : null}
        {!showSkeleton && !filtered.length && !loadError ? (
          <Text
            style={{
              textAlign: 'center',
              color: TRADE_DESK.muted,
              paddingHorizontal: spacing.xl,
              paddingTop: spacing.xxl,
              fontWeight: '600',
            }}
          >
            {search
              ? 'No bills match your search.'
              : isTodayPeriod
                ? `No retail bills today (${period.from}, India time). Use 7 days or Month to see earlier sales.`
                : 'No sales in this period.'}
          </Text>
        ) : null}
      </ManagerDashboardScroll>
      <SalesReportInvoiceSheet
        visible={sheetOpen}
        onClose={closeSheet}
        loading={sheetLoading}
        bill={selectedBill}
        branchName={sheetBranchName}
        previewRow={previewRow}
        onReprint={selectedBill ? () => void reprint(selectedBill) : undefined}
        reprintBusy={reprintBusy}
        printerReady={printerReady}
      />
    </View>
  );
}
