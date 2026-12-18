import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { MyRetailDiscountCoupon } from '../hooks/use-my-retail-discount-coupons';
import { retailCouponDiscountLabel } from '../lib/retail-coupon-label';
import { TRADE_DESK } from '../theme/mfg-tokens';

type Palette = {
  ink: string;
  muted: string;
  line: string;
  surface: string;
  bg: string;
  leaf: string;
  leafSoft: string;
  bad: string;
};

const POS_PALETTE: Palette = {
  ink: '#0E1D15',
  muted: '#66786C',
  line: '#E6DFCF',
  surface: '#FFFFFF',
  bg: '#F4F1E8',
  leaf: '#2F6B47',
  leafSoft: '#E4F0E7',
  bad: '#C23B2E',
};

function couponSubtitle(c: MyRetailDiscountCoupon): string {
  if (c.kind === 'customer') {
    return c.customerName?.trim() || 'Customer coupon';
  }
  return c.employeeName?.trim() || 'Staff coupon';
}

function CouponRow({
  c,
  selected,
  disabled,
  onPress,
  palette: P,
}: {
  c: MyRetailDiscountCoupon;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  palette: Palette;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        {
          borderColor: selected ? P.leaf : P.line,
          backgroundColor: selected ? P.leafSoft : P.surface,
        },
        pressed && !disabled && { opacity: 0.9 },
        disabled && { opacity: 0.5 },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: P.ink }]}>{retailCouponDiscountLabel(c)}</Text>
        <Text style={[styles.rowSub, { color: P.muted }]} numberOfLines={1}>
          {couponSubtitle(c)}
        </Text>
      </View>
      <Text style={[styles.rowMeta, { color: P.muted }]}>
        {c.usesRemaining} left
      </Text>
    </Pressable>
  );
}

export function RetailCouponSelect({
  coupons,
  applied,
  appliedLabel,
  applying,
  error,
  staffDiscountRequiresCustomer,
  onSelect,
  onClear,
  variant = 'trade',
}: {
  coupons: MyRetailDiscountCoupon[];
  applied: boolean;
  appliedLabel?: string;
  applying?: boolean;
  error?: string;
  staffDiscountRequiresCustomer?: boolean;
  onSelect: (code: string) => void;
  onClear: () => void;
  variant?: 'trade' | 'pos';
}) {
  const P: Palette =
    variant === 'pos'
      ? POS_PALETTE
      : {
          ink: TRADE_DESK.text,
          muted: TRADE_DESK.muted,
          line: TRADE_DESK.divider,
          surface: TRADE_DESK.surface,
          bg: TRADE_DESK.bg,
          leaf: TRADE_DESK.forest,
          leafSoft: TRADE_DESK.heroBg,
          bad: TRADE_DESK.alert,
        };

  const employeeCoupons = coupons.filter((c) => c.kind === 'employee');
  const customerCoupons = coupons.filter((c) => c.kind === 'customer' || (c.kind !== 'employee' && Boolean(c.customerName)));
  const selectable = !applied && !staffDiscountRequiresCustomer;

  const renderGroup = (list: MyRetailDiscountCoupon[], title: string) =>
    list.length > 0 ? (
      <View style={styles.group}>
        <Text style={[styles.groupTitle, { color: P.muted }]}>{title}</Text>
        {list.map((c) => (
          <CouponRow
            key={c.id}
            c={c}
            selected={false}
            disabled={!selectable || applying}
            onPress={() => onSelect(c.code)}
            palette={P}
          />
        ))}
      </View>
    ) : null;

  if (applied) {
    return (
      <View style={styles.wrap}>
        <View style={[styles.appliedBox, { borderColor: P.leaf, backgroundColor: P.leafSoft }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.appliedTitle, { color: P.leaf }]}>Coupon selected</Text>
            <Text style={[styles.appliedValue, { color: P.ink }]}>{appliedLabel ?? 'Applied'}</Text>
          </View>
          <Pressable onPress={onClear} style={[styles.clearBtn, { backgroundColor: P.ink }]}>
            <Text style={styles.clearBtnTx}>Clear</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {staffDiscountRequiresCustomer ? (
        <Text style={[styles.hint, { color: P.muted }]}>
          Staff coupons need a registered customer with a 10-digit mobile (not walk-in).
        </Text>
      ) : null}
      {applying ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={P.leaf} />
          <Text style={[styles.hint, { color: P.muted, marginTop: 0 }]}>Applying…</Text>
        </View>
      ) : null}
      {renderGroup(employeeCoupons, 'Staff coupons — tap to apply')}
      {renderGroup(customerCoupons, 'Customer coupons — tap to apply')}
      {!staffDiscountRequiresCustomer && coupons.length === 0 ? (
        <Text style={[styles.hint, { color: P.muted }]}>No coupons available for this sale.</Text>
      ) : null}
      {error ? <Text style={[styles.err, { color: P.bad }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 10 },
  group: { gap: 8, marginBottom: 12 },
  groupTitle: { fontSize: 12, fontWeight: '600', marginBottom: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rowTitle: { fontSize: 15, fontWeight: '800' },
  rowSub: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  rowMeta: { fontSize: 11, fontWeight: '700' },
  hint: { fontSize: 12, lineHeight: 17, marginBottom: 8 },
  err: { fontSize: 13, fontWeight: '600', marginTop: 6 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  appliedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  appliedTitle: { fontSize: 12, fontWeight: '700' },
  appliedValue: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  clearBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12 },
  clearBtnTx: { color: '#fff', fontSize: 13, fontWeight: '800' },
});
