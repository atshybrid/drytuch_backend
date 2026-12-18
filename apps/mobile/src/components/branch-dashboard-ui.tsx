import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing, typography } from '../theme/design-tokens';
import { MfgIcon, type MfgIconName } from './mfg-icons';
import { greetingForHour } from './mfg-ui';
import { formatBranchType, relativeTime } from '../lib/format';
import type { ActivityItem, AttentionItem } from '../hooks/use-branch-dashboard';
import type { BranchSummary } from '../lib/branch-context';

const KPI_TINTS = {
  sales: { bg: '#dcfce7', icon: '#16a34a' },
  collections: { bg: '#dbeafe', icon: '#2563eb' },
  outstanding: { bg: '#fee2e2', icon: '#dc2626' },
  stock: { bg: '#ffedd5', icon: '#ea580c' },
} as const;

export function BranchContextHeader({
  companyName,
  branch,
  industryLabel,
  branches,
  onSelectBranch,
}: {
  companyName: string;
  branch: BranchSummary;
  industryLabel: string;
  branches: BranchSummary[];
  onSelectBranch: (id: string) => void;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const canSwitch = branches.length > 1;

  return (
    <>
      <LinearGradient
        colors={[t.primaryDark, t.primary, '#10b981']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <View style={styles.heroOrb} />
        <View style={[styles.heroOrb, styles.heroOrb2]} />

        <View style={styles.heroTop}>
          <View style={styles.heroGreetRow}>
            <MfgIcon name="shield" size={16} color="rgba(255,255,255,0.85)" />
            <Text style={styles.heroGreeting}>{greetingForHour()}</Text>
          </View>
          <View style={styles.heroBell}>
            <MfgIcon name="bell" size={18} color="#fff" />
          </View>
        </View>

        <Text style={styles.heroCompany}>{companyName}</Text>

        <Pressable
          onPress={canSwitch ? () => setOpen(true) : undefined}
          style={styles.heroBranchRow}
          accessibilityRole={canSwitch ? 'button' : 'text'}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.heroBranch}>{branch.name}</Text>
            <View style={styles.heroMetaRow}>
              <MfgIcon name="business" size={13} color="rgba(255,255,255,0.8)" />
              <Text style={styles.heroMeta}>
                {formatBranchType(industryLabel || branch.branchType)}
              </Text>
              {branch.code ? (
                <View style={styles.heroCodePill}>
                  <Text style={styles.heroCode}>{branch.code}</Text>
                </View>
              ) : null}
            </View>
          </View>
          {canSwitch ? <MfgIcon name="chevron-down" size={20} color="#fff" /> : null}
        </Pressable>
      </LinearGradient>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setOpen(false)}>
          <View style={[styles.modalSheet, { backgroundColor: t.card }]}>
            <View style={styles.modalHandle} />
            <Text style={[styles.modalTitle, { color: t.text }]}>Switch branch</Text>
            <ScrollView>
              {branches.map((b) => (
                <Pressable
                  key={b.id}
                  onPress={() => {
                    setOpen(false);
                    onSelectBranch(b.id);
                  }}
                  style={[styles.modalItem, b.id === branch.id && { backgroundColor: `${t.primary}12` }]}
                >
                  <View style={[styles.modalIcon, { backgroundColor: `${t.primary}14` }]}>
                    <MfgIcon name="business" size={18} color={t.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.modalItemText, { color: t.text }]}>{b.name}</Text>
                    {b.code ? <Text style={[styles.modalItemSub, { color: t.muted }]}>{b.code}</Text> : null}
                  </View>
                  {b.id === branch.id ? <MfgIcon name="check" size={20} color={t.primary} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

export function KpiGrid({
  items,
}: {
  items: Array<{
    label: string;
    value: string;
    trend?: number;
    icon: MfgIconName;
    tintKey: keyof typeof KPI_TINTS;
  }>;
}) {
  const t = useTheme();
  return (
    <View style={styles.kpiGrid}>
      {items.map((item) => {
        const tint = KPI_TINTS[item.tintKey];
        return (
          <View key={item.label} style={[styles.kpiCard, { backgroundColor: t.card, borderColor: t.border }]}>
            <View style={[styles.kpiIconWrap, { backgroundColor: tint.bg }]}>
              <MfgIcon name={item.icon} size={20} color={tint.icon} />
            </View>
            <Text style={[styles.kpiLabel, { color: t.muted }]}>{item.label}</Text>
            <Text style={[styles.kpiValue, { color: t.text }]} numberOfLines={1}>
              {item.value}
            </Text>
            {item.trend != null ? (
              <View style={styles.kpiTrendRow}>
                <MfgIcon
                  name={item.trend >= 0 ? 'trending' : 'trending-down'}
                  size={14}
                  color={item.trend >= 0 ? '#16a34a' : '#dc2626'}
                />
                <Text style={[styles.kpiTrend, { color: item.trend >= 0 ? '#16a34a' : '#dc2626' }]}>
                  {Math.abs(item.trend)}% vs yesterday
                </Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

export function PrimaryActions({
  onNewSale,
  onVoiceBill,
  showVoice,
}: {
  onNewSale: () => void;
  onVoiceBill: () => void;
  showVoice: boolean;
}) {
  const t = useTheme();
  return (
    <View style={styles.primaryActions}>
      <Pressable
        onPress={onNewSale}
        style={({ pressed }) => [styles.newSaleBtn, { opacity: pressed ? 0.92 : 1 }]}
        accessibilityRole="button"
      >
        <LinearGradient
          colors={[t.primaryDark, t.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.newSaleGradient}
        >
          <View style={styles.newSaleIcon}>
            <MfgIcon name="sale" size={22} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.newSaleText}>New Sale</Text>
            <Text style={styles.newSaleSub}>Bill a customer</Text>
          </View>
          <MfgIcon name="chevron-right" size={22} color="rgba(255,255,255,0.9)" />
        </LinearGradient>
      </Pressable>

      {showVoice ? (
        <Pressable
          onPress={onVoiceBill}
          style={({ pressed }) => [
            styles.voiceCard,
            { borderColor: t.border, backgroundColor: t.card, opacity: pressed ? 0.92 : 1 },
          ]}
        >
          <LinearGradient
            colors={['#1e3a5f', '#312e81']}
            style={styles.voiceIconCircle}
          >
            <MfgIcon name="mic" size={22} color="#fff" />
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <Text style={[styles.voiceTitle, { color: t.text }]}>Voice Bill</Text>
            <Text style={[styles.voiceSub, { color: t.muted }]}>Talk & bill with AI</Text>
          </View>
          <MfgIcon name="chevron-right" size={20} color={t.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function QuickActionGrid({
  items,
}: {
  items: Array<{ id: string; label: string; icon: MfgIconName; onPress: () => void }>;
}) {
  const t = useTheme();
  return (
    <View style={styles.quickGrid}>
      {items.map((item) => (
        <Pressable
          key={item.id}
          onPress={item.onPress}
          style={({ pressed }) => [
            styles.quickTile,
            { backgroundColor: t.card, borderColor: t.border, transform: [{ scale: pressed ? 0.97 : 1 }] },
          ]}
        >
          <View style={[styles.quickIcon, { backgroundColor: `${t.primary}12` }]}>
            <MfgIcon name={item.icon} size={22} color={t.primary} />
          </View>
          <Text style={[styles.quickLabel, { color: t.text }]} numberOfLines={2}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function SectionCard({
  title,
  icon,
  actionLabel,
  onAction,
  children,
  style,
}: {
  title: string;
  icon?: MfgIconName;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const t = useTheme();
  return (
    <View style={[styles.sectionCard, { backgroundColor: t.card, borderColor: t.border }, style]}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionTitleRow}>
          {icon ? (
            <View style={[styles.sectionIcon, { backgroundColor: `${t.primary}12` }]}>
              <MfgIcon name={icon} size={16} color={t.primary} />
            </View>
          ) : null}
          <Text style={[styles.sectionTitle, { color: t.text }]}>{title}</Text>
        </View>
        {actionLabel && onAction ? (
          <Pressable onPress={onAction} style={styles.sectionAction}>
            <Text style={[styles.sectionLink, { color: t.primary }]}>{actionLabel}</Text>
            <MfgIcon name="chevron-right" size={16} color={t.primary} />
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export function AttentionList({
  items,
  onPress,
}: {
  items: AttentionItem[];
  onPress: (screen: string) => void;
}) {
  const t = useTheme();
  if (!items.length) {
    return (
      <SectionCard title="Attention" icon="shield">
        <View style={styles.caughtUp}>
          <View style={[styles.caughtUpIcon, { backgroundColor: '#dcfce7' }]}>
            <MfgIcon name="check" size={22} color="#16a34a" />
          </View>
          <Text style={[styles.caughtUpText, { color: t.text }]}>All caught up</Text>
          <Text style={[styles.caughtUpSub, { color: t.muted }]}>No urgent items right now</Text>
        </View>
      </SectionCard>
    );
  }
  const toneStyle = {
    danger: { bg: '#fee2e2', color: '#dc2626', icon: 'alert' as MfgIconName },
    warning: { bg: '#fef3c7', color: '#d97706', icon: 'alert' as MfgIconName },
    info: { bg: '#dbeafe', color: '#2563eb', icon: 'info' as MfgIconName },
  };
  return (
    <SectionCard title="Needs attention" icon="alert">
      {items.map((item, idx) => {
        const tone = toneStyle[item.tone];
        return (
          <Pressable
            key={item.id}
            onPress={() => onPress(item.screen)}
            style={[
              styles.attentionRow,
              idx < items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: t.border },
            ]}
          >
            <View style={[styles.attentionIcon, { backgroundColor: tone.bg }]}>
              <MfgIcon name={tone.icon} size={18} color={tone.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.attentionTitle, { color: t.text }]}>{item.title}</Text>
              <Text style={[styles.attentionMsg, { color: t.muted }]}>{item.message}</Text>
            </View>
            <MfgIcon name="chevron-right" size={18} color={t.muted} />
          </Pressable>
        );
      })}
    </SectionCard>
  );
}

export function MetricRows({
  rows,
}: {
  rows: Array<{ label: string; value: string; tone?: 'danger' | 'warning' | 'neutral'; icon?: MfgIconName }>;
}) {
  const t = useTheme();
  const colors = { danger: '#dc2626', warning: '#d97706', neutral: t.text };
  return (
    <View style={{ gap: 4 }}>
      {rows.map((row) => (
        <View key={row.label} style={styles.metricRow}>
          <View style={styles.metricLeft}>
            {row.icon ? (
              <View style={[styles.metricIcon, { backgroundColor: `${t.primary}0a` }]}>
                <MfgIcon name={row.icon} size={14} color={t.primary} />
              </View>
            ) : null}
            <Text style={[styles.metricLabel, { color: t.muted }]}>{row.label}</Text>
          </View>
          <Text style={[styles.metricValue, { color: colors[row.tone ?? 'neutral'] }]}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

export function ActivityFeed({ items }: { items: ActivityItem[] }) {
  const t = useTheme();
  if (!items.length) {
    return (
      <View style={styles.emptyActivity}>
        <MfgIcon name="activity" size={28} color={t.muted} />
        <Text style={[styles.emptyActivityText, { color: t.muted }]}>No activity today</Text>
      </View>
    );
  }
  const icon: Record<ActivityItem['type'], MfgIconName> = {
    sale: 'receipt',
    payment: 'card',
    stock: 'cube',
    expense: 'wallet',
  };
  return (
    <View>
      {items.map((item, idx) => (
        <View
          key={item.id}
          style={[
            styles.activityRow,
            idx < items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: t.border },
          ]}
        >
          <View style={[styles.activityIcon, { backgroundColor: `${t.primary}10` }]}>
            <MfgIcon name={icon[item.type]} size={18} color={t.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.activityTitle, { color: t.text }]}>{item.title}</Text>
            <Text style={[styles.activitySub, { color: t.muted }]}>{item.subtitle}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {item.amount ? <Text style={[styles.activityAmt, { color: t.text }]}>{item.amount}</Text> : null}
            <Text style={[styles.activityTime, { color: t.muted }]}>{relativeTime(item.at)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function BranchSwitchingOverlay({ branchName }: { branchName: string }) {
  const t = useTheme();
  return (
    <View style={styles.switchOverlay}>
      <View style={[styles.switchCard, { backgroundColor: t.card }]}>
        <MfgIcon name="business" size={28} color={t.primary} />
        <Text style={[styles.switchTitle, { color: t.muted }]}>Switching branch</Text>
        <Text style={[styles.switchBranch, { color: t.text }]}>{branchName}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.lg,
    overflow: 'hidden',
  },
  heroOrb: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.08)',
    top: -30,
    right: -20,
  },
  heroOrb2: {
    width: 80,
    height: 80,
    top: 60,
    right: 40,
    opacity: 0.5,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroGreetRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroGreeting: { color: 'rgba(255,255,255,0.9)', fontSize: 14, fontWeight: '600' },
  heroBell: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCompany: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: spacing.lg,
  },
  heroBranchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 8 },
  heroBranch: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  heroMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' },
  heroMeta: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600' },
  heroCodePill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  heroCode: { color: '#fff', fontSize: 11, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.xl,
    paddingBottom: 36,
    maxHeight: '65%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#cbd5e1',
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  modalTitle: { ...typography.sectionTitle, marginBottom: spacing.md },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    marginBottom: 4,
  },
  modalIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalItemText: { fontSize: 16, fontWeight: '700' },
  modalItemSub: { fontSize: 12, marginTop: 2 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: spacing.lg },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    minWidth: '46%',
  },
  kpiIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  kpiLabel: { fontSize: 12, fontWeight: '600' },
  kpiValue: { fontSize: 22, fontWeight: '800', marginTop: 2, letterSpacing: -0.3 },
  kpiTrendRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  kpiTrend: { fontSize: 11, fontWeight: '700' },
  primaryActions: { gap: 10, marginBottom: spacing.lg },
  newSaleBtn: { borderRadius: radius.lg, overflow: 'hidden' },
  newSaleGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    gap: 12,
    minHeight: 72,
  },
  newSaleIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  newSaleText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  newSaleSub: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 2, fontWeight: '500' },
  voiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: 12,
  },
  voiceIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceTitle: { fontSize: 16, fontWeight: '800' },
  voiceSub: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickTile: {
    width: '31%',
    flexGrow: 1,
    minWidth: 100,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
  },
  quickIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickLabel: { fontSize: 12, fontWeight: '700', textAlign: 'center', lineHeight: 16 },
  sectionCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  sectionIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { ...typography.sectionTitle, fontSize: 16 },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sectionLink: { fontSize: 13, fontWeight: '700' },
  caughtUp: { alignItems: 'center', paddingVertical: spacing.lg },
  caughtUpIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  caughtUpText: { fontSize: 16, fontWeight: '800' },
  caughtUpSub: { fontSize: 13, marginTop: 4 },
  attentionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  attentionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionTitle: { fontSize: 14, fontWeight: '700' },
  attentionMsg: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  metricLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  metricIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricLabel: { fontSize: 14, fontWeight: '500' },
  metricValue: { fontSize: 15, fontWeight: '800' },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  activityIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityTitle: { fontSize: 14, fontWeight: '700' },
  activitySub: { fontSize: 12, marginTop: 2 },
  activityAmt: { fontSize: 14, fontWeight: '800' },
  activityTime: { fontSize: 11, marginTop: 2 },
  emptyActivity: { alignItems: 'center', paddingVertical: spacing.xl, gap: 8 },
  emptyActivityText: { fontSize: 14, fontWeight: '600' },
  switchOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  switchCard: {
    borderRadius: radius.xl,
    paddingHorizontal: 32,
    paddingVertical: 28,
    alignItems: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 6,
  },
  switchTitle: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  switchBranch: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
});
