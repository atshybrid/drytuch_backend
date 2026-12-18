import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { formatInr, formatIstDateTime } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import {
  SalesReportAppBar,
  SalesReportBillCard,
  type SalesReportBillRow,
} from '../../components/manufacturing/branch-sales-report-ui';
import { BarcodeScannerModal } from '../../components/barcode-scanner-modal';
import { salesPeriodForPreset } from './sales/sales-report-period';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import { billNoMatchesScan, invoiceScanToSearchQuery } from '../../lib/invoice-scan-query';
import { BranchStackParamList } from '../../navigation/types';

function mapBill(b: Record<string, unknown>): SalesReportBillRow {
  const phone = b.customerPhone != null ? String(b.customerPhone) : '';
  const name = b.customerName != null ? String(b.customerName) : undefined;
  const customerName =
    name && phone ? `${name} · ${phone}` : name ?? (phone || undefined);
  return {
    id: String(b.id),
    billNo: String(b.billNo ?? '—'),
    billDate: String(b.billDate ?? ''),
    createdAt: b.createdAt != null ? String(b.createdAt) : undefined,
    customerName,
    soldByName: b.soldByName != null ? String(b.soldByName) : undefined,
    soldByCode: b.soldByCode != null ? String(b.soldByCode) : undefined,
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
  };
}

function filterBillsByQuery(rows: SalesReportBillRow[], q: string): SalesReportBillRow[] {
  const trimmed = q.trim();
  if (trimmed.length < 2) return rows;
  const lower = trimmed.toLowerCase();
  return rows.filter(
    (b) =>
      billNoMatchesScan(b.billNo, trimmed) ||
      (b.customerName ?? '').toLowerCase().includes(lower) ||
      (b.soldByName ?? '').toLowerCase().includes(lower) ||
      (b.soldByCode ?? '').toLowerCase().includes(lower),
  );
}

type ReturnRow = {
  id: string;
  returnNo: string;
  status: string;
  refundTotal: number;
  billNo?: string;
  customerName?: string;
  createdAt: string;
};

const SEARCH_DEBOUNCE_MS = 320;

