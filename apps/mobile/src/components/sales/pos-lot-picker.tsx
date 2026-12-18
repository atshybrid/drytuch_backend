import React, { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stepper } from '../../features/pos/Art';
import {
  type PosPickerLot,
  resolvePosItemForLot,
  stockCapForLot,
} from '../../features/pos/pos-batch-utils';
import type { Item } from '../../features/pos/store';
import { PosBottomSheet } from '../../features/pos/PosBottomSheet';
import { formatLotNumberTitle, resolveLotCode } from '../../lib/stock-lot-labels';
import { T } from '../../ui/pos-primitives';

function lotSubtitle(lot: PosPickerLot): string {
  const parts: string[] = [];
  if (lot.expiryDate) {
    try {
      parts.push(
        `Exp ${new Date(lot.expiryDate).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: '2-digit',
        })}`,
      );
    } catch {
      parts.push(`Exp ${lot.expiryDate}`);
    }
  }
  const stock = Math.max(0, Math.floor(lot.quantityRemaining));
  parts.push(`${stock.toLocaleString('en-IN')} in stock`);
  return parts.join(' · ');
}

export function PosLotPickerSheet({
  visible,
  variantId,
  items,
  cart,
  productName,
  lots,
  title = 'Select batch number',
  onQtyChange,
  onClose,
  onDismissed,
  onDone,
  highlightBatchId,
}: {
  visible: boolean;
  variantId: string;
  items: Item[];
  cart: Record<number, number>;
  productName: string;
  lots: PosPickerLot[];
  title?: string;
  highlightBatchId?: string;
  onQtyChange: (lot: PosPickerLot, qty: number) => void;
  onClose: () => void;
  onDismissed?: () => void;
  onDone?: () => void;
}) {
  const insets = useSafeAreaInsets();

  const qtyForLot = useCallback(
    (lot: PosPickerLot) => {
      const line = resolvePosItemForLot(items, variantId, lot);
      return line ? cart[line.id] ?? 0 : 0;
    },
    [cart, items, variantId],
  );

  const bumpLot = useCallback(
    (lot: PosPickerLot, delta: number) => {
      const line = resolvePosItemForLot(items, variantId, lot);
      if (!line) return;
      const cap = Math.max(0, Math.floor(line.q));
      const cur = qtyForLot(lot);
      onQtyChange(lot, Math.min(cap, Math.max(0, cur + delta)));
    },
    [items, onQtyChange, qtyForLot, variantId],
  );

  const cartTotal = lots.reduce((s, lot) => s + qtyForLot(lot), 0);

  const finish = useCallback(() => {
    onDone?.();
    requestAnimationFrame(() => {
      onClose();
    });
  }, [onClose, onDone]);

  return (
    <PosBottomSheet
      visible={visible}
      onClose={onClose}
      onDismissed={onDismissed}
      sheetStyle={[s.sheet, { paddingBottom: insets.bottom + 12 }]}
    >
      <View style={s.grab} />
      <Text style={s.h3}>{title}</Text>
      <Text style={s.sub} numberOfLines={2}>{productName}</Text>
      <Text style={s.hint}>Tap batch number for +1 · or use +1 quick / + −</Text>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        nestedScrollEnabled
      >
        {lots.map((lot, index) => {
          const batch = resolveLotCode(lot.batchNo, lot.lotNo) || '—';
          const line = resolvePosItemForLot(items, variantId, lot);
          const cap = line ? Math.max(0, Math.floor(line.q)) : stockCapForLot(items, variantId, lot);
          const q = qtyForLot(lot);
          const active = q > 0;
          const scanned =
            Boolean(highlightBatchId) && lot.productionBatchId === highlightBatchId;
          const atCap = cap > 0 && q >= cap;
          const disabled = cap <= 0 || !line;

          return (
            <View
              key={`${lot.productionBatchId}-${index}`}
              style={[s.row, (active || scanned) && s.rowOn, scanned && s.rowScan]}
            >
              <Pressable
                disabled={disabled}
                onPress={() => bumpLot(lot, 1)}
                style={({ pressed }) => [s.rowTop, pressed && !disabled && s.rowPressed]}
                accessibilityRole="button"
                accessibilityLabel={`${formatLotNumberTitle(lot.batchNo, lot.lotNo)}, add one`}
              >
                <View style={[s.batchBadge, active && s.batchBadgeOn]}>
                  <Text style={[s.batchBadgeTx, active && s.batchBadgeTxOn]} numberOfLines={1}>
                    {batch}
                  </Text>
                </View>
                {active ? (
                  <View style={s.inCartPill}>
                    <Text style={s.inCartTx}>In cart · {q}</Text>
                  </View>
                ) : (
                  <Text style={s.tapHint}>{disabled ? 'No stock' : 'Tap +1'}</Text>
                )}
              </Pressable>
              <Text style={s.meta}>{lotSubtitle(lot)}</Text>
              <View style={s.stepRow}>
                <Pressable
                  onPress={() => bumpLot(lot, 1)}
                  disabled={disabled || atCap}
                  style={[s.quickAdd, (disabled || atCap) && s.quickAddOff]}
                  accessibilityLabel={`Add one ${formatLotNumberTitle(lot.batchNo, lot.lotNo)}`}
                >
                  <Text style={s.quickAddTx}>+1 quick</Text>
                </Pressable>
                <Stepper
                  q={q}
                  onInc={() => {
                    if (!disabled && !atCap) bumpLot(lot, 1);
                  }}
                  onDec={() => {
                    if (!disabled) bumpLot(lot, -1);
                  }}
                />
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View style={s.footer}>
        <Text style={s.footerMeta}>
          {cartTotal > 0 ? `${cartTotal} in cart for this item` : 'Pick batch numbers and qty'}
        </Text>
        <Pressable
          onPress={finish}
          style={({ pressed }) => [s.doneBtn, pressed && s.doneBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel="Done"
        >
          <Text style={s.doneTx}>Done</Text>
        </Pressable>
      </View>
    </PosBottomSheet>
  );
}

const s = StyleSheet.create({
  sheet: { paddingHorizontal: 16, paddingTop: 10, maxHeight: '88%' },
  grab: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 12,
  },
  h3: { fontSize: 22, fontWeight: '800', color: T.ink },
  sub: { fontSize: 15, fontWeight: '600', color: T.ink, marginTop: 4 },
  hint: { fontSize: 12, color: T.muted, marginBottom: 12, marginTop: 4 },
  scroll: { flexGrow: 0, maxHeight: 340 },
  scrollContent: { paddingBottom: 8 },
  row: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: T.line,
    backgroundColor: T.surface,
    marginBottom: 10,
  },
  rowOn: { borderColor: T.honey, backgroundColor: T.warnSoft },
  rowScan: { borderWidth: 2 },
  rowPressed: { opacity: 0.9 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  batchBadge: {
    flex: 1,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.line,
  },
  batchBadgeOn: { backgroundColor: T.honey, borderColor: T.honey },
  batchBadgeTx: { fontSize: 16, fontWeight: '800', color: T.ink, letterSpacing: 0.3 },
  batchBadgeTxOn: { color: T.honeyInk },
  inCartPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: T.leafSoft,
  },
  inCartTx: { fontSize: 11, fontWeight: '800', color: T.leaf },
  tapHint: { fontSize: 11, fontWeight: '700', color: T.muted },
  meta: { fontSize: 12, color: T.muted, marginTop: 8 },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 10,
  },
  quickAdd: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: T.dock,
    minHeight: 44,
    justifyContent: 'center',
  },
  quickAddOff: { opacity: 0.4 },
  quickAddTx: { color: '#EAF2EC', fontSize: 12, fontWeight: '800' },
  footer: {
    borderTopWidth: 1,
    borderTopColor: T.line,
    paddingTop: 12,
    marginTop: 8,
    gap: 10,
    zIndex: 2,
  },
  footerMeta: { fontSize: 12, color: T.muted, textAlign: 'center' },
  doneBtn: {
    backgroundColor: T.honey,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    minHeight: 52,
    justifyContent: 'center',
  },
  doneBtnPressed: { opacity: 0.92 },
  doneTx: { fontSize: 16, fontWeight: '800', color: T.honeyInk },
});
