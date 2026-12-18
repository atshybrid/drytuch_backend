import React, { useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { resolveLotCode } from '../../lib/stock-lot-labels';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInr } from '../../lib/format';
import { imageSourceUri } from '../../lib/media-url';
import type { BranchStockItem } from '../../screens/manufacturing/stock/stock-types';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { MfgIcon } from '../mfg-icons';
import {
  daysUntilExpiry,
  formatExpiryCountdown,
  formatExpiryDateLabel,
  isExpiryUrgent,
  minDaysUntilExpiry,
  STOCK_EXPIRY_WARN_DAYS,
} from '../../lib/stock-expiry';
import {
  formatBranchProductDisplayName,
  formatBranchStockQty,
  stockThumbHue,
} from '../../lib/stock-display';

export type StockHubTab = 'inventory' | 'request' | 'received' | 'return' | 'damages';
export type DepotStockHubTab = 'inventory' | 'outlets' | 'factory';
export type StockSmartFilter = 'all' | 'low' | 'out';

type HubTabDef<T extends string> = { id: T; label: string };

export function StockScreenAppBar<T extends string = StockHubTab>({
  search,
  onSearchChange,
  onScanPress,
  onBack,
  hubTab,
  onHubTabChange,
  filter,
  onFilterChange,
  counts,
  showInventoryFilters = true,
  hubTabs: hubTabsProp,
}: {
  search: string;
  onSearchChange: (q: string) => void;
  onScanPress?: () => void;
  onBack?: () => void;
  hubTab: T;
  onHubTabChange: (t: T) => void;
  filter: StockSmartFilter;
  onFilterChange: (f: StockSmartFilter) => void;
  counts: { all: number; low: number; out: number };
  showInventoryFilters?: boolean;
  hubTabs?: HubTabDef<T>[];
}) {
  const insets = useSafeAreaInsets();
  const hubTabs: HubTabDef<T>[] = hubTabsProp ?? ([
    { id: 'inventory' as T, label: 'On hand' },
    { id: 'request' as T, label: 'Request' },
    { id: 'received' as T, label: 'Received' },
    { id: 'return' as T, label: 'Return' },
    { id: 'damages' as T, label: 'Damages' },
  ] as HubTabDef<T>[]);

  const stockFilters: Array<{ id: StockSmartFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'low', label: 'Low', count: counts.low },
    { id: 'out', label: 'Out', count: counts.out },
  ];

  return (
    <View style={[styles.chrome, { paddingTop: insets.top + spacing.xs }]}>
      <View style={styles.chromeRow}>
        {onBack ? (
          <Pressable onPress={onBack} style={styles.iconBtn} hitSlop={10} accessibilityLabel="Go back">
            <View style={styles.backChevron}>
              <MfgIcon name="chevron-right" size={22} color={TRADE_DESK.text} />
            </View>
          </Pressable>
        ) : (
          <View style={styles.iconBtnPlaceholder} />
        )}
        <View style={styles.searchBox}>
          <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
          <TextInput
            value={search}
            onChangeText={onSearchChange}
            placeholder="Search name or SKU"
            placeholderTextColor={TRADE_DESK.meta}
            style={styles.searchInput}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {onScanPress ? (
            <Pressable onPress={onScanPress} hitSlop={8} accessibilityLabel="Scan barcode">
              <MfgIcon name="scan" size={22} color={TRADE_DESK.forest} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hubRow}>
        {hubTabs.map((t) => {
          const active = hubTab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => onHubTabChange(t.id)}
              style={[styles.hubPill, active && styles.hubPillActive]}
            >
              <Text style={[styles.hubPillText, active && styles.hubPillTextActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {showInventoryFilters ? (
        <View style={styles.filterRow}>
          {stockFilters.map((f) => {
            const active = filter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => onFilterChange(f.id)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {f.label}
                  <Text style={styles.filterCount}> {f.count}</Text>
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export function StockListHeaderStats({
  skuCount,
  counterQty,
  qtyLabel = 'Branch on hand',
  alwaysShow,
}: {
  skuCount: number;
  counterQty: number;
  qtyLabel?: string;
  /** Show stats even when skuCount is 0 (e.g. depot brand catalog) */
  alwaysShow?: boolean;
}) {
  if (skuCount <= 0 && !alwaysShow) return null;
  return (
    <View style={styles.statsRow}>
      <View style={styles.statCell}>
        <Text style={styles.statValue}>{skuCount}</Text>
        <Text style={styles.statLabel}>SKUs</Text>
      </View>
      <View style={styles.statDivider} />
      <View style={styles.statCell}>
        <Text style={[styles.statValue, { color: TRADE_DESK.forest }]}>
          {counterQty.toLocaleString('en-IN')}
        </Text>
        <Text style={styles.statLabel}>{qtyLabel}</Text>
      </View>
    </View>
  );
}

export function StockOutletListCard({
  code,
  name,
  skuCount,
  totalQty,
  onPress,
}: {
  code: string;
  name: string;
  skuCount: number;
  totalQty: number;
  onPress: () => void;
}) {
  const out = totalQty <= 0;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, { borderLeftColor: TRADE_DESK.forest }, pressed && { opacity: 0.97 }]}
    >
      <View style={styles.thumbPlaceholder}>
        <MfgIcon name="business" size={26} color={TRADE_DESK.forest} />
      </View>
      <View style={[styles.cardBody, { flex: 1 }]}>
        <View style={styles.cardTitleRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.productName} numberOfLines={1}>{name}</Text>
            <Text style={styles.variantName} numberOfLines={1}>{code}</Text>
          </View>
          <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.muted} />
        </View>
        <View style={styles.cardFooter}>
          <Text style={[styles.qtyValue, out && styles.qtyOut]}>{Math.round(totalQty).toLocaleString('en-IN')}</Text>
          <Text style={styles.variantName}>{skuCount} SKU</Text>
        </View>
      </View>
    </Pressable>
  );
}

/** One-line actionable hint — replaces tall banners */
export function StockInlineHint({ message }: { message: string }) {
  if (!message.trim()) return null;
  return (
    <View style={styles.hintBar}>
      <MfgIcon name="info" size={16} color="#5D4037" />
      <Text style={styles.hintText} numberOfLines={3}>{message}</Text>
    </View>
  );
}

function ProductThumb({ uri, variantId }: { uri?: string; variantId: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolved = imgFailed ? null : imageSourceUri(uri);
  const hue = stockThumbHue(variantId);
  if (resolved) {
    return (
      <Image
        source={{ uri: resolved }}
        style={styles.thumbImg}
        resizeMode="cover"
        onError={() => setImgFailed(true)}
      />
    );
  }
  return (
    <View style={[styles.thumbPlaceholder, { backgroundColor: `hsl(${hue},42%,94%)` }]}>
      <MfgIcon name="inventory" size={28} color={`hsl(${hue},48%,32%)`} />
    </View>
  );
}

export function StockInventoryListCard({
  item,
  threshold,
}: {
  item: BranchStockItem;
  threshold: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const counterQty = item.outletQuantity ?? item.quantity;
  const out = counterQty <= 0;
  const low = !out && (item.lowStock || counterQty < threshold);
  const sell = item.sellingPrice != null && item.sellingPrice > 0 ? item.sellingPrice : null;
  const mrp = item.mrp != null && item.mrp > 0 ? item.mrp : null;
  const price = sell ?? mrp;
  const displayName = formatBranchProductDisplayName(item.productName, {
    brandName: item.brandName,
    variantName: item.variantName,
  });
  const variantLabel = item.variantName?.trim() || item.uom?.trim() || 'Standard pack';
  const accent = out ? '#BDBDBD' : low ? '#E57373' : TRADE_DESK.forest;
  const lots = (item.outletLots ?? []).filter((l) => l.quantityRemaining > 0);
  const showLotSection = lots.length > 0 || counterQty > 0;
  const nearestExpiryDays = minDaysUntilExpiry([
    ...lots.map((l) => l.expiryDate),
    item.expiryDate,
  ]);
  const expiryUrgent = !out && isExpiryUrgent(nearestExpiryDays);
  const cardAccent = expiryUrgent ? '#C62828' : accent;

  return (
    <Pressable
      onPress={() => setExpanded((v) => !v)}
      style={({ pressed }) => [
        styles.card,
        expiryUrgent && styles.cardExpiryUrgent,
        { borderLeftColor: cardAccent },
        pressed && { opacity: 0.97 },
      ]}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
    >
      <ProductThumb uri={item.imageUrl} variantId={item.variantId} />
      <View style={styles.cardBody}>
        <View style={styles.cardTitleRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.productName} numberOfLines={2}>{displayName}</Text>
            <Text style={styles.variantName} numberOfLines={1}>{variantLabel}</Text>
          </View>
          <View style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}>
            <MfgIcon name="chevron-down" size={20} color={TRADE_DESK.muted} />
          </View>
        </View>
        <View style={styles.cardFooter}>
          <View>
            <Text style={[styles.qtyValue, out && styles.qtyOut]}>{formatBranchStockQty(counterQty)}</Text>
          </View>
          <View style={styles.cardEnd}>
            {price != null ? <Text style={styles.price}>{formatInr(price)}</Text> : null}
            {out ? (
              <Text style={styles.badgeOut}>Out</Text>
            ) : expiryUrgent && nearestExpiryDays !== null ? (
              <Text style={styles.badgeExpiry}>
                {nearestExpiryDays < 0 ? 'Expired' : `Exp ${nearestExpiryDays}d`}
              </Text>
            ) : low ? (
              <Text style={styles.badgeLow}>Low</Text>
            ) : null}
          </View>
        </View>
        {expiryUrgent && nearestExpiryDays !== null && !expanded ? (
          <View style={styles.expiryAlertBar}>
            <MfgIcon name="warning" size={14} color="#B71C1C" />
            <Text style={styles.expiryAlertText}>
              {formatExpiryCountdown(nearestExpiryDays)} — below {STOCK_EXPIRY_WARN_DAYS} days
            </Text>
          </View>
        ) : null}
        {expanded ? (
          <View style={styles.expandedBlock}>
            {showLotSection ? (
              <>
                <Text style={styles.expandedHeading}>Batch-wise stock</Text>
                {lots.length
                  ? lots.map((lot) => {
                      const lotDays = daysUntilExpiry(lot.expiryDate);
                      const lotUrgent = isExpiryUrgent(lotDays);
                      return (
                        <View
                          key={lot.productionBatchId}
                          style={[styles.lotRow, lotUrgent && styles.lotRowUrgent]}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <View style={styles.lotTitleRow}>
                              <MfgIcon
                                name="inventory"
                                size={14}
                                color={lotUrgent ? '#B71C1C' : TRADE_DESK.forest}
                              />
                              <Text style={styles.lotLabel}>Batch</Text>
                              <Text
                                style={[styles.lotTitle, lotUrgent && styles.lotTitleUrgent]}
                                numberOfLines={2}
                              >
                                {lot.batchNo?.trim() || '—'}
                              </Text>
                            </View>
                            {lot.expiryDate ? (
                              <>
                                <Text
                                  style={[styles.lotSub, lotUrgent && styles.lotSubUrgent]}
                                  numberOfLines={1}
                                >
                                  Exp {formatExpiryDateLabel(lot.expiryDate)}
                                </Text>
                                {lotDays !== null ? (
                                  <Text
                                    style={[styles.lotCountdown, lotUrgent && styles.lotCountdownUrgent]}
                                    numberOfLines={1}
                                  >
                                    {formatExpiryCountdown(lotDays)}
                                  </Text>
                                ) : null}
                              </>
                            ) : null}
                          </View>
                          <Text style={[styles.lotQty, lotUrgent && styles.lotQtyUrgent]}>
                            {formatBranchStockQty(lot.quantityRemaining)}
                          </Text>
                        </View>
                      );
                    })
                  : item.lotNo ? (
                      (() => {
                        const lotDays = daysUntilExpiry(item.expiryDate);
                        const lotUrgent = isExpiryUrgent(lotDays);
                        return (
                          <View style={[styles.lotRow, lotUrgent && styles.lotRowUrgent]}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <View style={styles.lotTitleRow}>
                                <MfgIcon
                                  name="inventory"
                                  size={14}
                                  color={lotUrgent ? '#B71C1C' : TRADE_DESK.forest}
                                />
                                <Text style={styles.lotLabel}>Batch</Text>
                                <Text
                                  style={[styles.lotTitle, lotUrgent && styles.lotTitleUrgent]}
                                  numberOfLines={2}
                                >
                                  {item.batchNo?.trim() || resolveLotCode(item.batchNo, item.lotNo) || '—'}
                                </Text>
                              </View>
                              {item.expiryDate ? (
                                <>
                                  <Text
                                    style={[styles.lotSub, lotUrgent && styles.lotSubUrgent]}
                                    numberOfLines={1}
                                  >
                                    Exp {formatExpiryDateLabel(item.expiryDate)}
                                  </Text>
                                  {lotDays !== null ? (
                                    <Text
                                      style={[styles.lotCountdown, lotUrgent && styles.lotCountdownUrgent]}
                                      numberOfLines={1}
                                    >
                                      {formatExpiryCountdown(lotDays)}
                                    </Text>
                                  ) : null}
                                </>
                              ) : null}
                            </View>
                            <Text style={[styles.lotQty, lotUrgent && styles.lotQtyUrgent]}>
                              {formatBranchStockQty(counterQty)}
                            </Text>
                          </View>
                        );
                      })()
                    ) : (
                      <Text style={styles.lotSub}>
                        {formatBranchStockQty(counterQty)} on hand — pull to refresh if batches are missing.
                      </Text>
                    )}
              </>
            ) : (
              <Text style={styles.lotSub}>No stock at this outlet.</Text>
            )}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** @deprecated use StockListHeaderStats */
export function StockSummaryStrip(props: { counter: number }) {
  return <StockListHeaderStats skuCount={0} counterQty={props.counter} />;
}

const styles = StyleSheet.create({
  chrome: {
    backgroundColor: TRADE_DESK.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
    paddingBottom: spacing.sm,
  },
  chromeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  iconBtn: { padding: 4 },
  iconBtnPlaceholder: { width: 30 },
  backChevron: { transform: [{ rotate: '180deg' }] },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: TRADE_DESK.bg,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: TRADE_DESK.text,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
  },
  hubRow: { flexDirection: 'row', gap: 8, paddingHorizontal: spacing.md, paddingVertical: 4 },
  hubPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: TRADE_DESK.bg,
  },
  hubPillActive: { backgroundColor: TRADE_DESK.forest },
  hubPillText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted },
  hubPillTextActive: { color: '#fff' },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingTop: 4,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: TRADE_DESK.bg,
  },
  filterChipActive: { backgroundColor: '#E8F5E9' },
  filterChipText: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted },
  filterChipTextActive: { color: TRADE_DESK.forest },
  filterCount: { fontWeight: '600', color: TRADE_DESK.meta },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  statCell: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, height: 28, backgroundColor: TRADE_DESK.divider },
  statValue: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text },
  statLabel: { fontSize: 10, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2, textTransform: 'uppercase' },
  hintBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: '#FFF8E1',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#FFE082',
  },
  hintText: { flex: 1, fontSize: 12, lineHeight: 17, color: '#5D4037', fontWeight: '500' },
  card: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderLeftWidth: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    flexWrap: 'wrap',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
      },
      android: { elevation: 2 },
    }),
  },
  cardExpiryUrgent: {
    backgroundColor: '#FFF5F5',
    borderColor: '#FECACA',
  },
  thumbImg: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.bg,
  },
  thumbPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, minWidth: 0 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  productName: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  variantName: { fontSize: 13, fontWeight: '600', color: TRADE_DESK.forest, marginTop: 2 },
  sku: { fontSize: 11, fontWeight: '500', color: TRADE_DESK.muted, marginTop: 2, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  qtyValue: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text },
  qtyUom: { fontSize: 13, fontWeight: '600', color: TRADE_DESK.muted },
  qtyOut: { color: TRADE_DESK.muted },
  factoryLine: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.forest, marginTop: 2 },
  cardEnd: { alignItems: 'flex-end' },
  price: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  badgeOut: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '800',
    color: '#757575',
    backgroundColor: '#F5F5F5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  badgeLow: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '800',
    color: '#C62828',
    backgroundColor: '#FFEBEE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  badgeExpiry: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '800',
    color: '#B71C1C',
    backgroundColor: '#FFCDD2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  expiryAlertBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
    borderRadius: 8,
    backgroundColor: '#FFEBEE',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#EF9A9A',
  },
  expiryAlertText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#B71C1C',
    lineHeight: 15,
  },
  expandedBlock: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
    gap: 6,
  },
  expandedHeading: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: TRADE_DESK.muted,
  },
  lotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: spacing.xs,
    borderRadius: 8,
  },
  lotRowUrgent: {
    backgroundColor: '#FFEBEE',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#EF9A9A',
  },
  lotTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0, flexWrap: 'wrap' },
  lotLabel: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted, textTransform: 'uppercase' },
  lotTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: TRADE_DESK.text, minWidth: 72 },
  lotTitleUrgent: { color: '#B71C1C' },
  lotSub: { fontSize: 11, fontWeight: '500', color: TRADE_DESK.muted, marginTop: 1 },
  lotSubUrgent: { color: '#C62828' },
  lotCountdown: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.forest, marginTop: 2 },
  lotCountdownUrgent: { color: '#B71C1C' },
  lotQty: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.forest, fontVariant: ['tabular-nums'] },
  lotQtyUrgent: { color: '#B71C1C' },
});
