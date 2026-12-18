import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';
import type { ReceiveLine } from '../../screens/manufacturing/stock/stock-types';
import {
  ReceiveItemSheet,
  ReceiveLineCard,
  ReceiveStatsBar,
} from '../branch-stock-receive-ui';

type TransferLine = { variantId: string; productName: string; dispatchedQty: number };

function linesFromTransfer(transferLines: TransferLine[]): ReceiveLine[] {
  return transferLines
    .filter((l) => l.dispatchedQty > 0)
    .map((l) => ({
      variantId: l.variantId,
      productName: l.productName,
      dispatchedQty: l.dispatchedQty,
      receivedQty: l.dispatchedQty,
      damageQty: 0,
      damageNote: '',
      damagePhotos: [],
      saved: false,
    }));
}

export function DepotIcPoReceiveSheet({
  visible,
  poId,
  poNo,
  onClose,
  onDone,
}: {
  visible: boolean;
  poId: string | null;
  poNo?: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [transferNo, setTransferNo] = useState('');
  const [fromLabel, setFromLabel] = useState('Main plant');
  const [lines, setLines] = useState<ReceiveLine[]>([]);
  const [activeLine, setActiveLine] = useState<ReceiveLine | null>(null);

  const load = useCallback(async () => {
    if (!poId) return;
    setLoading(true);
    try {
      const res = await manufacturingApi.tradeDepotDeskIcPoReceiveContext(poId);
      const data = unwrapData<{
        transfer?: {
          transferNo?: string;
          fromWarehouse?: { name?: string; code?: string };
          lines?: TransferLine[];
        } | null;
      }>(res.data);
      const t = data.transfer;
      if (!t?.lines?.length) {
        setLines([]);
        setTransferNo('');
        return;
      }
      setTransferNo(t.transferNo ?? '');
      const wh = t.fromWarehouse;
      setFromLabel(wh ? `${wh.name ?? 'Plant'}${wh.code ? ` (${wh.code})` : ''}` : 'Main plant');
      setLines(linesFromTransfer(t.lines));
    } catch (e) {
      Alert.alert('Cannot load', e instanceof Error ? e.message : 'Try again');
      setLines([]);
    } finally {
      setLoading(false);
    }
  }, [poId]);

  useEffect(() => {
    if (visible && poId) void load();
  }, [visible, poId, load]);

  const stats = useMemo(() => {
    const totalQty = lines.reduce((s, l) => s + l.dispatchedQty, 0);
    const received = lines.filter((l) => l.saved).reduce((s, l) => s + (l.receivedQty - l.damageQty), 0);
    const damaged = lines.reduce((s, l) => s + l.damageQty, 0);
    return { items: lines.length, totalQty, received, damaged };
  }, [lines]);

  const allSaved = lines.length > 0 && lines.every((l) => l.saved);

  const submit = async () => {
    if (!poId || !allSaved) return;
    setSaving(true);
    try {
      await manufacturingApi.tradeDepotDeskReceiveIcPo(poId, {
        lines: lines.map((l) => ({
          variantId: l.variantId,
          receivedQty: l.receivedQty,
          damageQty: l.damageQty > 0 ? l.damageQty : undefined,
          damageNote: l.damageNote?.trim() || undefined,
        })),
        notes: `Depot inward — ${poNo ?? poId}`,
      });
      Alert.alert('Received', 'PO updated and depot stock increased.');
      onDone();
      onClose();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not post inward');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.wrap, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.head}>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.close}>Close</Text>
          </Pressable>
          <Text style={styles.title}>Record purchase inward</Text>
          <Text style={styles.sub}>
            {poNo ? `${poNo} · ` : ''}
            Enter received & damaged qty — updates this PO and depot stock (not a new PO).
          </Text>
        </View>

        {loading ? (
          <Text style={styles.muted}>Loading transfer lines…</Text>
        ) : lines.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No transfer at depot yet</Text>
            <Text style={styles.emptyHint}>
              Plant must bill (step 1) and stock transfer (step 2) before you can record inward here.
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.transferMeta}>
              Transfer {transferNo} · From {fromLabel}
            </Text>
            <ReceiveStatsBar {...stats} />
            <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 100 }}>
              {lines.map((line) => (
                <ReceiveLineCard
                  key={line.variantId}
                  line={line}
                  onPress={() => setActiveLine(line)}
                />
              ))}
            </ScrollView>
            <Pressable
              style={[styles.submit, (!allSaved || saving) && styles.submitDisabled]}
              disabled={!allSaved || saving}
              onPress={() => void submit()}
            >
              <Text style={styles.submitText}>{saving ? 'Posting…' : 'Confirm inward & update stock'}</Text>
            </Pressable>
          </>
        )}

        {activeLine ? (
          <ReceiveItemSheet
            line={activeLine}
            onClose={() => setActiveLine(null)}
            onSave={(updated) => {
              setLines((prev) =>
                prev.map((l) => (l.variantId === updated.variantId ? { ...updated, saved: true } : l)),
              );
              setActiveLine(null);
            }}
          />
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: TRADE_DESK.bg },
  head: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  close: { color: TRADE_DESK.forest, fontWeight: '700', fontSize: 16, marginBottom: 8 },
  title: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text },
  sub: { fontSize: 13, color: TRADE_DESK.muted, marginTop: 6, lineHeight: 18 },
  muted: { padding: spacing.lg, color: TRADE_DESK.muted },
  transferMeta: {
    paddingHorizontal: spacing.lg,
    fontSize: 13,
    fontWeight: '600',
    color: TRADE_DESK.forest,
    marginBottom: spacing.sm,
  },
  emptyBox: {
    margin: spacing.lg,
    padding: spacing.lg,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text },
  emptyHint: { fontSize: 14, color: TRADE_DESK.muted, marginTop: 8, lineHeight: 20 },
  submit: {
    marginHorizontal: spacing.lg,
    backgroundColor: TRADE_DESK.forest,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitDisabled: { opacity: 0.45 },
  submitText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
