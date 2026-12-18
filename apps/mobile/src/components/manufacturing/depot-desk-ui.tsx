import React from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { imageSourceUri } from '../../lib/media-url';
import { Surface, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon } from '../mfg-icons';
import { MaterialIcon } from '../material-icon';
import { formatInr } from '../../lib/format';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';

const cardShadow = Platform.select({
  ios: { shadowColor: '#1F2A22', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8 },
  android: { elevation: 2 },
  default: {},
});

export type DepotHeroStat = {
  label: string;
  value: string;
  /** Highlight (clay) when something needs action */
  alert?: boolean;
};

/**
 * Dark forest tab header for depot desk tabs — same visual family as the home hero.
 * Applies status-bar inset itself; do not add extra top padding to the parent scroll.
 */
export function DepotDeskHero({
  eyebrow,
  title,
  subtitle,
  chip,
  stats,
  onBack,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  chip?: string;
  stats?: DepotHeroStat[];
  onBack?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.hero, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.heroTopRow}>
        {onBack ? (
          <Pressable onPress={onBack} hitSlop={12} style={styles.heroBack} accessibilityLabel="Go back">
            <MaterialIcon name="chevron-left" size={22} color="#fff" />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          {eyebrow ? <Text style={styles.heroEyebrow}>{eyebrow}</Text> : null}
          <Text style={styles.heroTitle}>{title}</Text>
          {subtitle ? <Text style={styles.heroSub}>{subtitle}</Text> : null}
        </View>
        {chip ? (
          <View style={styles.heroChip}>
            <MfgIcon name="business" size={12} color={TRADE_DESK.heroBg} />
            <Text style={styles.heroChipText} numberOfLines={1}>{chip}</Text>
          </View>
        ) : null}
      </View>
      {stats?.length ? (
        <View style={styles.heroStats}>
          {stats.map((s, i) => (
            <View key={s.label} style={[styles.heroStat, i > 0 && styles.heroStatDivider]}>
              <Text style={[styles.heroStatValue, s.alert && { color: '#F2C28B' }]}>{s.value}</Text>
              <Text style={styles.heroStatLabel} numberOfLines={1}>{s.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export type DepotFlowStep = { label: string; state: 'done' | 'active' | 'todo' };

/** Horizontal 3–4 step tracker: Request → Factory PO → Dispatch → Depot. */
export function DepotFlowSteps({ steps }: { steps: DepotFlowStep[] }) {
  return (
    <View style={styles.flowRow}>
      {steps.map((s, i) => {
        const done = s.state === 'done';
        const active = s.state === 'active';
        return (
          <React.Fragment key={s.label}>
            <View style={styles.flowStep}>
              <View
                style={[
                  styles.flowDot,
                  done && { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
                  active && { backgroundColor: TRADE_DESK.primary, borderColor: TRADE_DESK.primary },
                ]}
              >
                {done ? <MaterialIcon name="check" size={13} color="#fff" /> : null}
              </View>
              <Text
                style={[styles.flowLabel, (done || active) && { color: TRADE_DESK.text, fontWeight: '700' }]}
                numberOfLines={2}
              >
                {s.label}
              </Text>
            </View>
            {i < steps.length - 1 ? (
              <View style={[styles.flowLine, done && { backgroundColor: TRADE_DESK.forest }]} />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

export function DepotSectionTitle({ title, meta }: { title: string; meta?: string }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {meta ? <Text style={styles.sectionMeta}>{meta}</Text> : null}
    </View>
  );
}

/** 2-col catalog tile — child company brand SKU + depot on-hand. */
export function DepotStockGridCard({
  productName,
  variantName,
  sku,
  imageUrl,
  onHand,
  minQty = 5,
  poRequestQty,
  onPress,
}: {
  productName: string;
  variantName?: string;
  sku?: string | null;
  imageUrl?: string;
  onHand: number;
  minQty?: number;
  /** Qty added to pending factory PO cart from this screen */
  poRequestQty?: number;
  onPress?: () => void;
}) {
  const out = onHand <= 0;
  const low = !out && onHand < minQty;
  const inPo = (poRequestQty ?? 0) > 0;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.gridCard,
        inPo && styles.gridCardSelected,
        pressed && { opacity: 0.96 },
      ]}
    >
      <View style={styles.gridImage}>
        {imageSourceUri(imageUrl) ? (
          <Image source={{ uri: imageSourceUri(imageUrl)! }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
        ) : (
          <MfgIcon name="cube" size={32} color={TRADE_DESK.muted} />
        )}
        {out ? (
          <View style={[styles.gridFlag, styles.gridFlagOut]}>
            <Text style={[styles.gridFlagText, { color: TRADE_DESK.alert }]}>OUT</Text>
          </View>
        ) : low ? (
          <View style={[styles.gridFlag, styles.gridFlagLow]}>
            <Text style={styles.gridFlagText}>LOW</Text>
          </View>
        ) : null}
        {inPo ? (
          <View style={styles.gridPoBadge}>
            <Text style={styles.gridPoBadgeText}>PO +{poRequestQty}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.gridName} numberOfLines={2}>{productName}</Text>
      {variantName ? <Text style={styles.gridVariant} numberOfLines={1}>{variantName}</Text> : null}
      {sku ? <Text style={styles.gridSku} numberOfLines={1}>{sku}</Text> : null}
      <Text style={styles.gridQty}>
        <Text style={[styles.gridQtyNum, out && { color: TRADE_DESK.alert }, low && { color: TRADE_DESK.earth }]}>
          {onHand}
        </Text>
        <Text style={styles.gridQtyLbl}> in depot</Text>
      </Text>
      {low || out ? (
        <Text style={styles.gridRequestHint}>Tap to add factory PO</Text>
      ) : (
        <Text style={styles.gridRequestHintMuted}>Tap to order more</Text>
      )}
    </Pressable>
  );
}

export function DepotSegRow<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segRow}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            style={[styles.segPill, on && styles.segPillOn]}
          >
            <Text style={[styles.segText, on && styles.segTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function DepotInfoBanner({ children }: { children: string }) {
  return (
    <View style={styles.banner}>
      <MfgIcon name="info" size={16} color={TRADE_DESK.forest} />
      <Text style={styles.bannerText}>{children}</Text>
    </View>
  );
}

export function DepotEmptyCard({ title, hint }: { title: string; hint?: string }) {
  const theme = useTheme();
  return (
    <Surface style={[styles.emptyCard, cardShadow]} elevation={0}>
      <MfgIcon name="inventory" size={32} color={TRADE_DESK.muted} />
      <Text style={[styles.emptyTitle, { color: theme.colors.onSurface }]}>{title}</Text>
      {hint ? <Text style={styles.emptyHint}>{hint}</Text> : null}
    </Surface>
  );
}

export function DepotStockLineCard({
  productName,
  variantName,
  sku,
  quantity,
  lowStock,
}: {
  productName: string;
  variantName?: string;
  sku?: string;
  quantity: number;
  lowStock?: boolean;
}) {
  return (
    <View style={[styles.lineCard, cardShadow]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.lineTitle} numberOfLines={2}>
          {productName}
          {variantName ? ` · ${variantName}` : ''}
        </Text>
        {sku ? <Text style={styles.lineSku}>{sku}</Text> : null}
        {lowStock ? <Text style={styles.lineLow}>Low stock</Text> : null}
      </View>
      <Text style={styles.lineQty}>{quantity}</Text>
    </View>
  );
}

export function DepotOutletCard({
  code,
  name,
  skuCount,
  totalQty,
  hasGodown,
  onPress,
}: {
  code: string;
  name: string;
  skuCount: number;
  totalQty: number;
  hasGodown: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.outletCard, cardShadow, pressed && { opacity: 0.92 }]}>
      <View style={styles.outletHead}>
        <View style={styles.outletIcon}>
          <MfgIcon name="business" size={18} color={TRADE_DESK.forest} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.outletName}>{name}</Text>
          <Text style={styles.outletCode}>{code}</Text>
        </View>
        <MfgIcon name="chevron-right" size={20} color={TRADE_DESK.muted} />
      </View>
      <Text style={styles.outletMeta}>
        {hasGodown
          ? `${skuCount} SKU · ${Math.round(totalQty)} units on hand`
          : 'No godown linked — set up warehouse on web'}
      </Text>
    </Pressable>
  );
}

export function depotPoFlowSteps(status: string): DepotFlowStep[] {
  const s = String(status).toUpperCase();
  if (s === 'RECEIVED') {
    return [
      { label: 'You ordered', state: 'done' },
      { label: 'Plant sold & sent', state: 'done' },
      { label: 'In your depot', state: 'done' },
    ];
  }
  if (s === 'PARTIAL') {
    return [
      { label: 'You ordered', state: 'done' },
      { label: 'Plant dispatch', state: 'active' },
      { label: 'In your depot', state: 'todo' },
    ];
  }
  return [
    { label: 'You ordered', state: 'done' },
    { label: 'Plant sale + transfer', state: 'active' },
    { label: 'In your depot', state: 'todo' },
  ];
}

export function depotPoStatusLabel(status: string): string {
  const s = String(status).toUpperCase();
  if (s === 'RECEIVED') return 'Completed';
  if (s === 'PARTIAL') return 'Partly received';
  if (s === 'APPROVED') return 'At main factory';
  if (s === 'DRAFT') return 'Draft';
  return status;
}

export function DepotPoCard({
  poNo,
  status,
  orderDate,
  orderedAmount,
  receivedAmount,
  lines,
}: {
  poNo: string;
  status: string;
  orderDate?: string;
  orderedAmount: number;
  receivedAmount: number;
  lines?: Array<{ productName: string; quantityOrdered: number; quantityReceived: number }>;
}) {
  const waitingPlant = ['DRAFT', 'APPROVED', 'PARTIAL'].includes(String(status).toUpperCase());
  const totalOrdered = lines?.reduce((s, l) => s + l.quantityOrdered, 0) ?? 0;
  const totalIn = lines?.reduce((s, l) => s + l.quantityReceived, 0) ?? 0;
  return (
    <View style={[styles.poCard, cardShadow]}>
      <View style={styles.poHead}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={styles.poNo}>{poNo}</Text>
          <Text style={styles.poMeta}>
            {orderDate ?? '—'} · {depotPoStatusLabel(status)}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.poAmtLabel}>Value</Text>
          <Text style={styles.poAmt}>{formatInr(orderedAmount)}</Text>
          {totalIn > 0 ? (
            <>
              <Text style={[styles.poAmtLabel, { marginTop: 4 }]}>Received</Text>
              <Text style={[styles.poAmt, { color: TRADE_DESK.forest }]}>
                {totalIn} / {totalOrdered} units
              </Text>
            </>
          ) : null}
        </View>
      </View>
      <DepotFlowSteps steps={depotPoFlowSteps(status)} />
      {waitingPlant ? (
        <DepotInfoBanner>
          Main factory will bill (internal sale) and stock-transfer FG to your depot. You will see units
          inward here — not vendor GRN.
        </DepotInfoBanner>
      ) : null}
      {lines?.length ? (
        <View style={styles.poLinesTable}>
          <View style={styles.poLinesHead}>
            <Text style={[styles.poLinesHeadCell, { flex: 1 }]}>Item</Text>
            <Text style={styles.poLinesHeadCell}>Ord</Text>
            <Text style={styles.poLinesHeadCell}>In</Text>
          </View>
          {lines.slice(0, 8).map((l, i) => {
            const pending = Math.max(0, l.quantityOrdered - l.quantityReceived);
            return (
              <View key={i} style={styles.poLineRow}>
                <Text style={styles.poLineName} numberOfLines={2}>{l.productName}</Text>
                <Text style={styles.poLineNum}>{l.quantityOrdered}</Text>
                <Text style={[styles.poLineNum, pending === 0 && l.quantityReceived > 0 && { color: TRADE_DESK.forest }]}>
                  {l.quantityReceived}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export function DepotOdometerCard({
  registrationNo,
  branchLabel,
  logDate,
  odometerKm,
  readingType,
  photoUrl,
  onApprove,
  onReject,
}: {
  registrationNo: string;
  branchLabel?: string;
  logDate: string;
  odometerKm: number;
  readingType: string;
  photoUrl?: string;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <View style={[styles.poCard, cardShadow]}>
      <Text style={styles.poNo}>{registrationNo}</Text>
      <Text style={styles.poMeta}>
        {branchLabel ? `${branchLabel} · ` : ''}
        {logDate} · {readingType} · {odometerKm} km
      </Text>
      {photoUrl ? (
        <Text style={[styles.poMeta, { marginTop: 6 }]}>Photo attached — review on web for full size</Text>
      ) : null}
      <View style={styles.odActions}>
        <Pressable onPress={onApprove} style={[styles.primaryBtn, { flex: 1, marginTop: 12 }]}>
          <Text style={styles.primaryBtnText}>Approve</Text>
        </Pressable>
        <Pressable onPress={onReject} style={[styles.rejectBtn, { flex: 1 }]}>
          <Text style={styles.rejectBtnText}>Reject</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function DepotHygieneCard({
  branchLabel,
  eventDate,
  title,
  vendorName,
  photoCount,
}: {
  branchLabel?: string;
  eventDate: string;
  title: string;
  vendorName?: string | null;
  photoCount?: number;
}) {
  return (
    <View style={[styles.poCard, cardShadow]}>
      <Text style={styles.poNo}>{title}</Text>
      <Text style={styles.poMeta}>
        {branchLabel ? `${branchLabel} · ` : ''}
        {eventDate}
        {vendorName ? ` · ${vendorName}` : ''}
      </Text>
      {photoCount ? (
        <Text style={[styles.poMeta, { marginTop: 6, color: TRADE_DESK.forest }]}>
          {photoCount} photo{photoCount > 1 ? 's' : ''} logged
        </Text>
      ) : null}
    </View>
  );
}

export function DepotTransferCard({
  transferNo,
  status,
  fromCode,
  toCode,
  canReceive,
  onReceive,
}: {
  transferNo: string;
  status: string;
  fromCode?: string;
  toCode?: string;
  canReceive?: boolean;
  onReceive?: () => void;
}) {
  return (
    <View style={[styles.poCard, cardShadow]}>
      <Text style={styles.poNo}>{transferNo}</Text>
      <Text style={styles.poMeta}>{fromCode ?? '?'} → {toCode ?? '?'} · {status}</Text>
      {canReceive ? (
        <Pressable onPress={onReceive} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>Receive into depot</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: TRADE_DESK.forestDeep,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    marginBottom: spacing.md,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  heroBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: TRADE_DESK.heroAccent,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  heroTitle: { fontSize: 26, fontWeight: '800', color: '#fff', marginTop: 2, letterSpacing: -0.3 },
  heroSub: { fontSize: 13, color: 'rgba(255,255,255,0.72)', marginTop: 4, lineHeight: 18 },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 150,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  heroChipText: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.heroBg },
  heroStats: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    paddingVertical: 12,
  },
  heroStat: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  heroStatDivider: { borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.14)' },
  heroStatValue: { fontSize: 20, fontWeight: '800', color: '#fff', fontVariant: ['tabular-nums'] },
  heroStatLabel: { fontSize: 11, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  flowRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: 14,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  flowStep: { alignItems: 'center', width: 64 },
  flowDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flowLabel: { fontSize: 10, color: TRADE_DESK.muted, textAlign: 'center', marginTop: 6, lineHeight: 13 },
  flowLine: { flex: 1, height: 2, backgroundColor: TRADE_DESK.border, marginTop: 10 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: TRADE_DESK.text },
  sectionMeta: { fontSize: 12, color: TRADE_DESK.muted },
  gridCard: {
    flex: 1,
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 10,
    ...cardShadow,
  },
  gridImage: {
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.heroBg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 8,
  },
  gridFlag: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  gridFlagOut: {},
  gridFlagLow: { backgroundColor: '#FBF6EC' },
  gridFlagText: { fontSize: 9, fontWeight: '800', color: TRADE_DESK.earth },
  gridCardSelected: { borderColor: TRADE_DESK.earth, borderWidth: 2 },
  gridPoBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: TRADE_DESK.earth,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  gridPoBadgeText: { fontSize: 10, fontWeight: '800', color: '#fff' },
  gridRequestHint: { fontSize: 10, fontWeight: '700', color: TRADE_DESK.earth, marginTop: 4 },
  gridRequestHintMuted: { fontSize: 10, color: TRADE_DESK.muted, marginTop: 4 },
  gridName: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text, lineHeight: 17 },
  gridVariant: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 2 },
  gridSku: { fontSize: 10, color: TRADE_DESK.meta, marginTop: 2, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  gridQty: { marginTop: 8 },
  gridQtyNum: { fontSize: 18, fontWeight: '800', color: TRADE_DESK.forest, fontVariant: ['tabular-nums'] },
  gridQtyLbl: { fontSize: 11, color: TRADE_DESK.muted, fontWeight: '600' },
  segRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  segPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
  },
  segPillOn: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forest },
  segText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.muted },
  segTextOn: { color: '#fff' },
  banner: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  bannerText: { flex: 1, fontSize: 11, lineHeight: 16, color: TRADE_DESK.text },
  emptyCard: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    padding: spacing.xl,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', marginTop: 12, textAlign: 'center' },
  emptyHint: { fontSize: 13, color: TRADE_DESK.muted, marginTop: 8, textAlign: 'center', lineHeight: 18 },
  lineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginBottom: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  lineTitle: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.text },
  lineSku: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 4, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  lineLow: { fontSize: 11, fontWeight: '700', color: TRADE_DESK.alert, marginTop: 4 },
  lineQty: { fontSize: 20, fontWeight: '800', color: TRADE_DESK.forest, fontVariant: ['tabular-nums'] },
  outletCard: {
    marginHorizontal: spacing.lg,
    marginBottom: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  outletHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  outletIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: TRADE_DESK.heroBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outletName: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  outletCode: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  outletMeta: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 10, fontVariant: ['tabular-nums'] },
  poCard: {
    marginHorizontal: spacing.lg,
    marginBottom: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  poHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  poNo: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  poMeta: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 4 },
  poAmtLabel: { fontSize: 10, color: TRADE_DESK.muted, textTransform: 'uppercase' },
  poAmt: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.text, fontVariant: ['tabular-nums'] },
  poLines: { marginTop: 10, gap: 4 },
  poLine: { fontSize: 11, color: TRADE_DESK.muted },
  poLinesTable: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 10,
    overflow: 'hidden',
  },
  poLinesHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: TRADE_DESK.heroBg,
    borderBottomWidth: 1,
    borderBottomColor: TRADE_DESK.border,
  },
  poLinesHeadCell: {
    width: 36,
    textAlign: 'right',
    fontSize: 10,
    fontWeight: '800',
    color: TRADE_DESK.muted,
    textTransform: 'uppercase',
  },
  poLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.border,
    gap: 8,
  },
  poLineName: { flex: 1, fontSize: 12, fontWeight: '600', color: TRADE_DESK.text },
  poLineNum: { width: 36, textAlign: 'right', fontSize: 13, fontWeight: '700', color: TRADE_DESK.text },
  primaryBtn: {
    marginTop: 12,
    backgroundColor: TRADE_DESK.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  primaryBtnText: { color: TRADE_DESK.primaryDark, fontWeight: '800' },
  odActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  rejectBtn: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.alert,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  rejectBtnText: { color: TRADE_DESK.alert, fontWeight: '800' },
});
