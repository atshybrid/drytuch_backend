import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { getUserPermissions, mfgBillerSalesMineOnly } from '../../lib/branch-permissions';
import { todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import {
  SalesReportAppBar,
  SalesReportBillerFilter,
  SalesReportBillCard,
  SalesReportInvoiceSheet,
  SalesReportPeriodTabs,
  SalesReportSummaryHero,
  salesPeriodForPreset,
  type SalesReportBillRow,
} from '../../components/manufacturing/branch-sales-report-ui';
import type { TreasuryPeriod } from '../../components/manufacturing/treasury-period-picker';
import { rollupSalesPaymentMix } from './sales/sales-report-rollup';
import { useSalesReportFetch } from './sales/use-sales-report-fetch';
import { useSalesReportReprint } from '../../hooks/use-sales-report-reprint';
import { LoadingState } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import type { BranchStackParamList } from '../../navigation/types';

function periodLabel(period: TreasuryPeriod): string {
  const today = salesPeriodForPreset('today');
  const week = salesPeriodForPreset('week');
  const month = salesPeriodForPreset('month');
  if (period.from === today.from && period.to === today.to) return 'Today';
  if (period.from === week.from && period.to === week.to) return 'Last 7 days';
  if (period.from === month.from && period.to === month.to) return 'This month';
  return period.from === period.to ? period.from : `${period.from} – ${period.to}`;
}

function mapBillRow(b: Record<string, unknown>): SalesReportBillRow {
  return {
    id: String(b.id),
    billNo: String(b.billNo ?? '—'),
    billDate: String(b.billDate ?? ''),
    createdAt: b.createdAt != null ? String(b.createdAt) : undefined,
    customerName: b.customerName != null ? String(b.customerName) : undefined,
    soldByName: b.soldByName != null ? String(b.soldByName) : undefined,
    soldByCode: b.soldByCode != null ? String(b.soldByCode) : undefined,
    createdBy: b.createdBy != null ? String(b.createdBy) : undefined,
    paymentMode: b.paymentMode != null ? String(b.paymentMode) : undefined,
    paymentLabel: b.paymentLabel != null ? String(b.paymentLabel) : undefined,
    payments: Array.isArray(b.payments)
      ? (b.payments as Array<Record<string, unknown>>).map((p) => ({
          paymentMode: p.paymentMode != null ? String(p.paymentMode) : undefined,
          amount: p.amount != null ? Number(p.amount) : undefined,
        }))
      : undefined,
    grandTotal: Number(b.grandTotal ?? 0),
    lineCount: b.lineCount != null ? Number(b.lineCount) : undefined,
    status: b.status != null ? String(b.status) : undefined,
  };
}

export function BranchSalesReportScreen() {
  const { branch } = useBranch();
  const { user } = useAuth();
  const mineOnly = mfgBillerSalesMineOnly(getUserPermissions(user), branch?.deskRole);
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchSalesReport'>>();
  const pickReturn = route.params?.pickReturn === true;
  const [period, setPeriod] = useState<TreasuryPeriod>(() => {
    const p = route.params?.period;
    if (p === 'today' || p === 'week' || p === 'month') return salesPeriodForPreset(p);
    return salesPeriodForPreset(pickReturn ? 'month' : 'week');
  });
  const [search, setSearch] = useState('');
  const [billerKey, setBillerKey] = useState<string | null>(() => route.params?.billerKey ?? null);

  useEffect(() => {
    if (route.params?.period) setPeriod(salesPeriodForPreset(route.params.period));
    if (route.params?.billerKey) setBillerKey(route.params.billerKey);
    if (route.params?.view === 'mine' && user?.id) setBillerKey(user.id);
    if (route.params?.view === 'all') setBillerKey(null);
  }, [route.params?.period, route.params?.billerKey, route.params?.view, user?.id]);

  const [bills, setBills] = useState<SalesReportBillRow[]>([]);
  const [staffRollup, setStaffRollup] = useState<
    Array<{ staffKey: string; staffName: string; employeeCode?: string; billCount: number }>
  >([]);
  const [summary, setSummary] = useState({ billCount: 0, grandTotal: 0, taxAmount: 0 });

  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [selectedBill, setSelectedBill] = useState<Record<string, unknown> | null>(null);
  const [previewRow, setPreviewRow] = useState<SalesReportBillRow | null>(null);

  const load = useCallback(
    async (isStale: () => boolean) => {
      if (!branch) return;
      try {
        const res = await manufacturingApi.retailBranchSalesReport(branch.id, {
          from: period.from,
          to: period.to,
          mineOnly,
        });
        const data = unwrapData<{
          bills?: Array<Record<string, unknown>>;
          summary?: { billCount?: number; grandTotal?: number; taxAmount?: number };
          byStaff?: Array<{
            staffKey: string;
            staffName: string;
            employeeCode?: string;
            billCount: number;
            grandTotal: number;
          }>;
        }>(res.data);
        const mapped = (data.bills ?? []).map(mapBillRow);
        mapped.sort((a, b) => {
          const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return tb - ta;
        });
        if (isStale()) return;
        setBills(mapped);
        setStaffRollup(
          (data.byStaff ?? []).map((s) => ({
            staffKey: s.staffKey,
            staffName: s.staffName,
            employeeCode: s.employeeCode,
            billCount: s.billCount,
          })),
        );
        setSummary({
          billCount: Number(data.summary?.billCount ?? 0),
          grandTotal: Number(data.summary?.grandTotal ?? 0),
          taxAmount: Number(data.summary?.taxAmount ?? 0),
        });
      } catch {
        if (isStale()) return;
        setBills([]);
        setStaffRollup([]);
        setSummary({ billCount: 0, grandTotal: 0, taxAmount: 0 });
      }
    },
    [branch, period.from, period.to, mineOnly],
  );

  const { loading, refreshing, reload } = useSalesReportFetch(load, [
    branch?.id,
    period.from,
    period.to,
    mineOnly,
  ]);

  const { reprint, printing: reprintBusy, printerReady } = useSalesReportReprint(branch?.id);

  const billerOptions = useMemo(() => {
    if (staffRollup.length) {
      return staffRollup.map((s) => ({
        key: s.staffKey,
        label: s.employeeCode ? `${s.staffName} · ${s.employeeCode}` : s.staffName,
        count: s.billCount,
      }));
    }
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const b of bills) {
      const key = b.createdBy ?? b.soldByName ?? 'unknown';
      const label =
        b.soldByCode && b.soldByName
          ? `${b.soldByName} · ${b.soldByCode}`
          : b.soldByName ?? 'Staff';
      const row = map.get(key) ?? { key, label, count: 0 };
      row.count += 1;
      map.set(key, row);
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [staffRollup, bills]);

  const filtered = useMemo(() => {
    let rows = bills;
    if (billerKey) {
      rows = rows.filter((b) => (b.createdBy ?? 'unknown') === billerKey);
    }
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (b) =>
        b.billNo.toLowerCase().includes(q) ||
        (b.customerName ?? '').toLowerCase().includes(q) ||
        (b.soldByName ?? '').toLowerCase().includes(q) ||
        (b.soldByCode ?? '').toLowerCase().includes(q),
    );
  }, [bills, search, billerKey]);

  const scopedBills = useMemo(() => {
    if (!billerKey) return bills;
    return bills.filter((b) => (b.createdBy ?? 'unknown') === billerKey);
  }, [billerKey, bills]);

  const displaySummary = useMemo(() => {
    if (!billerKey) return summary;
    const grandTotal = scopedBills.reduce((s, b) => s + b.grandTotal, 0);
    const ratio = summary.grandTotal > 0 ? grandTotal / summary.grandTotal : 0;
    return {
      billCount: scopedBills.length,
      grandTotal,
      taxAmount: Math.round(summary.taxAmount * ratio * 100) / 100,
    };
  }, [billerKey, scopedBills, summary]);

  const paymentMix = useMemo(() => {
    const mix = rollupSalesPaymentMix(scopedBills);
    return { cash: mix.cash, upi: mix.upi, card: mix.card + mix.other };
  }, [scopedBills]);

  const rangeLabel = useMemo(() => periodLabel(period), [period]);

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

  const openBillById = useCallback(
    async (billId: string) => {
      const row = bills.find((b) => b.id === billId);
      if (row) {
        await openBill(row);
        return;
      }
      setSheetOpen(true);
      setSheetLoading(true);
      setPreviewRow({
        id: billId,
        billNo: '—',
        billDate: todayIso(),
        grandTotal: 0,
      });
      setSelectedBill(null);
      try {
        const res = await manufacturingApi.getSupplyBill(billId);
        const data = unwrapData<Record<string, unknown>>(res.data);
        const nested = data.bill as Record<string, unknown> | undefined;
        const bill = nested ?? (data.id != null ? data : null);
        setSelectedBill(bill);
        if (bill) {
          setPreviewRow({
            id: billId,
            billNo: String(bill.billNo ?? '—'),
            billDate: String(bill.billDate ?? todayIso()),
            customerName: bill.customerName != null ? String(bill.customerName) : undefined,
            grandTotal: Number(bill.grandTotal ?? 0),
            paymentMode: bill.paymentMode != null ? String(bill.paymentMode) : undefined,
          });
        }
      } catch {
        setSelectedBill(null);
      } finally {
        setSheetLoading(false);
      }
    },
    [bills, openBill],
  );

  const deepLinkBillHandled = useRef<string | null>(null);
  useEffect(() => {
    const target = route.params?.openBillId;
    if (!target || deepLinkBillHandled.current === target) return;
    if (loading) return;
    deepLinkBillHandled.current = target;
    void openBillById(target);
  }, [route.params?.openBillId, loading, openBillById]);

  const closeSheet = useCallback(() => {
    setSheetOpen(false);
    setSelectedBill(null);
    setPreviewRow(null);
  }, []);

  const onBillPress = useCallback(
    (row: SalesReportBillRow) => {
      if (pickReturn) {
        navigation.navigate('BranchSaleReturnPick', { initialBillId: row.id });
        return;
      }
      void openBill(row);
    },
    [navigation, openBill, pickReturn],
  );

  if (!branch) return <LoadingState message="No branch" />;
  if (loading && bills.length === 0) return <LoadingState message="Loading sales…" />;

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <SalesReportAppBar
        branchName={branch.name}
        subtitle={
          pickReturn
            ? 'Tap a bill to start customer return'
            : mineOnly
              ? 'Your sales only'
              : undefined
        }
        search={search}
        onSearchChange={setSearch}
        onBack={() => navigation.goBack()}
      />
      <FlatList
        data={filtered}
        key={`${period.from}-${period.to}`}
        keyExtractor={(b) => b.id}
        style={{ opacity: refreshing ? 0.5 : 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void reload()} />}
        ListHeaderComponent={
          <>
            <SalesReportPeriodTabs
              period={period}
              onChange={(p) => {
                setPeriod({ from: p.from.slice(0, 10), to: p.to.slice(0, 10) });
                setBillerKey(null);
              }}
            />
            {!mineOnly ? (
              <SalesReportBillerFilter
                billers={billerOptions}
                activeKey={billerKey}
                onChange={setBillerKey}
              />
            ) : null}
            <SalesReportSummaryHero
              totalSales={displaySummary.grandTotal}
              billCount={displaySummary.billCount || (billerKey ? 0 : bills.length)}
              taxTotal={displaySummary.taxAmount}
              paymentMix={paymentMix}
              periodLabel={
                billerKey
                  ? `${rangeLabel} · ${billerOptions.find((b) => b.key === billerKey)?.label ?? 'Biller'}`
                  : rangeLabel
              }
            />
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
              {pickReturn ? 'Pick bill for return' : 'Invoices'} ({filtered.length})
            </Text>
          </>
        }
        renderItem={({ item }) => <SalesReportBillCard bill={item} onPress={() => onBillPress(item)} />}
        ListEmptyComponent={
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
              : periodLabel(period) === 'Today'
                ? `No retail bills today (${period.from}, India time). Try Last 7 days for recent sales.`
                : 'No sales in this period.'}
          </Text>
        }
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
      />
      <SalesReportInvoiceSheet
        visible={sheetOpen}
        onClose={closeSheet}
        loading={sheetLoading}
        bill={selectedBill}
        branchName={branch.name}
        previewRow={previewRow}
        onStartReturn={
          selectedBill?.id || previewRow?.id
            ? () => {
                const id = String(selectedBill?.id ?? previewRow?.id);
                closeSheet();
                navigation.navigate('BranchSaleReturnPick', { initialBillId: id });
              }
            : undefined
        }
        onReprint={
          selectedBill ? () => void reprint(selectedBill) : undefined
        }
        reprintBusy={reprintBusy}
        printerReady={printerReady}
      />
    </View>
  );
}
