import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MfgIcon, type MfgIconName } from './mfg-icons';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/design-tokens';

export type StockRequestStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'DISPATCHED'
  | 'RECEIVED'
  | string;

const STATUS_META: Record<string, { label: string; tone: string; bg: string; icon: MfgIconName }> = {
  PENDING: { label: 'Pending', tone: '#d97706', bg: '#fef3c7', icon: 'clock' },
  APPROVED: { label: 'Approved', tone: '#2563eb', bg: '#dbeafe', icon: 'check' },
  REJECTED: { label: 'Rejected', tone: '#dc2626', bg: '#fee2e2', icon: 'alert' },
  DISPATCHED: { label: 'In transit', tone: '#7c3aed', bg: '#ede9fe', icon: 'truck' },
  RECEIVED: { label: 'Received', tone: '#16a34a', bg: '#dcfce7', icon: 'inbox' },
};

export function StockStatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? { label: status, tone: '#64748b', bg: '#f1f5f9', icon: 'info' as MfgIconName };
  return (
    <View style={[styles.statusBadge, { backgroundColor: meta.bg }]}>
      <MfgIcon name={meta.icon} size={12} color={meta.tone} />
      <Text style={[styles.statusText, { color: meta.tone }]}>{meta.label}</Text>
    </View>
  );
}

