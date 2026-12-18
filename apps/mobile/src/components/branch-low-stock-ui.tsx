import React from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon } from './mfg-icons';
import { TRADE_DESK } from '../theme/mfg-tokens';
import { spacing } from '../theme/design-tokens';
import { imageSourceUri } from '../lib/media-url';

export type LowStockRow = {
  variantId: string;
  productName: string;
  variantName?: string;
  quantity: number;
  imageUrl?: string;
};

export type LowStockFilter = 'all' | 'low' | 'out';

function stockLevel(qty: number, threshold: number) {
  if (qty <= 0) return 'out' as const;
  if (qty < threshold) return 'low' as const;
  return 'ok' as const;
}

export function LowStockHeader({ onBack }: { onBack: () => void }) {
  return (
    <View style={[styles.header, { paddingTop: spacing.sm }]}>
      <Pressable onPress={onBack} style={styles.backBtn} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
        <View style={styles.backChevron}>
          <MfgIcon name="chevron-down" size={22} color={TRADE_DESK.text} />
        </View>
        <Text style={styles.backLbl}>Back</Text>
      </Pressable>
      <Text style={styles.headerTitle}>Stock alerts</Text>
      <Text style={styles.headerSub}>Reorder before you run out at branch</Text>
    </View>
  );
}