export function BranchSaleReturnPickScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const [segment, setSegment] = useState<'invoices' | 'returns'>('invoices');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [bills, setBills] = useState<SalesReportBillRow[]>([]);
  const [returns, setReturns] = useState<ReturnRow[]>([]);
  const [listMode, setListMode] = useState<'recent' | 'search'>('recent');
  const [scanOpen, setScanOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);
  const reportCacheRef = useRef<SalesReportBillRow[] | null>(null);

  const loadFromSalesReport = useCallback(async (): Promise<SalesReportBillRow[]> => {
    if (!branch?.id) return [];
    if (reportCacheRef.current?.length) return reportCacheRef.current;
    const period = salesPeriodForPreset('month');
    const res = await manufacturingApi.retailBranchSalesReport(branch.id, {
      from: period.from,
      to: period.to,
    });
    const data = unwrapData<{ bills?: Array<Record<string, unknown>> }>(res.data);
    const mapped = (data.bills ?? []).map(mapBill);
    mapped.sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
    reportCacheRef.current = mapped;
    return mapped;
  }, [branch?.id]);

  const fetchReturns = useCallback(async () => {
    if (!branch?.id) return;
    try {
      const res = await manufacturingApi.listRetailSaleReturns(branch.id);
      const data = unwrapData<{ returns?: Array<Record<string, unknown>> }>(res.data);
      const rows = (data.returns ?? []).map((r) => ({
        id: String(r.id),
        returnNo: String(r.returnNo ?? ''),
        status: String(r.status ?? ''),
        refundTotal: Number(r.refundTotal ?? 0),
        billNo: r.billNo != null ? String(r.billNo) : undefined,
        customerName: r.customerName != null ? String(r.customerName) : undefined,
        createdAt: String(r.createdAt ?? ''),
      }));
      rows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setReturns(rows.slice(0, 40));
    } catch {
      setReturns([]);
    }
  }, [branch?.id]);

  const fetchBills = useCallback(
    async (q: string) => {
      if (!branch?.id) return;
      const trimmed = q.trim();
      const id = ++requestIdRef.current;
      setLoading(true);
      try {
        const res = await manufacturingApi.searchRetailBillsForReturn(branch.id, {
          query: trimmed.length >= 2 ? trimmed : undefined,
          limit: 30,
        });
        if (id !== requestIdRef.current) return;
        const data = unwrapData<{
          bills?: Array<Record<string, unknown>>;
          mode?: 'recent' | 'search';
        }>(res.data);
        let rows = (data.bills ?? []).map(mapBill);
        if (!rows.length) {
          const fromReport = await loadFromSalesReport();
          rows = filterBillsByQuery(fromReport, trimmed).slice(0, 30);
        }
        setBills(rows);
        setListMode(
          data.mode ?? (trimmed.length >= 2 ? 'search' : rows.length ? 'recent' : 'recent'),
        );
      } catch {
        if (id !== requestIdRef.current) return;
        try {
          const fromReport = await loadFromSalesReport();
          const rows = filterBillsByQuery(fromReport, trimmed).slice(0, 30);
          setBills(rows);
          setListMode(trimmed.length >= 2 ? 'search' : 'recent');
        } catch {
          setBills([]);
        }
      } finally {
        if (id === requestIdRef.current) setLoading(false);
      }
    },
    [branch?.id, loadFromSalesReport],
  );

  useFocusEffect(
    useCallback(() => {
      reportCacheRef.current = null;
      setQuery('');
      void fetchBills('');
      void fetchReturns();
    }, [fetchBills, fetchReturns]),
  );

  useEffect(() => {
    if (segment !== 'invoices') return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void fetchBills(query);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, fetchBills, segment]);

  const filteredReturns = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return returns;
    const digits = q.replace(/\D/g, '');
    return returns.filter(
      (r) =>
        r.returnNo.toLowerCase().includes(q) ||
        (r.billNo ?? '').toLowerCase().includes(q) ||
        (digits.length >= 3 && (r.billNo ?? '').replace(/\D/g, '').includes(digits)) ||
        (r.customerName ?? '').toLowerCase().includes(q),
    );
  }, [returns, query]);

  const headerTitle =
    segment === 'returns'
      ? filteredReturns.length
        ? `Sale returns (${filteredReturns.length})`
        : 'No sale returns yet'
      : listMode === 'recent'
        ? bills.length
          ? `Latest invoices (${bills.length})`
          : 'No recent invoices'
        : query.trim().length >= 2
          ? bills.length
            ? `Matches (${bills.length})`
            : 'No invoices found'
          : '';

  const handleScan = (value: string) => {
    const v = value.trim();
    if (!v) return;
    setSegment('invoices');
    setQuery(invoiceScanToSearchQuery(v) || v);
  };

  return (
    <View style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}>
      <SalesReportAppBar
        title="Sale return"
        branchName={branch?.name ?? 'Branch'}
        subtitle="Invoice or mobile · scan bill barcode"
        search={query}
        onSearchChange={setQuery}
        onBack={() => navigation.goBack()}
        searchPlaceholder="Bill no., mobile last digits"
        onScanPress={() => setScanOpen(true)}
      />

      <View
        style={{
          flexDirection: 'row',
          marginHorizontal: spacing.lg,
          marginTop: spacing.sm,
          marginBottom: spacing.xs,
          backgroundColor: TRADE_DESK.surface,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: TRADE_DESK.border,
          padding: 4,
        }}
      >
        {(['invoices', 'returns'] as const).map((key) => {
          const on = segment === key;
          const label = key === 'invoices' ? 'Invoices' : 'Returns';
          return (
            <Pressable
              key={key}
              onPress={() => setSegment(key)}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: 10,
                backgroundColor: on ? TRADE_DESK.forest : 'transparent',
                alignItems: 'center',
              }}
            >
              <Text style={{ fontWeight: '800', color: on ? '#fff' : TRADE_DESK.muted, fontSize: 14 }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <BarcodeScannerModal
        visible={scanOpen}
        onClose={() => setScanOpen(false)}
        onScanned={handleScan}
        title="Scan invoice barcode on receipt"
      />

      {segment === 'invoices' ? (
        loading && bills.length === 0 ? (
          <ActivityIndicator color={TRADE_DESK.forest} style={{ marginTop: 32 }} />
        ) : (
          <FlatList
            data={bills}
            keyExtractor={(b) => b.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.sm,
              paddingBottom: spacing.xxl,
              gap: 12,
            }}
            ListHeaderComponent={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                {loading ? <ActivityIndicator size="small" color={TRADE_DESK.forest} /> : null}
                <Text style={{ fontWeight: '800', color: TRADE_DESK.text, flex: 1 }}>{headerTitle}</Text>
              </View>
            }
            ListEmptyComponent={
              !loading ? (
                <Text style={{ color: TRADE_DESK.muted, fontSize: 14, marginTop: 8 }}>
                  {listMode === 'search'
                    ? 'Try last digits of bill (e.g. 558) or full bill no.'
                    : 'No retail bills in the last month at this branch.'}
                </Text>
              ) : null
            }
            renderItem={({ item }) => (
              <SalesReportBillCard
                bill={item}
                cardHint="Tap to return items"
                onPress={() => navigation.navigate('BranchSaleReturn', { billId: item.id })}
              />
            )}
          />
        )
      ) : (
        <FlatList
          data={filteredReturns}
          keyExtractor={(r) => r.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            paddingBottom: spacing.xxl,
            gap: 10,
          }}
          ListHeaderComponent={
            <Text style={{ fontWeight: '800', color: TRADE_DESK.text, marginBottom: 4 }}>{headerTitle}</Text>
          }
          ListEmptyComponent={
            <Text style={{ color: TRADE_DESK.muted, fontSize: 14, marginTop: 8 }}>
              Returns you submit appear here with status (pending refund, refunded, rejected).
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => navigation.navigate('BranchSaleReturns')}
              style={{
                backgroundColor: TRADE_DESK.surface,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
                padding: 14,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Text style={{ fontWeight: '800', color: TRADE_DESK.text, fontSize: 16 }}>{item.returnNo}</Text>
                <Text style={{ fontWeight: '800', color: TRADE_DESK.forest }}>{formatInr(item.refundTotal)}</Text>
              </View>
              {item.billNo ? (
                <Text style={{ color: TRADE_DESK.muted, marginTop: 4, fontSize: 13 }}>Bill {item.billNo}</Text>
              ) : null}
              <Text style={{ color: TRADE_DESK.muted, marginTop: 2, fontSize: 13 }} numberOfLines={1}>
                {item.customerName ?? 'Customer'} · {item.status.replace(/_/g, ' ')}
              </Text>
              {item.createdAt ? (
                <Text style={{ color: TRADE_DESK.meta, marginTop: 6, fontSize: 12 }}>
                  {formatIstDateTime(item.createdAt)}
                </Text>
              ) : null}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
