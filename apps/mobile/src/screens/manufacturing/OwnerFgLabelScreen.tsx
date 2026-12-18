import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ActivityIndicator, Button, SegmentedButtons, Text, TextInput, useTheme } from 'react-native-paper';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import { formatInr } from '../../lib/format';
import { buildFgLabelBarcode } from '@gumasta/thermal-print';
import { productDisplayName } from '../../lib/fg-label-print';
import { usePrinter } from '../../lib/printer-context';
import { isSalePrinterReady } from '../../lib/printer-sale-ready';
import { useBranchStock } from '../../hooks/use-branch-stock';
import type { BranchStockItem } from './stock/stock-types';
import { FgLabelPreview } from '../../components/manufacturing/fg-label-preview';
import { FgLabelPrinterStatus } from '../../components/manufacturing/fg-label-printer-status';
import {
  ManagerDashboardScroll,
  ManagerTabHeader,
} from '../../components/manufacturing/branch-manager-dashboard';
import { BranchStackParamList } from '../../navigation/types';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';

type BatchRow = {
  id: string;
  batchNo: string;
  variantId?: string;
  producedAt: string;
  mrp?: number | null;
  product?: { name?: string } | null;
  variant?: { variantName?: string } | null;
};

type LabelMode = 'products' | 'batch';

function formatLabelDateToday(): string {
  return new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
}

function formatLabelDateExpiry(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 24);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
}

function itemToLabel(item: BranchStockItem) {
  const lot = item.outletLots?.[0];
  const batchNo =
    lot?.batchNo?.trim() ||
    item.batchNo?.trim() ||
    item.lotNo?.trim() ||
    item.sku?.trim() ||
    item.variantId.slice(0, 8).toUpperCase();
  return {
    productName: productDisplayName(item.productName, item.variantName),
    batchNo,
    mrp: item.mrp,
    mfgDate: formatLabelDateToday(),
    expiryDate: formatLabelDateExpiry(),
    variantId: item.variantId,
    productionBatchId: lot?.productionBatchId ?? null,
  };
}