export function LowStockSummaryHero({
  totalSkus,
  lowCount,
  outCount,
  threshold,
  deficitUnits,
}: {
  totalSkus: number;
  lowCount: number;
  outCount: number;
  threshold: number;
  deficitUnits: number;
}) {
  return (
    <LinearGradient
      colors={[TRADE_DESK.forestDeep, TRADE_DESK.forest, TRADE_DESK.forestMuted]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.hero}
    >
      <View style={styles.heroOrb} />
      <View style={styles.heroTop}>
        <View style={styles.heroIconWrap}>
          <MfgIcon name="inventory" size={24} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroEyebrow}>ATTENTION NEEDED</Text>
          <Text style={styles.heroTitle}>{totalSkus} SKU{totalSkus === 1 ? '' : 's'} to reorder</Text>
          <Text style={styles.heroSub}>Minimum healthy level · {threshold} units per SKU</Text>
        </View>
      </View>
      <View style={styles.heroStats}>
        <View style={styles.heroStat}>
          <Text style={styles.heroStatVal}>{lowCount}</Text>
          <Text style={styles.heroStatLbl}>Running low</Text>
        </View>
        <View style={styles.heroStatDivider} />
        <View style={styles.heroStat}>
          <Text style={[styles.heroStatVal, outCount > 0 && styles.heroStatValWarn]}>{outCount}</Text>
          <Text style={styles.heroStatLbl}>Out of stock</Text>
        </View>
        <View style={styles.heroStatDivider} />
        <View style={styles.heroStat}>
          <Text style={styles.heroStatVal}>{deficitUnits}</Text>
          <Text style={styles.heroStatLbl}>Units to order</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

export function LowStockFilterBar({
  active,
  onChange,
  counts,
}: {
  active: LowStockFilter;
  onChange: (f: LowStockFilter) => void;
  counts: { all: number; low: number; out: number };
}) {
  const tabs: Array<{ id: LowStockFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'low', label: 'Low', count: counts.low },
    { id: 'out', label: 'Out', count: counts.out },
  ];
  return (
    <View style={styles.filterBar}>
      {tabs.map((tab) => {
        const on = active === tab.id;
        return (
          <Pressable
            key={tab.id}
            onPress={() => onChange(tab.id)}
            style={[styles.filterChip, on && styles.filterChipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.filterChipText, on && styles.filterChipTextOn]}>{tab.label}</Text>
            <View style={[styles.filterBadge, on && styles.filterBadgeOn]}>
              <Text style={[styles.filterBadgeText, on && styles.filterBadgeTextOn]}>{tab.count}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function LowStockItemCard({
  item,
  threshold,
  onPress,
}: {
  item: LowStockRow;
  threshold: number;
  onPress: () => void;
}) {
  const level = stockLevel(item.quantity, threshold);
  const deficit = Math.max(threshold - item.quantity, 0);
  const fillPct = threshold > 0 ? Math.min(100, Math.round((item.quantity / threshold) * 100)) : 0;
  const isOut = level === 'out';

  const barColor = isOut ? TRADE_DESK.alert : TRADE_DESK.earth;
  const badgeBg = isOut ? '#FFEBEE' : '#FBF6EC';
  const badgeColor = isOut ? TRADE_DESK.alert : TRADE_DESK.earth;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.itemCard,
        isOut && styles.itemCardOut,
        pressed && { opacity: 0.96, transform: [{ scale: 0.995 }] },
      ]}
      accessibilityRole="button"
      accessibilityHint="Add to stock request"
    >
      <View style={styles.itemThumb}>
        {imageSourceUri(item.imageUrl) ? (
          <Image source={{ uri: imageSourceUri(item.imageUrl)! }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
        ) : (
          <MfgIcon name="cube" size={26} color={TRADE_DESK.muted} />
        )}
      </View>
      <View style={styles.itemBody}>
        <View style={styles.itemTitleRow}>
          <Text style={styles.itemName} numberOfLines={2}>{item.productName}</Text>
          <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
            <Text style={[styles.statusBadgeText, { color: badgeColor }]}>{isOut ? 'OUT' : 'LOW'}</Text>
          </View>
        </View>
        {item.variantName ? (
          <Text style={styles.itemVariant} numberOfLines={1}>{item.variantName}</Text>
        ) : null}
        <View style={styles.meterTrack}>
          <View style={[styles.meterFill, { width: `${fillPct}%`, backgroundColor: barColor }]} />
        </View>
        <View style={styles.itemMetaRow}>
          <Text style={styles.itemQty}>
            <Text style={styles.itemQtyNum}>{item.quantity}</Text>
            <Text style={styles.itemQtyLbl}> / {threshold} units</Text>
          </Text>
          {deficit > 0 ? (
            <Text style={styles.itemDeficit}>Need +{deficit}</Text>
          ) : null}
        </View>
      </View>
      <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.meta} />
    </Pressable>
  );
}

export function LowStockEmpty({ filter }: { filter: LowStockFilter }) {
  const msg =
    filter === 'out'
      ? 'No out-of-stock SKUs — shelves are covered.'
      : filter === 'low'
        ? 'No low-stock SKUs in this filter.'
        : 'All SKUs are above threshold. Great branch hygiene.';
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <MfgIcon name="check" size={28} color={TRADE_DESK.positive} />
      </View>
      <Text style={styles.emptyTitle}>You&apos;re in good shape</Text>
      <Text style={styles.emptySub}>{msg}</Text>
    </View>
  );
}

export function LowStockFooter({
  lineCount,
  deficitUnits,
  filterLabel,
  onRequest,
  disabled,
}: {
  lineCount: number;
  deficitUnits: number;
  filterLabel?: string;
  onRequest: () => void;
  disabled?: boolean;
}) {
  const insets = useSafeAreaInsets();
  if (lineCount <= 0) return null;
  return (
    <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.footerHint}>
        <MfgIcon name="truck" size={18} color={TRADE_DESK.forest} />
        <Text style={styles.footerHintText}>
          {filterLabel
            ? `${filterLabel}: ${lineCount} SKU${lineCount === 1 ? '' : 's'} · ~${deficitUnits} units`
            : `${lineCount} SKU${lineCount === 1 ? '' : 's'} · ~${deficitUnits} units to reach min`}
        </Text>
      </View>
      <Pressable
        onPress={onRequest}
        disabled={disabled}
        style={({ pressed }) => [
          styles.footerBtn,
          pressed && !disabled && { opacity: 0.92 },
          disabled && { opacity: 0.5 },
        ]}
        accessibilityRole="button"
      >
        <MfgIcon name="add" size={20} color="#fff" />
        <Text style={styles.footerBtnText}>Create stock request</Text>
      </Pressable>
    </View>
  );
}

export function filterLowStockItems(items: LowStockRow[], filter: LowStockFilter, threshold: number) {
  const sorted = [...items].sort((a, b) => {
    const la = stockLevel(a.quantity, threshold);
    const lb = stockLevel(b.quantity, threshold);
    if (la === 'out' && lb !== 'out') return -1;
    if (lb === 'out' && la !== 'out') return 1;
    return a.quantity - b.quantity;
  });
  if (filter === 'out') return sorted.filter((i) => i.quantity <= 0);
  if (filter === 'low') return sorted.filter((i) => i.quantity > 0 && i.quantity < threshold);
  return sorted;
}

export function lowStockCounts(items: LowStockRow[], threshold: number) {
  const out = items.filter((i) => i.quantity <= 0).length;
  const low = items.filter((i) => i.quantity > 0 && i.quantity < threshold).length;
  return { all: items.length, low, out };
}

export function lowStockDeficitUnits(items: LowStockRow[], threshold: number) {
  return items.reduce((sum, i) => sum + Math.max(threshold - i.quantity, 0), 0);
}

/** Suggested request qty per line to reach branch minimum. */
export function lowStockSeedCart(items: LowStockRow[], threshold: number) {
  return items.map((i) => ({
    variantId: i.variantId,
    qty: Math.max(threshold - i.quantity, 1),
  }));
}

export type LowStockListRender = ListRenderItemInfo<LowStockRow>;

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#1F2A22',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  android: { elevation: 2 },
  default: {},
});

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginBottom: spacing.md },
  backChevron: { transform: [{ rotate: '90deg' }] },
  backLbl: { fontSize: 15, fontWeight: '600', color: TRADE_DESK.text },
  headerTitle: { fontSize: 26, fontWeight: '800', letterSpacing: -0.4, color: TRADE_DESK.text },
  headerSub: { fontSize: 13, fontWeight: '500', color: TRADE_DESK.muted, marginTop: 4 },
  hero: {
    marginHorizontal: spacing.lg,
    borderRadius: 18,
    padding: spacing.lg,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  heroOrb: {
    position: 'absolute',
    right: -30,
    top: -20,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  heroTop: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8, color: 'rgba(255,255,255,0.75)' },
  heroTitle: { fontSize: 20, fontWeight: '800', color: '#fff', marginTop: 4, letterSpacing: -0.3 },
  heroSub: { fontSize: 12, fontWeight: '500', color: 'rgba(255,255,255,0.7)', marginTop: 6 },
  heroStats: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 14,
    paddingVertical: spacing.sm,
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.15)' },
  heroStatVal: { fontSize: 20, fontWeight: '800', color: '#fff' },
  heroStatValWarn: { color: '#FFCDD2' },
  heroStatLbl: { fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  filterBar: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  filterChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  filterChipOn: {
    backgroundColor: TRADE_DESK.heroBg,
    borderColor: TRADE_DESK.forestMuted,
  },
  filterChipText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted },
  filterChipTextOn: { color: TRADE_DESK.forest },
  filterBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  filterBadgeOn: { backgroundColor: TRADE_DESK.forest },
  filterBadgeText: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.textSecondary },
  filterBadgeTextOn: { color: '#fff' },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    ...cardShadow,
  },
  itemCardOut: {
    borderColor: 'rgba(198, 40, 40, 0.22)',
    backgroundColor: '#FFFBFA',
  },
  itemThumb: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemBody: { flex: 1, minWidth: 0 },
  itemTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  itemName: { flex: 1, fontSize: 15, fontWeight: '700', color: TRADE_DESK.text, lineHeight: 20 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  itemVariant: { fontSize: 12, fontWeight: '500', color: TRADE_DESK.muted, marginTop: 2 },
  meterTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: TRADE_DESK.divider,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  meterFill: { height: '100%', borderRadius: 3 },
  itemMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  itemQty: { fontSize: 12 },
  itemQtyNum: { fontWeight: '800', fontSize: 14, color: TRADE_DESK.text },
  itemQtyLbl: { fontWeight: '500', color: TRADE_DESK.muted },
  itemDeficit: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.forest },
  empty: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.xxxl },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: TRADE_DESK.kpi.sales.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text },
  emptySub: { fontSize: 13, color: TRADE_DESK.muted, textAlign: 'center', marginTop: 8, lineHeight: 19 },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.bg,
  },
  footerHint: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.sm },
  footerHintText: { flex: 1, fontSize: 12, fontWeight: '600', color: TRADE_DESK.textSecondary },
  footerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: TRADE_DESK.forest,
    borderRadius: 14,
    paddingVertical: 16,
    ...Platform.select({
      ios: { shadowColor: TRADE_DESK.forestDeep, shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 3 },
      default: {},
    }),
  },
  footerBtnText: { fontSize: 16, fontWeight: '800', color: '#fff' },
});