export function StockHero({
  totalUnits,
  skuCount,
  lowCount,
  pendingRequests,
  inTransit,
}: {
  totalUnits: number;
  skuCount: number;
  lowCount: number;
  pendingRequests: number;
  inTransit: number;
}) {
  const t = useTheme();
  return (
    <LinearGradient colors={[t.primaryDark, t.primary, '#10b981']} style={styles.hero}>
      <View style={styles.heroOrb} />
      <Text style={styles.heroTitle}>Branch inventory</Text>
      <Text style={styles.heroValue}>{totalUnits.toLocaleString('en-IN')}</Text>
      <Text style={styles.heroSub}>units on hand · {skuCount} SKUs</Text>
      <View style={styles.heroStats}>
        <View style={styles.heroStat}>
          <MfgIcon name="warning" size={16} color="#fecaca" />
          <Text style={styles.heroStatVal}>{lowCount}</Text>
          <Text style={styles.heroStatLbl}>Low</Text>
        </View>
        <View style={styles.heroStat}>
          <MfgIcon name="clock" size={16} color="#fde68a" />
          <Text style={styles.heroStatVal}>{pendingRequests}</Text>
          <Text style={styles.heroStatLbl}>Pending</Text>
        </View>
        <View style={styles.heroStat}>
          <MfgIcon name="truck" size={16} color="#c4b5fd" />
          <Text style={styles.heroStatVal}>{inTransit}</Text>
          <Text style={styles.heroStatLbl}>Transit</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

export function LowStockAlertBanner({
  count,
  threshold,
  onPress,
}: {
  count: number;
  threshold: number;
  onPress: () => void;
}) {
  if (count <= 0) return null;
  return (
    <Pressable onPress={onPress} style={styles.alertBanner}>
      <View style={styles.alertIcon}>
        <MfgIcon name="alert" size={22} color="#dc2626" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.alertTitle}>{count} item{count === 1 ? '' : 's'} running low</Text>
        <Text style={styles.alertSub}>Below {threshold} units — tap to review & request</Text>
      </View>
      <MfgIcon name="chevron-right" size={20} color="#dc2626" />
    </Pressable>
  );
}

export function StockSegmentBar<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: T; label: string; icon: MfgIconName }>;
  active: T;
  onChange: (id: T) => void;
}) {
  const t = useTheme();
  return (
    <View style={[styles.segmentBar, { backgroundColor: t.card, borderColor: t.border }]}>
      {tabs.map((tab) => {
        const on = active === tab.id;
        return (
          <Pressable
            key={tab.id}
            onPress={() => onChange(tab.id)}
            style={[styles.segment, on && { backgroundColor: `${t.primary}14` }]}
          >
            <MfgIcon name={tab.icon} size={18} color={on ? t.primary : t.muted} />
            <Text style={[styles.segmentLabel, { color: on ? t.primary : t.muted }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function StockProductCard({
  name,
  variantName,
  quantity,
  threshold,
  imageUrl,
  lowStock,
  onPress,
}: {
  name: string;
  variantName?: string;
  quantity: number;
  threshold: number;
  imageUrl?: string;
  lowStock?: boolean;
  onPress?: () => void;
}) {
  const t = useTheme();
  const out = quantity <= 0;
  const low = lowStock || quantity < threshold;
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.productCard,
        {
          backgroundColor: low ? '#fff1f2' : t.card,
          borderColor: low ? '#fecdd3' : t.border,
        },
      ]}
    >
      <View style={[styles.productImageWrap, { backgroundColor: `${t.primary}08` }]}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.productImage} resizeMode="cover" />
        ) : (
          <MfgIcon name="cube" size={28} color={t.muted} />
        )}
        {low ? (
          <View style={styles.lowPill}>
            <Text style={styles.lowPillText}>{out ? 'OUT' : 'LOW'}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.productName, { color: t.text }]} numberOfLines={2}>{name}</Text>
      {variantName ? <Text style={[styles.variantName, { color: t.muted }]} numberOfLines={1}>{variantName}</Text> : null}
      <Text style={[styles.qty, { color: low ? '#dc2626' : t.primary }]}>{quantity}</Text>
      <Text style={[styles.qtyLbl, { color: t.muted }]}>units · min {threshold}</Text>
    </Pressable>
  );
}

export function StockRequestCard({
  requestNo,
  status,
  lineCount,
  createdAt,
  notes,
  onPress,
  actionLabel,
}: {
  requestNo: string;
  status: string;
  lineCount: number;
  createdAt: string;
  notes?: string | null;
  onPress?: () => void;
  actionLabel?: string;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.requestCard, { backgroundColor: t.card, borderColor: t.border }]}
    >
      <View style={styles.requestTop}>
        <View style={[styles.requestIcon, { backgroundColor: `${t.primary}12` }]}>
          <MfgIcon name="archive" size={20} color={t.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.requestNo, { color: t.text }]}>{requestNo}</Text>
          <Text style={{ color: t.muted, fontSize: 12 }}>{createdAt.slice(0, 10)} · {lineCount} lines</Text>
        </View>
        <StockStatusBadge status={status} />
      </View>
      {notes ? <Text style={[styles.requestNotes, { color: t.muted }]} numberOfLines={2}>{notes}</Text> : null}
      {actionLabel ? (
        <View style={styles.requestAction}>
          <Text style={{ color: t.primary, fontWeight: '800', fontSize: 13 }}>{actionLabel}</Text>
          <MfgIcon name="chevron-right" size={16} color={t.primary} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: { fontSize: 11, fontWeight: '800' },
  hero: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  heroOrb: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.1)',
    top: -20,
    right: -10,
  },
  heroTitle: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  heroValue: { color: '#fff', fontSize: 36, fontWeight: '800', marginTop: 4, letterSpacing: -1 },
  heroSub: { color: 'rgba(255,255,255,0.8)', fontSize: 13, marginTop: 4 },
  heroStats: { flexDirection: 'row', marginTop: spacing.lg, gap: 12 },
  heroStat: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    gap: 2,
  },
  heroStatVal: { color: '#fff', fontSize: 18, fontWeight: '800' },
  heroStatLbl: { color: 'rgba(255,255,255,0.75)', fontSize: 10, fontWeight: '600' },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fef2f2',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#fecaca',
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  alertIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertTitle: { color: '#991b1b', fontWeight: '800', fontSize: 15 },
  alertSub: { color: '#b91c1c', fontSize: 12, marginTop: 2 },
  segmentBar: {
    flexDirection: 'row',
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 4,
    marginBottom: spacing.md,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  segmentLabel: { fontSize: 12, fontWeight: '800' },
  productCard: {
    width: '48%',
    borderRadius: radius.lg,
    borderWidth: 1.5,
    padding: 10,
    marginBottom: 10,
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
  lowPill: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: '#dc2626',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  lowPillText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  productName: { fontSize: 12, fontWeight: '700', lineHeight: 16, minHeight: 32 },
  variantName: { fontSize: 10, marginTop: 2 },
  qty: { fontSize: 24, fontWeight: '800', marginTop: 6 },
  qtyLbl: { fontSize: 10, marginTop: 2 },
  requestCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: 10,
  },
  requestTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  requestIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestNo: { fontSize: 16, fontWeight: '800' },
  requestNotes: { fontSize: 12, marginTop: 10, lineHeight: 17 },
  requestAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
  },
});
