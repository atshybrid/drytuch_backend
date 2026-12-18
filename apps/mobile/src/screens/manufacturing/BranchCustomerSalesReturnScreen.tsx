import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Share, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BarcodeScannerModal } from '../../components/barcode-scanner-modal';
import { LoadingState } from '../../components/ui';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { SalesReturnScreen } from '../../features/customer-sales-return/SalesReturnScreen';
import { useCustomerSalesReturnAdapter } from '../../features/customer-sales-return/useCustomerSalesReturnAdapter';
import type { Policy, SoldBill, SubmitReturn } from '../../features/customer-sales-return/types';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { getUserPermissions, mfgCan, mfgIsBranchManager } from '../../lib/branch-permissions';
import { formatInr } from '../../lib/format';
import { invoiceScanToSearchQuery, isSupplyBillId } from '../../lib/invoice-scan-query';
import { BranchStackParamList } from '../../navigation/types';
import { B } from '../../features/customer-sales-return/theme';

const DEFAULT_POLICY: Policy = {
  returnWindowDays: 7,
  cashRefundLimit: 1000,
  approverName: 'Branch manager',
  approverRole: 'Manager',
};

export function BranchCustomerSalesReturnScreen() {
  const { branch } = useBranch();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchSaleReturnPick'>>();
  const billIdFromRoute = route.params?.initialBillId;
  const permissions = getUserPermissions(user);
  const canAutoApprove =
    mfgIsBranchManager(permissions) ||
    mfgCan('manufacture.manage', permissions) ||
    mfgCan('manufacture.ledger', permissions);

  const policy = useMemo(() => DEFAULT_POLICY, []);

  const { data, reload, resolveBill, submit } = useCustomerSalesReturnAdapter({
    retailBranchId: branch?.id,
    policy,
    canAutoApprove,
  });

  const [scanOpen, setScanOpen] = useState(false);
  const [scanQuery, setScanQuery] = useState('');
  const [initialBill, setInitialBill] = useState<SoldBill | null>(null);
  const [scanResolvedBill, setScanResolvedBill] = useState<SoldBill | null>(null);
  const [bootingBill, setBootingBill] = useState(Boolean(billIdFromRoute));

  useEffect(() => {
    if (!billIdFromRoute) {
      setBootingBill(false);
      return;
    }
    setBootingBill(true);
    void (async () => {
      try {
        const b = await resolveBill(billIdFromRoute);
        setInitialBill(b);
      } catch {
        setInitialBill(null);
      } finally {
        setBootingBill(false);
      }
    })();
  }, [billIdFromRoute, resolveBill]);

  const onSubmit = useCallback(
    async (p: SubmitReturn, bill: SoldBill) => {
      const result = await submit(p, bill);
      if (p.method === 'exchange' && !result.pendingApproval) {
        navigation.navigate('BranchNewSale');
      }
      return result;
    },
    [navigation, submit],
  );

  const onShareReceipt = useCallback((r: { no: string; amount: number; via: string }) => {
    void Share.share({
      message: `Sale return ${r.no}\nRefund ${formatInr(r.amount)} via ${r.via}\n${branch?.name ?? ''}`,
    });
  }, [branch?.name]);

  const handleInvoiceScan = useCallback(
    async (raw: string) => {
      const t = raw.trim();
      if (!t || !branch?.id) return;
      if (isSupplyBillId(t)) {
        try {
          const b = await resolveBill(t);
          if (!b) {
            Alert.alert('Not found', 'No bill for this scan.');
            return;
          }
          setScanResolvedBill(b);
          setScanQuery('');
          return;
        } catch {
          Alert.alert('Not found', 'Could not load this bill.');
          return;
        }
      }
      const q = invoiceScanToSearchQuery(t);
      if (q.length < 2) {
        Alert.alert('Scan', 'Could not read invoice barcode — enter bill number manually.');
        return;
      }
      setScanQuery(q);
      try {
        const res = await manufacturingApi.searchRetailBillsForReturn(branch.id, { query: q, limit: 15 });
        const rows = unwrapData<{ bills?: Array<Record<string, unknown>> }>(res.data).bills ?? [];
        if (rows.length === 1) {
          const full = await resolveBill(String(rows[0].id));
          if (full) {
            setScanResolvedBill(full);
            setScanQuery('');
            return;
          }
        }
        await reload(q);
        if (rows.length === 0) {
          Alert.alert('No bill found', `No invoice matching “${q}”. Check number or try search.`);
        }
      } catch {
        Alert.alert('Search failed', 'Could not search bills — check connection and try again.');
      }
    },
    [branch?.id, reload, resolveBill],
  );

  const activeInitialBill = scanResolvedBill ?? initialBill;

  if (!data || bootingBill) {
    return (
      <View style={{ flex: 1, backgroundColor: B.bg }}>
        <LoadingState message="Loading sales return…" />
      </View>
    );
  }

  return (
    <>
      <SalesReturnScreen
        key={activeInitialBill?.id ?? 'find'}
        data={data}
        onScan={() => setScanOpen(true)}
        onSubmit={onSubmit}
        onShareReceipt={onShareReceipt}
        onBack={() => navigation.goBack()}
        resolveBill={resolveBill}
        initialBill={activeInitialBill}
        searchQuery={scanQuery}
      />
      <BarcodeScannerModal
        visible={scanOpen}
        onClose={() => setScanOpen(false)}
        onScanned={(v) => {
          setScanOpen(false);
          void handleInvoiceScan(v);
        }}
        title="Scan invoice barcode"
      />
    </>
  );
}

/** Legacy route: open return flow on a specific bill. */
export function BranchSaleReturnEntryScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchSaleReturn'>>();
  const billId = route.params.billId;

  useEffect(() => {
    navigation.replace('BranchSaleReturnPick', { initialBillId: billId });
  }, [billId, navigation]);

  return <ActivityIndicator style={{ flex: 1 }} />;
}
