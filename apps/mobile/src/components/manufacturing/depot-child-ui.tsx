import React from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcon, type MaterialIconName } from '../material-icon';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import type { PoProgressStep, PoStatusTone } from '../../lib/depot-po-steps';
import {
  poActiveStep,
  poProgressFlags,
  poStatusLabel,
  poStatusTone,
} from '../../lib/depot-po-steps';

const cardShadow = {
  shadowColor: '#1F2A22',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06,
  shadowRadius: 8,
  elevation: 2,
};

export function DepotChildScreen({
  eyebrow,
  title,
  right,
}: {
  eyebrow?: string;
  title: string;
  right?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screenHead, { paddingTop: insets.top + spacing.sm }]}>
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
      <View style={styles.titleRow}>
        <Text style={styles.title}>{title}</Text>
        {right}
      </View>
    </View>
  );
}

export function DepotPillTabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ id: T; label: string }>;
}) {
  return (
    <View style={styles.pillWrap}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            style={[styles.pill, on && styles.pillOn]}
          >
            <Text style={[styles.pillText, on && styles.pillTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function DepotKpiPair({
  left,
  right,
}: {
  left: { label: string; value: string; variant?: 'forest' | 'surface' };
  right: { label: string; value: string; variant?: 'forest' | 'surface' };
}) {
  return (
    <View style={styles.kpiRow}>
      <View style={[styles.kpiCard, left.variant === 'forest' ? styles.kpiForest : styles.kpiSurface]}>
        <Text style={[styles.kpiLabel, left.variant === 'forest' && styles.kpiLabelOnDark]}>{left.label}</Text>
        <Text style={[styles.kpiValue, left.variant === 'forest' && styles.kpiValueOnDark]}>{left.value}</Text>
      </View>
      <View style={[styles.kpiCard, right.variant === 'forest' ? styles.kpiForest : styles.kpiSurface]}>
        <Text style={[styles.kpiLabel, right.variant === 'forest' && styles.kpiLabelOnDark]}>{right.label}</Text>
        <Text style={[styles.kpiValue, right.variant === 'forest' && styles.kpiValueOnDark]}>{right.value}</Text>
      </View>
    </View>
  );
}

export function DepotNeedsActionCard({
  items,
  onPress,
}: {
  items: Array<{ id: string; title: string; subtitle: string; tone?: 'warn' | 'info' }>;
  onPress: (id: string) => void;
}) {
  if (!items.length) return null;
  return (
    <View style={[styles.actionCard, cardShadow]}>
      <Text style={styles.actionTitle}>Needs your action</Text>
      {items.map((it) => (
        <Pressable key={it.id} onPress={() => onPress(it.id)} style={styles.actionRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionRowTitle}>{it.title}</Text>
            <Text style={styles.actionRowSub}>{it.subtitle}</Text>
          </View>
          <MaterialIcon name="chevron-right" size={22} color={TRADE_DESK.muted} />
        </Pressable>
      ))}
    </View>
  );
}

export function DepotDueBanner({ label, amount, meta }: { label: string; amount: number; meta?: string }) {
  if (amount <= 0) return null;
  return (
    <View style={styles.dueCard}>
      <Text style={styles.dueLabel}>{label}</Text>
      <View style={styles.dueRow}>
        <Text style={styles.dueAmount}>{formatInr(amount)}</Text>
        {meta ? <View style={styles.duePill}><Text style={styles.duePillText}>{meta}</Text></View> : null}
      </View>
    </View>
  );
}

export function DepotStatGrid({
  cells,
}: {
  cells: Array<{ label: string; value: string; hint?: string; alert?: boolean }>;
}) {
  return (
    <View style={styles.statGrid}>
      {cells.map((c) => (
        <View key={c.label} style={[styles.statCell, cardShadow]}>
          <Text style={styles.statLabel}>{c.label}</Text>
          <Text style={[styles.statValue, c.alert && { color: TRADE_DESK.earth }]}>{c.value}</Text>
          {c.hint ? <Text style={styles.statHint}>{c.hint}</Text> : null}
        </View>
      ))}
    </View>
  );
}

export function DepotQuickActions({
  actions,
}: {
  actions: Array<{ id: string; label: string; icon: MaterialIconName; onPress: () => void }>;
}) {
  return (
    <View style={styles.quickRow}>
      {actions.map((a) => (
        <Pressable key={a.id} onPress={a.onPress} style={styles.quickBtn}>
          <View style={styles.quickIcon}>
            <MaterialIcon name={a.icon} size={22} color={TRADE_DESK.forest} />
          </View>
          <Text style={styles.quickLabel}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const PO_STEPS: PoProgressStep[] = ['ordered', 'approved', 'dispatched', 'received'];
const PO_LABELS: Record<PoProgressStep, string> = {
  ordered: 'Ordered',
  approved: 'Approved',
  dispatched: 'Dispatched',
  received: 'Received',
};

export function DepotPoStepper({ flags }: { flags: Record<PoProgressStep, boolean> }) {
  const current = flags.received ? null : poActiveStep(flags);
  const currentIdx = current ? PO_STEPS.indexOf(current) : PO_STEPS.length;

  return (
    <View style={styles.stepper}>
      {PO_STEPS.map((step, i) => {
        const done = flags.received || i < currentIdx;
        const active = current !== null && step === current;
        return (
          <React.Fragment key={step}>
            <View style={styles.stepItem}>
              <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]} />
              <Text style={[styles.stepLabel, (done || active) && styles.stepLabelOn]} numberOfLines={1}>
                {PO_LABELS[step]}
              </Text>
            </View>
            {i < PO_STEPS.length - 1 ? (
              <View style={[styles.stepLine, done && styles.stepLineDone]} />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const statusPillStyles: Record<PoStatusTone, { bg: string; text: string }> = {
  wait: { bg: '#E8EDE9', text: TRADE_DESK.forest },
  arrived: { bg: '#FDF3E4', text: TRADE_DESK.earth },
  billed: { bg: '#E8EEF8', text: '#2F4F8A' },
  done: { bg: '#E6F2EA', text: TRADE_DESK.positive },
  neutral: { bg: TRADE_DESK.surfaceMuted, text: TRADE_DESK.muted },
};

export function DepotPurchaseOrderCard({
  poNo,
  status,
  orderDate,
  lines,
  invoiceAmount,
  invoiceLabel,
  dispatchNote,
  arrivedAtDepot,
  linkedTransferStatus,
  plantBilled,
  plantBillNo,
  onReceive,
  onPress,
  receiveLabel = 'Receive stock',
}: {
  poNo: string;
  status: string;
  orderDate?: string;
  lines?: Array<{
    productName: string;
    quantityOrdered: number;
    quantityReceived: number;
    quantityPlantBilled?: number;
    rate?: number;
  }>;
  invoiceAmount?: number;
  invoiceLabel?: string;
  dispatchNote?: string;
  arrivedAtDepot?: boolean;
  linkedTransferStatus?: string | null;
  plantBilled?: boolean;
  plantBillNo?: string;
  onReceive?: () => void;
  onPress?: () => void;
  receiveLabel?: string;
}) {
  const lineQty = lines ?? [];
  const progressOpts = { transferStatus: linkedTransferStatus, plantBilled };
  const flags = poProgressFlags(status, lineQty, progressOpts);
  const totalUnits = lineQty.reduce((s, l) => s + l.quantityOrdered, 0);
  const billedUnits = lineQty.reduce((s, l) => s + (l.quantityPlantBilled ?? 0), 0);
  const inwardUnits = lineQty.reduce((s, l) => s + l.quantityReceived, 0);
  const skuCount = lineQty.length;
  const tone = poStatusTone(status, lineQty, { ...progressOpts, arrivedAtDepot });
  const pill = statusPillStyles[tone];
  const statusText = poStatusLabel(status, lineQty, { ...progressOpts, arrivedAtDepot });
  const showReceive = Boolean(
    onReceive &&
      !flags.received &&
      (arrivedAtDepot ||
        linkedTransferStatus === 'DISPATCHED' ||
        linkedTransferStatus === 'IN_TRANSIT'),
  );

  const body = (
    <>
      <View style={styles.purchaseTop}>
        <Text style={styles.purchasePoNo}>{poNo}</Text>
        <View style={[styles.purchaseStatusPill, { backgroundColor: pill.bg }]}>
          <Text style={[styles.purchaseStatusText, { color: pill.text }]}>{statusText}</Text>
        </View>
      </View>
      <Text style={styles.purchaseMeta}>
        {orderDate ?? '—'} · {totalUnits} units · {skuCount} SKU{skuCount === 1 ? '' : 's'}
      </Text>
      {totalUnits > 0 ? (
        <Text style={styles.purchaseProgress}>
          Plant billed {billedUnits}/{totalUnits} · Depot inward {inwardUnits}/{totalUnits}
          {inwardUnits < totalUnits && billedUnits > 0
            ? ' · Stock tab updates after inward'
            : ''}
        </Text>
      ) : null}
      <DepotPoStepper flags={flags} />
      {plantBillNo ? (
        <Text style={styles.purchaseDispatch}>Plant invoice {plantBillNo}</Text>
      ) : null}
      {dispatchNote ? <Text style={styles.purchaseDispatch}>{dispatchNote}</Text> : null}
      {invoiceAmount != null && invoiceAmount > 0 ? (
        <View style={styles.purchaseInvoiceRow}>
          <Text style={styles.purchaseInvoiceLabel}>{invoiceLabel ?? 'Invoice'}</Text>
          <Text style={styles.purchaseInvoiceAmt}>{formatInr(invoiceAmount)}</Text>
        </View>
      ) : null}
      {showReceive ? (
        <Pressable
          style={styles.purchaseReceiveBtn}
          onPress={(e) => {
            e?.stopPropagation?.();
            onReceive?.();
          }}
        >
          <MaterialIcon name="package-variant" size={20} color={TRADE_DESK.primaryDark} />
          <Text style={styles.purchaseReceiveText}>{receiveLabel}</Text>
        </Pressable>
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.purchaseCard, cardShadow, pressed && { opacity: 0.96 }]}
      >
        {body}
      </Pressable>
    );
  }

  return <View style={[styles.purchaseCard, cardShadow]}>{body}</View>;
}

/** Stock tab — replenishment path in one glance. */
export function DepotStockReplenishFlow() {
  const steps = [
    { n: '1', t: 'See stock', d: 'Grid below' },
    { n: '2', t: 'Request PO', d: 'Low / tap SKU' },
    { n: '3', t: 'Plant sale', d: 'Web bill' },
    { n: '4', t: 'Inward', d: 'Purchase' },
    { n: '5', t: 'Collect', d: 'Pay plant' },
  ];
  return (
    <View style={styles.stockFlowCard}>
      <Text style={styles.stockFlowTitle}>Child company stock flow</Text>
      <View style={styles.stockFlowRow}>
        {steps.map((s, i) => (
          <React.Fragment key={s.n}>
            <View style={styles.stockFlowStep}>
              <Text style={styles.stockFlowNum}>{s.n}</Text>
              <Text style={styles.stockFlowLbl}>{s.t}</Text>
              <Text style={styles.stockFlowDesc}>{s.d}</Text>
            </View>
            {i < steps.length - 1 ? <Text style={styles.stockFlowArrow}>›</Text> : null}
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}

/** Compact end-to-end factory PO guide (Home). */
export function DepotFactoryFlowGuide() {
  return (
    <View style={[styles.flowGuideCard, cardShadow]}>
      <Text style={styles.flowGuideTitle}>Factory stock — how it works</Text>
      <Text style={styles.flowGuideSub}>
        One PO from Stock → plant bills & transfers on web → you record inward on Purchase. Branches tab is
        only for outlets.
      </Text>
      <View style={styles.flowGuideSteps}>
        {[
          '① Stock — raise PO',
          '② Web plant — bill child',
          '③ Web plant — transfer to depot',
          '④ Purchase — inward + damage',
        ].map((line) => (
          <Text key={line} style={styles.flowGuideLine}>{line}</Text>
        ))}
      </View>
    </View>
  );
}

/** Child company factory PO lifecycle — shown on Purchase tab. */
export function DepotFactoryPoFlowBanner() {
  const steps = [
    { n: '1', label: 'Stock → PO', hint: 'Child raises PO' },
    { n: '2', label: 'Plant bill', hint: 'Web internal sale' },
    { n: '3', label: 'Transfer', hint: 'Plant → depot' },
    { n: '4', label: 'Inward', hint: 'Qty + damage here' },
  ];
  return (
    <View style={styles.flowBanner}>
      {steps.map((s, i) => (
        <View key={s.n} style={[styles.flowStep, i < steps.length - 1 && styles.flowStepBorder]}>
          <Text style={styles.flowNum}>{s.n}</Text>
          <Text style={styles.flowLabel}>{s.label}</Text>
          <Text style={styles.flowHint}>{s.hint}</Text>
        </View>
      ))}
    </View>
  );
}

/** Full-width capsule FAB — matches depot purchase mockup (fully rounded ends). */
export function DepotCapsuleFab({
  label,
  onPress,
  bottom,
  icon = 'plus',
}: {
  label: string;
  onPress: () => void;
  bottom: number;
  icon?: MaterialIconName;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.capsuleFab,
        { bottom },
        pressed && { opacity: 0.92, transform: [{ scale: 0.98 }] },
      ]}
    >
      <MaterialIcon name={icon} size={22} color={TRADE_DESK.primaryDark} />
      <Text style={styles.capsuleFabText}>{label}</Text>
    </Pressable>
  );
}

export function DepotStockSkuCard({
  name,
  meta,
  qty,
  value,
  minQty,
  onPress,
}: {
  name: string;
  meta: string;
  qty: number;
  value?: number;
  minQty: number;
  onPress?: () => void;
}) {
  const ratio = minQty > 0 ? Math.min(1, qty / minQty) : 1;
  const low = qty <= 0;
  const warn = !low && qty < minQty;
  const barColor = low || warn ? TRADE_DESK.earth : TRADE_DESK.forest;
  return (
    <Pressable onPress={onPress} style={[styles.skuCard, cardShadow]}>
      <View style={styles.skuTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.skuName}>{name}</Text>
          <Text style={styles.skuMeta}>{meta}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.skuQty}>{qty}</Text>
          {value != null && value > 0 ? <Text style={styles.skuValue}>{formatInr(value)}</Text> : null}
        </View>
      </View>
      <View style={styles.skuBarTrack}>
        <View style={[styles.skuBarFill, { width: `${Math.max(8, ratio * 100)}%`, backgroundColor: barColor }]} />
      </View>
      <Text style={[styles.skuChip, (low || warn) && styles.skuChipWarn]}>
        {low ? 'Out' : warn ? 'Low' : 'OK'}
      </Text>
    </Pressable>
  );
}

export function DepotSearchField({
  value,
  onChangeText,
  placeholder = 'Search SKU',
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={styles.search}>
      <MaterialIcon name="magnify" size={20} color={TRADE_DESK.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={TRADE_DESK.muted}
        style={styles.searchInput}
        autoCapitalize="none"
        autoCorrect={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screenHead: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  eyebrow: { fontSize: 12, color: TRADE_DESK.muted, fontWeight: '600', textTransform: 'uppercase' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 28, fontWeight: '800', color: TRADE_DESK.text },
  pillWrap: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  pill: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  pillOn: { backgroundColor: TRADE_DESK.surface, ...cardShadow },
  pillText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted },
  pillTextOn: { color: TRADE_DESK.text },
  kpiRow: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  kpiCard: { flex: 1, borderRadius: 16, padding: spacing.md },
  kpiForest: { backgroundColor: TRADE_DESK.forestDeep },
  kpiSurface: { backgroundColor: TRADE_DESK.surface, borderWidth: 1, borderColor: TRADE_DESK.border },
  kpiLabel: { fontSize: 12, color: TRADE_DESK.muted, fontWeight: '600' },
  kpiLabelOnDark: { color: 'rgba(255,255,255,0.75)' },
  kpiValue: { fontSize: 26, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 },
  kpiValueOnDark: { color: '#fff' },
  actionCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: '#FDF3E4',
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#E8D4B8',
  },
  actionTitle: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.earth, marginBottom: spacing.sm },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E8D4B8',
  },
  actionRowTitle: { fontSize: 15, fontWeight: '700', color: TRADE_DESK.text },
  actionRowSub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  dueCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: '#FCE8E6',
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#F5C4C0',
  },
  dueLabel: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.alert },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  dueAmount: { fontSize: 28, fontWeight: '800', color: TRADE_DESK.alert },
  duePill: { backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  duePillText: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.alert },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  statCell: {
    width: '48%',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  statLabel: { fontSize: 12, color: TRADE_DESK.muted, fontWeight: '600' },
  statValue: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 },
  statHint: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 4 },
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  quickBtn: { alignItems: 'center', width: 72 },
  quickIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  quickLabel: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.textSecondary, textAlign: 'center' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: 2,
  },
  stepItem: { alignItems: 'center', width: 62 },
  stepDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
  },
  stepDotDone: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
  stepDotActive: { backgroundColor: TRADE_DESK.primary, borderColor: TRADE_DESK.primary },
  stepLabel: { fontSize: 9, color: TRADE_DESK.muted, marginTop: 4, textAlign: 'center' },
  stepLabelOn: { color: TRADE_DESK.text, fontWeight: '700' },
  stepLine: { flex: 1, height: 2, backgroundColor: TRADE_DESK.border, marginTop: 5 },
  stepLineDone: { backgroundColor: TRADE_DESK.forest },
  skuCard: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  skuTop: { flexDirection: 'row', gap: 12 },
  skuName: { fontSize: 16, fontWeight: '700', color: TRADE_DESK.text },
  skuMeta: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  skuQty: { fontSize: 22, fontWeight: '800', color: TRADE_DESK.text },
  skuValue: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  skuBarTrack: { height: 6, backgroundColor: TRADE_DESK.surfaceMuted, borderRadius: 3, marginTop: 10 },
  skuBarFill: { height: 6, borderRadius: 3 },
  skuChip: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.forest, marginTop: 6 },
  skuChipWarn: { color: TRADE_DESK.earth },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  searchInput: { flex: 1, fontSize: 15 },
  purchaseCard: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 18,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  purchaseTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  purchasePoNo: {
    flex: 1,
    fontSize: 22,
    fontWeight: '800',
    color: TRADE_DESK.text,
    letterSpacing: -0.3,
  },
  purchaseStatusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, maxWidth: '46%' },
  purchaseStatusText: { fontSize: 11, fontWeight: '700', textAlign: 'right' },
  purchaseMeta: { fontSize: 13, color: TRADE_DESK.muted, marginTop: 6, marginBottom: 4 },
  purchaseProgress: { fontSize: 12, color: TRADE_DESK.forest, marginBottom: 6, fontWeight: '600' },
  purchaseDispatch: { fontSize: 12, color: TRADE_DESK.muted, marginTop: spacing.sm, fontStyle: 'italic' },
  purchaseInvoiceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.border,
  },
  purchaseInvoiceLabel: { fontSize: 13, color: TRADE_DESK.muted, fontWeight: '600' },
  purchaseInvoiceAmt: { fontSize: 17, fontWeight: '800', color: TRADE_DESK.text },
  purchaseReceiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: spacing.md,
    backgroundColor: TRADE_DESK.primary,
    borderRadius: 14,
    paddingVertical: 14,
  },
  purchaseReceiveText: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.primaryDark },
  capsuleFab: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TRADE_DESK.primary,
    borderRadius: 999,
    paddingVertical: 16,
    paddingHorizontal: spacing.lg,
    ...Platform.select({
      ios: {
        shadowColor: '#3B2705',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.22,
        shadowRadius: 12,
      },
      android: { elevation: 8 },
      default: {},
    }),
  },
  capsuleFabText: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.primaryDark },
  flowBanner: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    overflow: 'hidden',
  },
  flowStep: { flex: 1, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center' },
  flowStepBorder: { borderRightWidth: 1, borderRightColor: TRADE_DESK.border },
  flowNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: TRADE_DESK.forest,
    color: '#fff',
    textAlign: 'center',
    lineHeight: 22,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 4,
  },
  flowLabel: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.text, textAlign: 'center' },
  flowHint: { fontSize: 9, color: TRADE_DESK.muted, textAlign: 'center', marginTop: 2 },
  flowGuideCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  flowGuideTitle: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  flowGuideSub: { fontSize: 13, color: TRADE_DESK.muted, marginTop: 6, lineHeight: 18 },
  flowGuideSteps: { marginTop: 10, gap: 4 },
  flowGuideLine: { fontSize: 13, fontWeight: '600', color: TRADE_DESK.forest },
  stockFlowCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    paddingVertical: 10,
    paddingHorizontal: 10,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  stockFlowTitle: { fontSize: 12, fontWeight: '800', color: TRADE_DESK.muted, marginBottom: 8, textTransform: 'uppercase' },
  stockFlowRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  stockFlowStep: { flex: 1, alignItems: 'center', minWidth: 0 },
  stockFlowNum: {
    width: 20,
    height: 20,
    lineHeight: 20,
    textAlign: 'center',
    borderRadius: 10,
    backgroundColor: TRADE_DESK.forest,
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  stockFlowLbl: { fontSize: 10, fontWeight: '800', color: TRADE_DESK.text, marginTop: 4, textAlign: 'center' },
  stockFlowDesc: { fontSize: 8, color: TRADE_DESK.muted, textAlign: 'center', marginTop: 2 },
  stockFlowArrow: { fontSize: 14, color: TRADE_DESK.muted, marginTop: 2, paddingHorizontal: 1 },
});
