import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MfgIcon } from './mfg-icons';
import { StockStatusBadge } from './stock-ui';
import { TRADE_DESK } from '../theme/mfg-tokens';
import { spacing } from '../theme/design-tokens';

const cardShadow = Platform.select({
  ios: { shadowColor: '#1F2A22', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  android: { elevation: 2 },
  default: {},
});
import type { StockRequest } from '../screens/manufacturing/stock/stock-types';
import { effectiveDispatchedQty } from '../screens/manufacturing/stock/stock-receive-utils';
import {
  canReceiveBranchStockRequest,
  icPlantLegAtDepot,
  icPlantLegInTransit,
  isStockRequestInTransit,
} from '../screens/manufacturing/stock/stock-inbound-utils';

export type InboundTab = 'pending' | 'transit' | 'completed' | 'all';

export function StockInboundStickyAppBar({
  branchName,
  search,
  onSearchChange,
  onBack,
  title = 'Stock received',
}: {
  branchName: string;
  search: string;
  onSearchChange: (v: string) => void;
  onBack?: () => void;
  title?: string;
}) {
  return (
    <View style={styles.stickyAppBar}>
      <View style={styles.appBarTop}>
        {onBack ? (
          <Pressable onPress={onBack} style={styles.appBarBack} hitSlop={10} accessibilityLabel="Go back">
            <View style={styles.backChevron}>
              <MfgIcon name="chevron-down" size={20} color={TRADE_DESK.text} />
            </View>
          </Pressable>
        ) : null}
        <Text style={styles.appBarTitle} numberOfLines={1}>{title}</Text>
        <View style={styles.branchChipCompact}>
          <MfgIcon name="business" size={12} color={TRADE_DESK.forest} />
          <Text style={styles.branchChipCompactText} numberOfLines={1}>{branchName}</Text>
        </View>
      </View>
      <View style={styles.appBarSearch}>
        <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
        <TextInput
          value={search}
          onChangeText={onSearchChange}
          placeholder="Request ID or product"
          placeholderTextColor={TRADE_DESK.meta}
          style={styles.appBarSearchInput}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>
    </View>
  );
}

export function StockInboundTabs({
  counts,
  active,
  onChange,
}: {
  counts: Record<InboundTab, number>;
  active: InboundTab;
  onChange: (t: InboundTab) => void;
}) {
  const tabs: Array<{ id: InboundTab; label: string }> = [
    { id: 'pending', label: `Pending (${counts.pending})` },
    { id: 'transit', label: `In transit (${counts.transit})` },
    { id: 'completed', label: `Completed (${counts.completed})` },
    { id: 'all', label: `All (${counts.all})` },
  ];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
      {tabs.map((tab) => {
        const on = active === tab.id;
        return (
          <Pressable key={tab.id} onPress={() => onChange(tab.id)} style={[styles.tab, on && styles.tabOn]}>
            <Text style={[styles.tabText, on && styles.tabTextOn]} numberOfLines={1}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function lineDisplayName(l: { productName?: string; variantName?: string }) {
  const name = (l.productName ?? '').trim();
  const variant = (l.variantName ?? '').trim();
  if (name && variant && !name.toLowerCase().includes(variant.toLowerCase())) {
    return `${name} · ${variant}`;
  }
  return name || variant || 'Product';
}

function lineQty(req: StockRequest): number {
  const inTransit = isStockRequestInTransit(req);
  const lines = req.dispatchLines?.length ? req.dispatchLines : req.lines ?? [];
  return lines.reduce((s, l) => {
    const row = l as Record<string, unknown>;
    const qty = effectiveDispatchedQty(row, inTransit ? { inTransit: false } : undefined);
    if (qty > 0) return s + qty;
    if (inTransit) {
      const requested = Math.max(Number(row.quantity ?? row.requestedQty ?? 0), 0);
      return s + requested;
    }
    return s + effectiveDispatchedQty(row, { inTransit });
  }, 0);
}

function lineCount(req: StockRequest): number {
  const lines = req.dispatchLines?.length ? req.dispatchLines : req.lines ?? [];
  const inTransit = isStockRequestInTransit(req);
  return lines.filter((l) => {
    const row = l as Record<string, unknown>;
    const q = effectiveDispatchedQty(row, inTransit ? { inTransit: false } : undefined);
    if (q > 0) return true;
    if (inTransit) return Math.max(Number(row.quantity ?? row.requestedQty ?? 0), 0) > 0;
    return effectiveDispatchedQty(row, { inTransit }) > 0;
  }).length;
}

export function StockInboundRequestCard({
  req,
  onPress,
}: {
  req: StockRequest;
  onPress: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const allLines = req.dispatchLines?.length ? req.dispatchLines : req.lines ?? [];
  const items = expanded ? allLines : allLines.slice(0, 3);
  const total = lineCount(req);
  const qty = lineQty(req);
  const canReceive = canReceiveBranchStockRequest(req);
  const inTransit = isStockRequestInTransit(req);
  const actionLabel =
    canReceive ? 'Receive' : req.status === 'RECEIVED' ? 'View receipt' : 'View details';
  const transitLabel =
    isStockRequestInTransit(req) &&
    req.status === 'DISPATCHED' &&
    req.stockTransferStatus === 'RECEIVED'
      ? 'At godown — confirm receipt'
      : isStockRequestInTransit(req)
      ? 'In transit · Expected soon'
      : req.status === 'RECEIVED'
        ? 'Received at branch'
        : icPlantLegAtDepot(req)
          ? 'At company depot — outlet dispatch pending'
          : icPlantLegInTransit(req)
            ? 'On the way to company depot'
            : req.status === 'APPROVED' && req.linkedInterCompanyPo
              ? 'HQ approved — awaiting factory bill & delivery'
              : req.status === 'APPROVED'
          ? 'HQ approved — depot dispatch pending'
          : req.status === 'DISPATCHED'
            ? 'On the way to branch'
            : 'Processing at HQ';

  return (
    <Pressable onPress={onPress} style={styles.card} accessibilityRole="button">
      <View style={styles.cardTop}>
        <View style={[styles.iconBox, { backgroundColor: TRADE_DESK.heroBg }]}>
          <MfgIcon name="archive" size={20} color={TRADE_DESK.forest} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.reqNo}>{req.requestNo ?? req.id.slice(0, 8)}</Text>
          <Text style={styles.reqDate}>
            Requested {req.createdAt ? new Date(req.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
          </Text>
        </View>
        <StockStatusBadge status={req.status} />
        <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.muted} />
      </View>
      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <MfgIcon name="cube" size={14} color="#2563eb" />
          <Text style={styles.statVal}>{total} Items</Text>
        </View>
        <View style={styles.stat}>
          <MfgIcon name="document" size={14} color="#0891b2" />
          <Text style={styles.statVal}>{qty} Total qty</Text>
        </View>
        <View style={styles.stat}>
          <MfgIcon name="truck" size={14} color="#16a34a" />
          <Text style={styles.statValSmall}>{transitLabel}</Text>
        </View>
      </View>
      {total > 0 ? (
        <View style={styles.itemsHeader}>
          <Pressable onPress={() => setExpanded((e) => !e)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={styles.itemsTitle}>Items ({total})</Text>
            <View style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}>
              <MfgIcon name="chevron-down" size={16} color={TRADE_DESK.muted} />
            </View>
          </Pressable>
          <Text style={styles.receiveLink}>{actionLabel}</Text>
        </View>
      ) : null}
      {expanded || items.length > 0
        ? items.map((l, idx) => (
            <View key={`${l.variantId}-${idx}`} style={styles.itemRow}>
              <View style={styles.thumb}>
                <MfgIcon name="cube" size={18} color={TRADE_DESK.muted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName} numberOfLines={2}>{lineDisplayName(l)}</Text>
                <Text style={styles.itemMeta}>
                  Qty {effectiveDispatchedQty(l as Record<string, unknown>, { inTransit })}
                </Text>
              </View>
            </View>
          ))
        : null}
      {!expanded && total > 3 ? (
        <Pressable onPress={() => setExpanded(true)} hitSlop={6}>
          <Text style={styles.more}>+ {total - 3} more items · tap to expand</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export function StockInboundSearch({ value, onChangeText }: { value: string; onChangeText: (v: string) => void }) {
  return (
    <View style={styles.searchRow}>
      <MfgIcon name="search" size={18} color={TRADE_DESK.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="Search by request ID or product name"
        placeholderTextColor={TRADE_DESK.muted}
        style={styles.searchInput}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stickyAppBar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    backgroundColor: TRADE_DESK.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
    ...cardShadow,
  },
  appBarTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  appBarBack: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  backChevron: { transform: [{ rotate: '90deg' }] },
  appBarTitle: { flex: 1, fontSize: 18, fontWeight: '800', color: TRADE_DESK.text },
  branchChipCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 108,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.forestMuted,
  },
  branchChipCompactText: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.forest, flex: 1 },
  appBarSearch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: 12,
  },
  appBarSearchInput: { flex: 1, paddingVertical: 11, color: TRADE_DESK.text, fontWeight: '600', fontSize: 15 },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.md, paddingRight: spacing.lg, paddingLeft: spacing.lg },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.card,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  tabOn: { backgroundColor: TRADE_DESK.heroBg, borderColor: TRADE_DESK.forestMuted },
  tabText: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.muted },
  tabTextOn: { color: TRADE_DESK.forest },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TRADE_DESK.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    paddingHorizontal: 14,
    marginBottom: spacing.md,
  },
  searchInput: { flex: 1, paddingVertical: 12, color: TRADE_DESK.text, fontWeight: '600' },
  card: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    padding: 14,
    marginBottom: 12,
    marginHorizontal: spacing.lg,
    ...cardShadow,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  reqNo: { fontWeight: '800', color: TRADE_DESK.text, fontSize: 15 },
  reqDate: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 2 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: TRADE_DESK.bg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  statVal: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.text },
  statValSmall: { fontSize: 10, fontWeight: '600', color: TRADE_DESK.text, maxWidth: 120 },
  itemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 },
  itemsTitle: { fontWeight: '800', color: TRADE_DESK.text },
  receiveLink: { color: TRADE_DESK.forest, fontWeight: '800', fontSize: 12 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: { fontWeight: '700', color: TRADE_DESK.text, fontSize: 13 },
  itemMeta: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 2 },
  more: { textAlign: 'center', color: TRADE_DESK.muted, fontSize: 12, marginTop: 8 },
});