export function OwnerFgLabelScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const theme = useTheme();
  const { branch } = useBranch();
  const { items: stockItems, loading: stockLoading, reload: reloadStock } = useBranchStock(branch?.id);
  const { config, nativeAvailable, printFgLabel, refreshDevices, printing } = usePrinter();
  const printerReady = isSalePrinterReady(nativeAvailable, config);

  const [mode, setMode] = useState<LabelMode>('products');
  const [search, setSearch] = useState('');
  const [batchLoading, setBatchLoading] = useState(false);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [copies, setCopies] = useState(1);
  const [busy, setBusy] = useState(false);

  const catalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = stockItems.filter((i) => i.mrp != null && i.mrp > 0);
    if (!q) return rows;
    return rows.filter((i) => {
      const hay = `${i.productName} ${i.variantName ?? ''} ${i.sku ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [stockItems, search]);

  const selectedProduct = useMemo(
    () => catalog.find((i) => i.variantId === selectedVariantId) ?? null,
    [catalog, selectedVariantId],
  );

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId) ?? null,
    [batches, selectedBatchId],
  );

  const preview = useMemo(() => {
    if (mode === 'products' && selectedProduct) return itemToLabel(selectedProduct);
    if (mode === 'batch' && selectedBatch) {
      const mfgIso = selectedBatch.producedAt;
      const mfg = new Date(mfgIso).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        timeZone: 'Asia/Kolkata',
      });
      const expD = new Date(mfgIso);
      expD.setMonth(expD.getMonth() + 24);
      const exp = expD.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        timeZone: 'Asia/Kolkata',
      });
      return {
        productName: productDisplayName(
          selectedBatch.product?.name ?? 'Product',
          selectedBatch.variant?.variantName,
        ),
        batchNo: selectedBatch.batchNo,
        mrp: selectedBatch.mrp,
        mfgDate: mfg,
        expiryDate: exp,
        variantId: selectedBatch.variantId,
        productionBatchId: selectedBatch.id,
      };
    }
    return null;
  }, [mode, selectedProduct, selectedBatch]);

  const loadBatches = useCallback(async () => {
    setBatchLoading(true);
    try {
      const res = await manufacturingApi.productionBatches('RELEASED');
      const data = unwrapData<{ batches?: BatchRow[] }>(res.data);
      const list = data.batches ?? [];
      setBatches(list);
      setSelectedBatchId((prev) => prev ?? list[0]?.id ?? null);
    } catch (e) {
      Alert.alert('Could not load batches', e instanceof Error ? e.message : 'Try again');
    } finally {
      setBatchLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode === 'batch') void loadBatches();
  }, [mode, loadBatches]);

  useEffect(() => {
    if (catalog.length && !selectedVariantId) setSelectedVariantId(catalog[0].variantId);
  }, [catalog, selectedVariantId]);

  useFocusEffect(
    useCallback(() => {
      void refreshDevices();
    }, [refreshDevices]),
  );

  const runPrint = async (label: {
    productName: string;
    batchNo: string;
    mrp?: number | null;
    mfgDate?: string | null;
    expiryDate?: string | null;
    variantId?: string;
    productionBatchId?: string | null;
  }) => {
    if (!printerReady) {
      Alert.alert('Printer', 'Open More → Printer and select your Bluetooth label printer.');
      navigation.navigate('PrinterSettings');
      return;
    }
    setBusy(true);
    try {
      await printFgLabel(label, copies);
      Alert.alert('Printed', `${copies} label(s) sent to printer`);
    } catch (e) {
      Alert.alert('Print failed', e instanceof Error ? e.message : 'Check printer connection');
    } finally {
      setBusy(false);
    }
  };

  const printSelected = () => {
    if (!preview) {
      Alert.alert('Select item', 'Pick a product with MRP from the list.');
      return;
    }
    void runPrint(preview);
  };

  const printTest = () => {
    void runPrint({
      productName: 'Test Honey 250g',
      batchNo: 'BATCH-TEST',
      mrp: 299,
      mfgDate: formatLabelDateToday(),
      expiryDate: formatLabelDateExpiry(),
      variantId: 'test-variant',
      productionBatchId: null,
    });
  };

  const printAllProducts = () => {
    if (!printerReady) {
      navigation.navigate('PrinterSettings');
      return;
    }
    if (!catalog.length) {
      Alert.alert('No products', 'No FG items with MRP on this branch.');
      return;
    }
    const list = catalog.slice(0, 40);
    Alert.alert('Print all', `Print 1 label each for ${list.length} items?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Print',
        onPress: () => {
          void (async () => {
            setBusy(true);
            try {
              for (const item of list) {
                await printFgLabel(itemToLabel(item), 1);
              }
              Alert.alert('Done', `${list.length} labels printed.`);
            } catch (e) {
              Alert.alert('Stopped', e instanceof Error ? e.message : 'Printer error');
            } finally {
              setBusy(false);
            }
          })();
        },
      },
    ]);
  };

  const loading = busy || printing;

  return (
    <ManagerDashboardScroll>
      <ManagerTabHeader
        title="MRP unit label"
        subtitle="50×25 mm · name + MRP on sticker"
        branchName={branch?.name}
      />
      <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
        <FgLabelPrinterStatus onOpenSettings={() => navigation.navigate('PrinterSettings')} />

        <SegmentedButtons
          value={mode}
          onValueChange={(v) => setMode(v as LabelMode)}
          buttons={[
            { value: 'products', label: 'All items' },
            { value: 'batch', label: 'FG batch' },
          ]}
        />

        <Text variant="labelLarge">Label preview</Text>
        {preview ? (
          <FgLabelPreview {...preview} barcode={buildFgLabelBarcode(preview)} />
        ) : (
          <Text style={{ color: TRADE_DESK.muted, textAlign: 'center' }}>
            Select an item below to preview name & MRP
          </Text>
        )}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
          <Text variant="labelLarge">Copies</Text>
          <Button
            mode="outlined"
            compact
            disabled={copies <= 1 || loading}
            onPress={() => setCopies((c) => Math.max(1, c - 1))}
          >
            −
          </Button>
          <Text style={{ fontWeight: '700', fontSize: 18, minWidth: 28, textAlign: 'center' }}>{copies}</Text>
          <Button
            mode="outlined"
            compact
            disabled={copies >= 50 || loading}
            onPress={() => setCopies((c) => Math.min(50, c + 1))}
          >
            +
          </Button>
        </View>

        <Button mode="contained" onPress={printSelected} loading={loading} disabled={loading || !preview}>
          Print label
        </Button>
        <Button mode="outlined" onPress={printTest} loading={loading} disabled={loading}>
          Test print
        </Button>

        {mode === 'products' ? (
          <>
            <TextInput mode="outlined" placeholder="Search product…" value={search} onChangeText={setSearch} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text variant="labelLarge">Select item ({catalog.length})</Text>
              <Button compact mode="text" onPress={() => void reloadStock()} disabled={stockLoading}>
                Refresh
              </Button>
            </View>
            {stockLoading ? (
              <ActivityIndicator />
            ) : (
              catalog.map((item) => {
                const active = selectedVariantId === item.variantId;
                return (
                  <Pressable
                    key={item.variantId}
                    onPress={() => setSelectedVariantId(item.variantId)}
                    style={{
                      padding: spacing.md,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: active ? TRADE_DESK.forest : TRADE_DESK.border,
                      backgroundColor: active ? TRADE_DESK.kpi.sales.bg : theme.colors.surface,
                      marginBottom: spacing.xs,
                    }}
                  >
                    <Text style={{ fontWeight: '700' }}>
                      {productDisplayName(item.productName, item.variantName)}
                    </Text>
                    <Text style={{ marginTop: 4, fontWeight: '600' }}>MRP {formatInr(item.mrp ?? 0)}</Text>
                  </Pressable>
                );
              })
            )}
            <Button mode="text" onPress={printAllProducts} disabled={loading || !catalog.length}>
              Print all (1 each)
            </Button>
          </>
        ) : (
          <>
            {batchLoading ? (
              <ActivityIndicator />
            ) : batches.length === 0 ? (
              <Text style={{ color: TRADE_DESK.muted }}>No released batches — use All items.</Text>
            ) : (
              batches.slice(0, 20).map((b) => {
                const active = selectedBatchId === b.id;
                return (
                  <Pressable
                    key={b.id}
                    onPress={() => setSelectedBatchId(b.id)}
                    style={{
                      padding: spacing.md,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: active ? TRADE_DESK.forest : TRADE_DESK.border,
                      backgroundColor: active ? TRADE_DESK.kpi.sales.bg : theme.colors.surface,
                      marginBottom: spacing.xs,
                    }}
                  >
                    <Text style={{ fontWeight: '700' }}>{b.batchNo}</Text>
                    <Text style={{ color: TRADE_DESK.muted }}>
                      {productDisplayName(b.product?.name ?? 'Product', b.variant?.variantName)}
                    </Text>
                    {b.mrp != null ? (
                      <Text style={{ fontWeight: '600', marginTop: 4 }}>MRP {formatInr(b.mrp)}</Text>
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </>
        )}

        <Button mode="text" onPress={() => navigation.goBack()}>
          Back
        </Button>
      </View>
    </ManagerDashboardScroll>
  );
}
