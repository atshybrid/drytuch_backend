import React from 'react';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MfgIcon, type MfgIconName } from './mfg-icons';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/design-tokens';
import { formatInr } from '../lib/format';
import type { CartLine, CatalogProduct, PaymentMode, SaleStep } from '../screens/manufacturing/sales/sale-types';

const STEPS: Array<{ id: SaleStep; label: string }> = [
  { id: 'items', label: 'Items' },
  { id: 'review', label: 'Review' },
  { id: 'payment', label: 'Pay' },
];

export function SaleStepBar({ step }: { step: SaleStep }) {
  const t = useTheme();
  const idx = STEPS.findIndex((s) => s.id === step);
  return (
    <View style={styles.stepBar}>
      {STEPS.map((s, i) => (
        <View key={s.id} style={styles.stepItem}>
          <View
            style={[
              styles.stepDot,
              {
                backgroundColor: i <= idx ? t.primary : `${t.primary}22`,
                borderColor: i <= idx ? t.primary : t.border,
              },
            ]}
          >
            <Text style={[styles.stepNum, { color: i <= idx ? '#fff' : t.muted }]}>{i + 1}</Text>
          </View>
          <Text style={[styles.stepLabel, { color: i <= idx ? t.text : t.muted }]}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function ProductGridCard({
  product,
  qty,
  onTap,
  onLongPress,
  onDecrease,
}: {
  product: CatalogProduct;
  qty: number;
  onTap: () => void;
  onLongPress: () => void;
  onDecrease?: () => void;
}) {
  const t = useTheme();
  const out = product.stock <= 0;
  return (
    <Pressable
      onPress={onTap}
      onLongPress={onLongPress}
      disabled={out}
      style={({ pressed }) => [
        styles.productCard,
        { backgroundColor: t.card, borderColor: qty > 0 ? t.primary : t.border, opacity: out ? 0.5 : pressed ? 0.94 : 1 },
      ]}
    >
      <View style={[styles.productImageWrap, { backgroundColor: `${t.primary}08` }]}>
        {product.imageUrl ? (
          <Image source={{ uri: product.imageUrl }} style={styles.productImage} resizeMode="cover" />
        ) : (
          <MfgIcon name="cube" size={28} color={t.muted} />
        )}
        {qty > 0 ? (
          <View style={[styles.qtyBadge, { backgroundColor: t.primary }]}>
            <Text style={styles.qtyBadgeText}>{qty}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.productName, { color: t.text }]} numberOfLines={2}>{product.name}</Text>
      <Text style={[styles.productPrice, { color: t.primary }]}>{formatInr(product.rate)}</Text>
      <Text style={[styles.productStock, { color: t.muted }]}>{product.stock} in stock</Text>
      {qty > 0 && onDecrease ? (
        <Pressable onPress={onDecrease} style={[styles.minusBtn, { borderColor: t.border }]} hitSlop={8}>
          <MfgIcon name="minus" size={16} color={t.text} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export function BulkEditModal({
  visible,
  title,
  qty,
  rate,
  onQty,
  onRate,
  onClose,
  onSave,
  showRate = true,
}: {
  visible: boolean;
  title: string;
  qty: string;
  rate: string;
  onQty: (v: string) => void;
  onRate: (v: string) => void;
  onClose: () => void;
  onSave: () => void;
  showRate?: boolean;
}) {
  const t = useTheme();
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBg} onPress={onClose}>
        <Pressable style={[styles.modalCard, { backgroundColor: t.card }]} onPress={(e) => e.stopPropagation()}>
          <Text style={[styles.modalTitle, { color: t.text }]}>{title}</Text>
          <Text style={[styles.fieldLabel, { color: t.muted }]}>Quantity</Text>
          <TextInput
            value={qty}
            onChangeText={onQty}
            keyboardType="number-pad"
            style={[styles.fieldInput, { borderColor: t.border, color: t.text }]}
          />
          {showRate ? (
            <>
              <Text style={[styles.fieldLabel, { color: t.muted }]}>Rate (₹)</Text>
              <TextInput
                value={rate}
                onChangeText={onRate}
                keyboardType="decimal-pad"
                style={[styles.fieldInput, { borderColor: t.border, color: t.text }]}
              />
            </>
          ) : null}
          <Pressable onPress={onSave} style={[styles.modalBtn, { backgroundColor: t.primary }]}>
            <Text style={styles.modalBtnText}>Update</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function PaymentPicker({
  value,
  onChange,
}: {
  value: PaymentMode;
  onChange: (m: PaymentMode) => void;
}) {
  const t = useTheme();
  const modes: Array<{ id: PaymentMode; label: string; icon: MfgIconName }> = [
    { id: 'CASH', label: 'Cash', icon: 'cash' },
    { id: 'UPI', label: 'UPI', icon: 'wallet' },
    { id: 'BANK', label: 'Card', icon: 'card' },
  ];
  return (
    <View style={styles.payGrid}>
      {modes.map((m) => {
        const on = value === m.id;
        return (
          <Pressable
            key={m.id}
            onPress={() => onChange(m.id)}
            style={[
              styles.payTile,
              {
                backgroundColor: on ? `${t.primary}12` : t.card,
                borderColor: on ? t.primary : t.border,
              },
            ]}
          >
            <View style={[styles.payIcon, { backgroundColor: on ? t.primary : `${t.primary}14` }]}>
              <MfgIcon name={m.icon} size={22} color={on ? '#fff' : t.primary} />
            </View>
            <Text style={[styles.payLabel, { color: on ? t.primary : t.text }]}>{m.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function CartSummaryBar({
  lines,
  total,
  onNext,
  nextLabel,
}: {
  lines: CartLine[];
  total: number;
  onNext: () => void;
  nextLabel: string;
}) {
  const t = useTheme();
  const count = lines.reduce((s, l) => s + l.qty, 0);
  if (!count) return null;
  return (
    <View style={[styles.cartBar, { backgroundColor: t.card, borderColor: t.border }]}>
      <View>
        <Text style={[styles.cartBarLabel, { color: t.muted }]}>{count} items</Text>
        <Text style={[styles.cartBarTotal, { color: t.text }]}>{formatInr(total)}</Text>
      </View>
      <Pressable onPress={onNext} style={[styles.cartBarBtn, { backgroundColor: t.primary }]}>
        <Text style={styles.cartBarBtnText}>{nextLabel}</Text>
        <MfgIcon name="chevron-right" size={18} color="#fff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stepBar: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.lg },
  stepItem: { alignItems: 'center', flex: 1 },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNum: { fontSize: 12, fontWeight: '800' },
  stepLabel: { fontSize: 10, fontWeight: '700', marginTop: 4 },
  productCard: {
    width: '48%',
    borderRadius: radius.lg,
    borderWidth: 1.5,
    padding: 10,
    marginBottom: 10,
    position: 'relative',
  },
  productImageWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 8,
  },
  productImage: { width: '100%', height: '100%' },
  qtyBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  qtyBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  productName: { fontSize: 12, fontWeight: '700', lineHeight: 16, minHeight: 32 },
  productPrice: { fontSize: 15, fontWeight: '800', marginTop: 4 },
  productStock: { fontSize: 10, marginTop: 2 },
  minusBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: { borderRadius: radius.xl, padding: spacing.xl },
  modalTitle: { fontSize: 17, fontWeight: '800', marginBottom: spacing.lg },
  fieldLabel: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 8 },
  fieldInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '600',
  },
  modalBtn: { marginTop: spacing.lg, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  modalBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  payGrid: { flexDirection: 'row', gap: 10 },
  payTile: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 8,
  },
  payIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payLabel: { fontSize: 14, fontWeight: '800' },
  cartBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    borderTopWidth: 1,
    marginTop: 'auto',
  },
  cartBarLabel: { fontSize: 12, fontWeight: '600' },
  cartBarTotal: { fontSize: 20, fontWeight: '800' },
  cartBarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
  },
  cartBarBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
