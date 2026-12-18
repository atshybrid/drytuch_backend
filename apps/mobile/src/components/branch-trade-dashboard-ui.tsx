import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  FadeInRight,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import type { DashboardModuleGroup } from '../lib/manager-dashboard-modules';
import { MfgIcon, type MfgIconName } from './mfg-icons';
import { greetingForHour } from './mfg-ui';
import { formatInr, relativeTime } from '../lib/format';
import type {
  ActivityItem,
  AttentionItem,
  PaymentBreakdown,
  SalesChartPoint,
  StaffSalesRow,
} from '../hooks/use-branch-dashboard';
import type { BranchSummary } from '../lib/branch-context';
import { spacing } from '../theme/design-tokens';
import { TRADE_DESK, tradeDeskScreenStyle } from '../theme/mfg-tokens';
import { useBranchDeskBriefing } from '../hooks/use-branch-desk-briefing';
import { setDeskBriefingMuted } from '../lib/branch-desk-briefing';

export { TRADE_DESK, tradeDeskScreenStyle };

const R = 8;
const HPAD = spacing.lg;

function SectionHeader({
  title,
  right,
}: {
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {right ?? null}
    </View>
  );
}

function Surface({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.surface, style]}>{children}</View>;
}

/** @deprecated Use TradeDashboardHero on branch home */
export function TradeDeskHeader(props: TradeDashboardHeroProps) {
  return <TradeDashboardHero {...props} variant="light" />;
}

export type TradeDashboardHeroProps = {
  userName: string;
  roleLabel: string;
  companyName: string;
  branch: BranchSummary;
  branches: BranchSummary[];
  onSelectBranch: (id: string) => void;
  attentionCount?: number;
  onBellPress?: () => void;
  onAvatarPress?: () => void;
  displayDate?: string;
  /** e.g. temporary deputation to host branch */
  contextLine?: string;
  variant?: 'command' | 'light';
  metrics?: Array<{ key: string; label: string; value: string; onPress?: () => void }>;
  /** Shown under metrics on manager hero (e.g. branch today summary). */
  metricsCaption?: string;
  primaryAction?: { label: string; onPress: () => void };
  /** Manager: dominant today sales + where to find full bill list. */
  branchPulse?: {
    todaySalesLabel: string;
    billCount: number;
    mtdLabel: string;
    onOpenBills: () => void;
    onOpenReport: () => void;
  };
};

export function TradeDashboardHero({
  userName,
  roleLabel,
  companyName,
  branch,
  branches,
  onSelectBranch,
  attentionCount = 0,
  onBellPress,
  onAvatarPress,
  displayDate,
  contextLine,
  variant = 'light',
  metrics,
  metricsCaption,
  primaryAction,
  branchPulse,
}: TradeDashboardHeroProps) {
  const [open, setOpen] = useState(false);
  /** Branch desk staff are bound to one branch (or active deputation) — no manual switch. */
  const canSwitch = false;
  const firstName = userName.split(' ')[0] ?? userName;
  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  const isCommand = variant === 'command';
  /** Honey desk: heroes stay white; legacy `command` no longer uses dark chrome. */
  const isDarkHero = false;

  return (
    <>
      <View style={[styles.heroShell, isCommand ? styles.heroShellCommand : styles.heroShellLight]}>
        {isDarkHero ? (
          <LinearGradient
            colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.2)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroGlassSheen}
            pointerEvents="none"
          />
        ) : null}
        <View style={styles.heroTopRow}>
          <Pressable
            onPress={canSwitch ? () => setOpen(true) : undefined}
            style={[styles.branchChip, isDarkHero && styles.branchChipOnDark]}
            accessibilityRole={canSwitch ? 'button' : 'text'}
          >
            <MfgIcon name="business" size={14} color={TRADE_DESK.primary} />
            <Text style={[styles.branchChipText, isDarkHero && styles.textOnDark]} numberOfLines={1}>
              {branch.name}
              {branch.code ? ` · ${branch.code}` : ''}
            </Text>
            {canSwitch ? (
              <MfgIcon name="chevron-down" size={12} color={TRADE_DESK.muted} />
            ) : null}
          </Pressable>
          <View style={styles.headerActions}>
            <Pressable
              onPress={onBellPress}
              style={[styles.heroIconBtn, isDarkHero && styles.heroIconBtnOnDark]}
              hitSlop={8}
              disabled={!onBellPress}
            >
              <MfgIcon name="bell" size={20} color={TRADE_DESK.text} />
              {attentionCount > 0 ? <View style={styles.bellBadgeOnDark} /> : null}
            </Pressable>
            <Pressable
              onPress={onAvatarPress}
              style={[styles.heroAvatar, isDarkHero && styles.heroAvatarOnDark]}
              hitSlop={8}
              disabled={!onAvatarPress}
            >
              <Text style={[styles.avatarText, isDarkHero && { color: TRADE_DESK.primaryDark }]}>{initials || '?'}</Text>
            </Pressable>
          </View>
        </View>

        <Text style={[styles.heroEyebrow, isDarkHero && styles.heroEyebrowOnDark]}>{greetingForHour()}</Text>
        <Text style={[styles.heroName, isDarkHero && styles.textOnDark]} numberOfLines={1}>{firstName}</Text>
        <View style={styles.heroMetaRow}>
          <Text style={[styles.heroRole, isDarkHero && styles.heroRoleOnDark]}>{roleLabel}</Text>
          {displayDate ? (
            <Text style={[styles.heroDate, isDarkHero && styles.heroDateOnDark]}>{displayDate}</Text>
          ) : null}
        </View>
        <Text style={[styles.heroCompany, isDarkHero && styles.heroCompanyOnDark]} numberOfLines={1}>
          {companyName}
        </Text>
        {contextLine ? (
          <Text
            style={[
              styles.heroDate,
              isDarkHero && styles.heroDateOnDark,
              { marginTop: 4, fontWeight: '600' },
            ]}
            numberOfLines={2}
          >
            {contextLine}
          </Text>
        ) : null}

        {branchPulse ? (
          <View style={styles.heroPulseGlass}>
            <Text style={styles.heroPulseEyebrow}>Today at this branch</Text>
            <Text style={styles.heroPulseAmountLight}>{branchPulse.todaySalesLabel}</Text>
            <Text style={styles.heroPulseSubLight}>
              {branchPulse.billCount} bill{branchPulse.billCount === 1 ? '' : 's'} today · MTD {branchPulse.mtdLabel}
            </Text>
            <View style={styles.heroPulseActions}>
              <Pressable onPress={branchPulse.onOpenBills} style={styles.heroPulseChipLight}>
                <MfgIcon name="sale" size={16} color={TRADE_DESK.forest} />
                <Text style={styles.heroPulseChipTextLight}>Sales tab · all bills</Text>
              </Pressable>
              <Pressable onPress={branchPulse.onOpenReport} style={styles.heroPulseChipSecondaryLight}>
                <MfgIcon name="chart" size={16} color={TRADE_DESK.muted} />
                <Text style={styles.heroPulseChipTextSecondaryLight}>Full report</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {metrics && metrics.length > 0 ? (
          <View style={styles.heroMetrics}>
            {metrics.map((m) => (
              <Pressable
                key={m.key}
                onPress={m.onPress}
                disabled={!m.onPress}
                style={[styles.heroMetricCell, isDarkHero && styles.heroMetricCellOnDark]}
              >
                <Text style={[styles.heroMetricValue, isDarkHero && styles.textOnDark]}>{m.value}</Text>
                <Text style={[styles.heroMetricLabel, isDarkHero && styles.heroMetricLabelOnDark]}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {metricsCaption ? (
          <Text style={[styles.heroMetricsCaption, isDarkHero && styles.heroMetricsCaptionOnDark]} numberOfLines={2}>
            {metricsCaption}
          </Text>
        ) : null}

        {primaryAction ? (
          <Pressable
            onPress={primaryAction.onPress}
            style={({ pressed }) => [
              styles.heroPrimaryBtn,
              pressed && { opacity: 0.92 },
            ]}
          >
            <MfgIcon name="sale" size={20} color={TRADE_DESK.primaryDark} />
            <Text style={styles.heroPrimaryBtnText}>{primaryAction.label}</Text>
            <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.primaryDark} />
          </Pressable>
        ) : null}
      </View>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setOpen(false)}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Switch branch</Text>
            <ScrollView>
              {branches.map((b) => (
                <Pressable
                  key={b.id}
                  onPress={() => {
                    setOpen(false);
                    onSelectBranch(b.id);
                  }}
                  style={[styles.modalItem, b.id === branch.id && styles.modalItemActive]}
                >
                  <Text style={styles.modalItemText}>{b.name}</Text>
                  {b.code ? <Text style={styles.modalItemSub}>{b.code}</Text> : null}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

export function TradeDeskScroll({
  children,
  refreshControl,
}: {
  children: React.ReactNode;
  refreshControl?: React.ReactElement;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: TRADE_DESK.bg }}
      contentContainerStyle={{ paddingTop: insets.top, paddingBottom: spacing.xxl + 24 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl as React.ReactElement<import('react-native').RefreshControlProps> | undefined}
    >
      {children}
    </ScrollView>
  );
}

export function TradeBranchSwitchingOverlay({ branchName }: { branchName: string }) {
  return (
    <View style={styles.switchOverlay}>
      <View style={styles.switchCard}>
        <ActivityIndicator color={TRADE_DESK.primary} />
        <Text style={styles.switchTitle}>Switching branch</Text>
        <Text style={styles.switchSub}>{branchName}</Text>
      </View>
    </View>
  );
}

export function TradeAllClear() {
  return null;
}

function attentionSeverity(item: AttentionItem): 'danger' | 'warning' | 'info' {
  if (item.tone === 'danger') return 'danger';
  if (item.tone === 'warning') return 'warning';
  return 'info';
}

const SEVERITY_STYLES = {
  danger: { bar: TRADE_DESK.alert, bg: '#FBE9E6', cta: TRADE_DESK.alert },
  warning: { bar: TRADE_DESK.earthLight, bg: '#F3E6D2', cta: TRADE_DESK.earth },
  info: { bar: TRADE_DESK.forest, bg: TRADE_DESK.heroBg, cta: TRADE_DESK.forest },
} as const;

function PriorityCountBadge({ count }: { count: number }) {
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(withTiming(1.12, { duration: 600 }), withTiming(1, { duration: 600 })),
      -1,
      true,
    );
  }, [count, pulse]);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  return (
    <Animated.View style={[styles.priorityCount, animStyle]}>
      <Text style={styles.priorityCountText}>{count}</Text>
    </Animated.View>
  );
}

export function TradePriorityPanel({
  items,
  onPress,
  branchName,
  todaySales,
  voiceBriefing,
}: {
  items: AttentionItem[];
  onPress: (screen: string) => void;
  branchName?: string;
  todaySales?: number;
  /** Manager home: auto briefing once per day + mic chip */
  voiceBriefing?: boolean;
}) {
  const { speaking, preview, speakBriefing, stop, muted, setMuted } = useBranchDeskBriefing(
    items,
    { branchName, todaySales },
    { autoOnMount: voiceBriefing },
  );
  const micPulse = useSharedValue(1);
  useEffect(() => {
    if (!speaking) {
      micPulse.value = 1;
      return;
    }
    micPulse.value = withRepeat(
      withSequence(withTiming(1.15, { duration: 400 }), withTiming(1, { duration: 400 })),
      -1,
      true,
    );
  }, [speaking, micPulse]);
  const micAnim = useAnimatedStyle(() => ({ transform: [{ scale: micPulse.value }] }));

  return (
    <View style={styles.priorityBlock}>
      <View style={styles.priorityHead}>
        <Text style={styles.priorityTitle}>Today’s priorities</Text>
        {items.length > 0 ? (
          <PriorityCountBadge count={items.length} />
        ) : (
          <View style={styles.priorityOk}>
            <MfgIcon name="check" size={14} color={TRADE_DESK.positive} />
            <Text style={styles.priorityOkText}>Clear</Text>
          </View>
        )}
      </View>

      {voiceBriefing ? (
        <View style={styles.briefingRow}>
          <Pressable
            onPress={() => {
              if (muted) return;
              if (speaking) stop();
              else void speakBriefing();
            }}
            style={({ pressed }) => [styles.briefingChip, { flex: 1 }, pressed && { opacity: 0.92 }]}
            accessibilityRole="button"
            accessibilityLabel={speaking ? 'Stop voice update' : 'Play voice update'}
          >
            <Animated.View style={[styles.briefingMic, speaking && styles.briefingMicOn, micAnim]}>
              <MfgIcon name="mic" size={18} color={speaking ? '#fff' : TRADE_DESK.forest} />
            </Animated.View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.briefingChipTitle}>
                {speaking ? 'వాయిస్ ప్లే అవుతోంది…' : muted ? 'వాయిస్ ఆఫ్' : 'వినండి — ఈ రోజు ప్రాధాన్యత'}
              </Text>
              <Text style={styles.briefingChipSub} numberOfLines={1}>
                {muted ? 'ఆటో వాయిస్ మ్యూట్ (మ్యూట్ బటన్ తిరిగి ఆన్)' : preview}
              </Text>
            </View>
            <MfgIcon name={speaking ? 'minus' : 'chevron-right'} size={18} color={TRADE_DESK.muted} />
          </Pressable>
          <Pressable
            onPress={() => {
              const next = !muted;
              setMuted(next);
              void setDeskBriefingMuted(next);
              if (next) stop();
            }}
            style={({ pressed }) => [styles.briefingMuteBtn, pressed && { opacity: 0.88 }]}
            accessibilityRole="button"
            accessibilityLabel={muted ? 'Unmute voice briefing' : 'Mute voice briefing'}
          >
            <Text style={[styles.briefingMuteLbl, muted && styles.briefingMuteLblOn]}>
              {muted ? 'ఆన్' : 'మ్యూట్'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {!items.length ? (
        <Text style={styles.priorityEmpty}>You’re all caught up — no urgent stock or approvals right now.</Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.priorityScroll}
          decelerationRate="fast"
        >
          {items.map((item, index) => {
            const ic = attentionIcon(item);
            const sev = attentionSeverity(item);
            const palette = SEVERITY_STYLES[sev];
            return (
              <Animated.View
                key={item.id}
                entering={FadeInRight.delay(index * 70).duration(380).springify().damping(16)}
              >
                <Pressable
                  onPress={() => onPress(item.screen)}
                  style={({ pressed }) => [
                    styles.priorityCard,
                    { backgroundColor: palette.bg, borderLeftColor: palette.bar },
                    pressed && { transform: [{ scale: 0.98 }] },
                  ]}
                >
                  <View style={styles.priorityCardTop}>
                    <View style={[styles.priorityIcon, { backgroundColor: ic.bg }]}>
                      <MfgIcon name={ic.name} size={18} color={ic.color} />
                    </View>
                    <Text style={styles.priorityCardTitle} numberOfLines={2}>{item.title}</Text>
                  </View>
                  <Text style={styles.priorityCardMsg} numberOfLines={3}>{item.message}</Text>
                  <View style={styles.priorityCta}>
                    <Text style={[styles.priorityCtaText, { color: palette.cta }]}>Review</Text>
                    <MfgIcon name="chevron-right" size={16} color={palette.cta} />
                  </View>
                </Pressable>
              </Animated.View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

export function TradeWorkspaceSection({
  groups,
  title = 'Branch tools',
}: {
  groups: DashboardModuleGroup[];
  title?: string;
}) {
  if (!groups.length) return null;
  return (
    <View style={styles.workspaceWrap}>
      <Text style={styles.workspaceMainTitle}>{title}</Text>
      {groups.map((group) => (
        <View key={group.id} style={styles.workspaceGroup}>
          <Text style={styles.workspaceGroupTitle}>{group.title}</Text>
          <View style={styles.workspaceGrid}>
            {group.modules.map((mod) => (
              <Pressable
                key={mod.id}
                onPress={mod.onPress}
                style={({ pressed }) => [styles.workspaceTile, pressed && { opacity: 0.94 }]}
              >
                <View style={styles.workspaceTileTop}>
                  <View style={[styles.workspaceIcon, { backgroundColor: `${mod.accent}14` }]}>
                    <MfgIcon name={mod.icon} size={20} color={mod.accent} />
                  </View>
                  {mod.badge ? (
                    <View style={styles.workspaceBadge}>
                      <Text style={styles.workspaceBadgeText}>{mod.badge}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.workspaceTitle}>{mod.title}</Text>
                <Text style={styles.workspaceSub} numberOfLines={2}>{mod.subtitle}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export function TradeModuleSheet({
  visible,
  groups,
  onClose,
}: {
  visible: boolean;
  groups: DashboardModuleGroup[];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, Platform.OS === 'android' ? 32 : 20);
  const sheetMax = Dimensions.get('window').height * 0.9;
  const scrollMax = Math.max(240, sheetMax - 88);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable
          style={[styles.moduleSheet, { maxHeight: sheetMax, paddingBottom: 0 }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.modalHandle} />
          <Text style={styles.modalTitle}>Branch workspace</Text>
          <ScrollView
            style={{ maxHeight: scrollMax }}
            contentContainerStyle={{ paddingBottom: bottomPad + spacing.xl }}
            showsVerticalScrollIndicator
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            <TradeWorkspaceSection groups={groups} />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function TradeErrorBanner({ message }: { message: string }) {
  return (
    <View style={styles.errorBanner}>
      <MfgIcon name="alert" size={18} color={TRADE_DESK.alert} />
      <Text style={styles.errorBannerText}>{message}</Text>
    </View>
  );
}

export function TradeGlanceCarousel({
  displayDate,
  items,
  onItemPress,
}: {
  displayDate: string;
  items: Array<{
    key: string;
    label: string;
    value: string;
    trend?: number | null;
    context?: string;
    contextTone?: 'alert' | 'neutral';
    icon: MfgIconName;
    tintKey: keyof typeof TRADE_DESK.kpi;
  }>;
  onItemPress?: (key: string) => void;
}) {
  return (
    <View style={styles.glanceBlock}>
      <SectionHeader
        title="Today at a glance"
        right={<Text style={styles.dateMeta}>{displayDate}</Text>}
      />
      <View style={styles.kpiGrid}>
        {items.map((item) => {
          const tint = TRADE_DESK.kpi[item.tintKey];
          return (
            <Pressable
              key={item.key}
              onPress={onItemPress ? () => onItemPress(item.key) : undefined}
              style={({ pressed }) => [
                styles.kpiTile,
                pressed && onItemPress ? { opacity: 0.92 } : null,
              ]}
            >
              <View style={[styles.kpiIconWrap, { backgroundColor: tint.bg }]}>
                <MfgIcon name={item.icon} size={16} color={tint.tint} />
              </View>
              <Text style={styles.kpiValue} numberOfLines={1}>{item.value}</Text>
              <Text style={styles.kpiLabel}>{item.label}</Text>
              {item.trend != null ? (
                <Text
                  style={[
                    styles.kpiDelta,
                    { color: item.trend >= 0 ? TRADE_DESK.positive : TRADE_DESK.alert },
                  ]}
                >
                  {item.trend >= 0 ? '↑' : '↓'} {Math.abs(item.trend)}% vs yesterday
                </Text>
              ) : item.context ? (
                <Text
                  style={[
                    styles.kpiDelta,
                    { color: item.contextTone === 'alert' ? TRADE_DESK.alert : TRADE_DESK.muted },
                  ]}
                >
                  {item.context}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function TradeShortcutStrip({
  actions,
  onMore,
}: {
  actions: Array<{
    id: string;
    label: string;
    icon: MfgIconName;
    onPress: () => void;
  }>;
  onMore?: () => void;
}) {
  const row = actions.slice(0, 5);
  if (!row.length) return null;
  return (
    <View style={styles.stripBlock}>
      <View style={styles.stripHead}>
        <Text style={styles.stripTitle}>Shortcuts</Text>
        {onMore ? (
          <Pressable onPress={onMore} hitSlop={8}>
            <Text style={styles.linkText}>All tools</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.stripCard}>
        {row.map((a, idx) => (
          <Pressable
            key={a.id}
            onPress={a.onPress}
            style={({ pressed }) => [
              styles.stripItem,
              idx < row.length - 1 && styles.stripItemDivider,
              pressed && { opacity: 0.88 },
            ]}
          >
            <View style={styles.stripIconWrap}>
              <MfgIcon name={a.icon} size={20} color={TRADE_DESK.iconOnLight} />
            </View>
            <Text style={styles.stripLabel} numberOfLines={2}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Staff / legacy layout */
export function TradeQuickActions({
  actions,
  onViewAll,
}: {
  actions: Array<{
    id: string;
    label: string;
    icon: MfgIconName;
    primary?: boolean;
    onPress: () => void;
  }>;
  onViewAll?: () => void;
}) {
  const normalized = actions.map(({ primary: _p, ...rest }) => rest);
  return <TradeShortcutStrip actions={normalized.slice(0, 4)} onMore={onViewAll} />;
}

function attentionIcon(item: AttentionItem): { name: MfgIconName; color: string; bg: string } {
  if (item.id.includes('stock') || item.title.toLowerCase().includes('stock')) {
    return { name: 'inventory', color: TRADE_DESK.alert, bg: '#FFEBEE' };
  }
  if (item.id.includes('receipt') || item.id.includes('inbound')) {
    return { name: 'truck', color: '#E65100', bg: '#FFF3E0' };
  }
  if (item.id.includes('expense')) {
    return { name: 'document', color: '#AD1457', bg: '#FCE4EC' };
  }
  if (item.tone === 'warning') {
    return { name: 'warning', color: '#E65100', bg: '#FFF8E1' };
  }
  return { name: 'alert', color: TRADE_DESK.alert, bg: '#FFEBEE' };
}

export function TradeAttentionList(props: {
  items: AttentionItem[];
  onPress: (screen: string) => void;
}) {
  return <TradePriorityPanel {...props} />;
}

export function TradeSalesSection({
  totalLabel,
  trend,
  chart,
  payments,
  onPress,
}: {
  totalLabel: string;
  trend?: number | null;
  chart: SalesChartPoint[];
  payments: PaymentBreakdown;
  onPress?: () => void;
}) {
  const max = Math.max(...chart.map((c) => c.total), 1);
  const todayKey = chart[chart.length - 1]?.date;
  const payTotal = payments.cash + payments.upi + payments.card + payments.others;

  const payRows: Array<{ key: string; label: string; amount: number; icon: MfgIconName; tint: string; bg: string }> = [
    { key: 'cash', label: 'Cash', amount: payments.cash, icon: 'cash', tint: TRADE_DESK.positive, bg: TRADE_DESK.kpi.sales.bg },
    { key: 'upi', label: 'UPI', amount: payments.upi, icon: 'wallet', tint: TRADE_DESK.forestMuted, bg: TRADE_DESK.surfaceMuted },
    { key: 'card', label: 'Card', amount: payments.card, icon: 'card', tint: TRADE_DESK.primary, bg: TRADE_DESK.kpi.bills.bg },
    { key: 'others', label: 'Others', amount: payments.others, icon: 'more', tint: TRADE_DESK.earth, bg: TRADE_DESK.kpi.cash.bg },
  ];

  const content = (
    <View style={styles.salesFarmCard}>
      <View style={styles.salesFarmHeader}>
        <View style={styles.salesFarmHeaderGlow} />
        <View style={styles.salesFarmHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.salesFarmEyebrow}>TODAY&apos;S SALES</Text>
            <Text style={styles.salesFarmAmount}>{totalLabel}</Text>
            <Text style={styles.salesFarmSub}>Branch collections · tap for full report</Text>
          </View>
          {trend != null ? (
            <View style={[styles.salesFarmTrend, trend < 0 && styles.salesFarmTrendDown]}>
              <MfgIcon name={trend >= 0 ? 'trending' : 'trending-down'} size={14} color={trend >= 0 ? '#A8E6C1' : '#FFCDD2'} />
              <Text style={styles.salesFarmTrendText}>
                {trend >= 0 ? '+' : ''}{trend}%
              </Text>
            </View>
          ) : (
            <View style={styles.salesFarmChartIcon}>
              <MfgIcon name="chart" size={22} color="rgba(255,255,255,0.85)" />
            </View>
          )}
        </View>
      </View>

      <View style={styles.salesFarmBody}>
        <Text style={styles.salesFarmSectionLbl}>7-day trend</Text>
        <View style={styles.salesFarmChart}>
          {chart.map((point) => {
            const h = Math.max(8, Math.round((point.total / max) * 64));
            const isToday = point.date === todayKey;
            return (
              <View key={point.date} style={styles.salesFarmBarCol}>
                <View
                  style={[
                    styles.salesFarmBar,
                    {
                      height: h,
                      backgroundColor: isToday ? TRADE_DESK.forest : TRADE_DESK.heroAccent,
                      borderColor: isToday ? TRADE_DESK.forestMuted : TRADE_DESK.border,
                    },
                    isToday && styles.salesFarmBarToday,
                  ]}
                />
                <Text style={[styles.salesFarmBarLbl, isToday && styles.salesFarmBarLblToday]} numberOfLines={1}>
                  {point.label.replace(/\s.*/, '')}
                </Text>
              </View>
            );
          })}
        </View>

        <Text style={[styles.salesFarmSectionLbl, { marginTop: spacing.md }]}>Payment mix</Text>
        <View style={styles.salesFarmPayGrid}>
          {payRows.map((row) => {
            const pct = payTotal > 0 ? Math.round((row.amount / payTotal) * 100) : 0;
            return (
              <View key={row.key} style={[styles.salesFarmPayTile, { backgroundColor: row.bg }]}>
                <View style={styles.salesFarmPayTop}>
                  <MfgIcon name={row.icon} size={16} color={row.tint} />
                  <Text style={[styles.salesFarmPayPct, { color: row.tint }]}>{pct}%</Text>
                </View>
                <Text style={styles.salesFarmPayLabel}>{row.label}</Text>
                <Text style={styles.salesFarmPayAmt}>{formatInr(row.amount)}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {onPress ? (
        <View style={styles.salesFarmFooter}>
          <Text style={styles.salesFarmFooterText}>Open sales report</Text>
          <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.forest} />
        </View>
      ) : null}
    </View>
  );

  if (!onPress) {
    return <View style={styles.blockPad}>{content}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.blockPad, pressed && { opacity: 0.97 }]}
    >
      {content}
    </Pressable>
  );
}

/** Manager: biller-wise share of today’s branch sales (full list in Sales report). */
export function TradeBillerSalesMonitor({
  todayTotal,
  rows,
  onPressReport,
  onPressBiller,
}: {
  todayTotal: number;
  rows: StaffSalesRow[];
  onPressReport?: () => void;
  onPressBiller?: (staffKey: string) => void;
}) {
  const max = Math.max(todayTotal, ...rows.map((r) => r.grandTotal), 1);
  const top = rows.slice(0, 6);

  return (
    <View style={styles.blockPad}>
      <SectionHeader
        title="Who sold today"
        right={
          onPressReport ? (
            <Pressable onPress={onPressReport} hitSlop={8}>
              <Text style={styles.sectionLink}>Report</Text>
            </Pressable>
          ) : null
        }
      />
      <Text style={styles.sectionHint}>
        Share of today&apos;s {formatInr(todayTotal)}. Every bill is in the bottom Sales tab.
      </Text>
      <Surface>
        {top.length === 0 ? (
          <Text style={styles.emptyMeta}>No branch sales yet today.</Text>
        ) : (
          top.map((row, idx) => {
            const pct = todayTotal > 0 ? Math.round((row.grandTotal / todayTotal) * 100) : 0;
            const barW = Math.max(6, Math.round((row.grandTotal / max) * 100));
            const rowBody = (
              <>
                <View style={styles.billerRowTop}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.listTitle} numberOfLines={1}>{row.staffName}</Text>
                    <Text style={styles.listSub} numberOfLines={1}>
                      {row.billCount} bill{row.billCount === 1 ? '' : 's'}
                      {row.employeeCode ? ` · ${row.employeeCode}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.billerAmt}>{formatInr(row.grandTotal)}</Text>
                    <Text style={styles.billerPct}>{pct}%</Text>
                  </View>
                </View>
                <View style={styles.billerBarTrack}>
                  <View style={[styles.billerBarFill, { width: `${barW}%` }]} />
                </View>
              </>
            );
            if (!onPressBiller) {
              return (
                <View
                  key={row.staffKey}
                  style={[styles.billerRow, idx < top.length - 1 && styles.listRowBorder]}
                >
                  {rowBody}
                </View>
              );
            }
            return (
              <Pressable
                key={row.staffKey}
                onPress={() => onPressBiller(row.staffKey)}
                style={({ pressed }) => [
                  styles.billerRow,
                  idx < top.length - 1 && styles.listRowBorder,
                  pressed && { opacity: 0.92 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`${row.staffName} sales today`}
                accessibilityHint="Opens today's bills for this biller"
              >
                {rowBody}
              </Pressable>
            );
          })
        )}
        {rows.length > top.length ? (
          <Text style={[styles.emptyMeta, { paddingTop: spacing.sm }]}>
            +{rows.length - top.length} more biller{rows.length - top.length === 1 ? '' : 's'} in sales report
          </Text>
        ) : null}
      </Surface>
    </View>
  );
}

function activityVisual(type: ActivityItem['type']) {
  switch (type) {
    case 'sale':
      return { icon: 'sale' as MfgIconName, color: TRADE_DESK.positive, bg: '#EEF6EF' };
    case 'stock':
      return { icon: 'archive' as MfgIconName, color: '#1565C0', bg: '#EEF4FB' };
    case 'expense':
      return { icon: 'document' as MfgIconName, color: TRADE_DESK.primary, bg: TRADE_DESK.surfaceMuted };
    default:
      return { icon: 'activity' as MfgIconName, color: TRADE_DESK.muted, bg: TRADE_DESK.surfaceMuted };
  }
}

export function TradeActivityFeed({
  items,
  onItemPress,
}: {
  items: ActivityItem[];
  onItemPress?: (item: ActivityItem) => void;
}) {
  return (
    <View style={styles.blockPad}>
      <SectionHeader title="Recent activity" />
      <Surface>
        {!items.length ? (
          <Text style={styles.emptyMeta}>No activity yet today.</Text>
        ) : (
          items.map((item, idx) => {
            const vis = activityVisual(item.type);
            return (
              <Pressable
                key={item.id}
                onPress={onItemPress ? () => onItemPress(item) : undefined}
                style={[styles.listRow, idx < items.length - 1 && styles.listRowBorder]}
              >
                <View style={[styles.listIcon, { backgroundColor: vis.bg }]}>
                  <MfgIcon name={vis.icon} size={18} color={vis.color} />
                </View>
                <View style={styles.listBody}>
                  <Text style={styles.listTitle}>{item.title}</Text>
                  <Text style={styles.listSub} numberOfLines={1}>{item.subtitle}</Text>
                </View>
                <View style={styles.activityEnd}>
                  {item.amount ? <Text style={styles.activityAmt}>{item.amount}</Text> : null}
                  <Text style={styles.activityTime}>{relativeTime(item.at)}</Text>
                </View>
                {onItemPress ? <MfgIcon name="chevron-right" size={18} color={TRADE_DESK.meta} /> : null}
              </Pressable>
            );
          })
        )}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: HPAD,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  headerMain: { flex: 1, minWidth: 0 },
  greetEyebrow: {
    fontSize: 13,
    fontWeight: '500',
    color: TRADE_DESK.muted,
    letterSpacing: 0.1,
  },
  userName: {
    fontSize: 22,
    fontWeight: '700',
    color: TRADE_DESK.text,
    letterSpacing: -0.3,
    marginTop: 2,
  },
  branchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  branchMeta: {
    fontSize: 13,
    fontWeight: '500',
    color: TRADE_DESK.textSecondary,
    flexShrink: 1,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { padding: 6, position: 'relative' },
  bellBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: TRADE_DESK.alert,
    borderWidth: 1.5,
    borderColor: TRADE_DESK.bg,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: TRADE_DESK.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.divider,
  },
  brandMark: {
    width: 32,
    height: 32,
    borderRadius: R,
    backgroundColor: TRADE_DESK.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: { fontSize: 14, fontWeight: '600', color: TRADE_DESK.text },
  brandSub: {
    fontSize: 10,
    fontWeight: '600',
    color: TRADE_DESK.meta,
    letterSpacing: 0.8,
    marginTop: 1,
  },
  hero: {
    marginHorizontal: HPAD,
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: R,
    backgroundColor: TRADE_DESK.heroBg,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  heroCopy: { flex: 1, paddingRight: spacing.sm },
  heroTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: TRADE_DESK.text,
    lineHeight: 20,
  },
  heroSub: {
    fontSize: 12,
    fontWeight: '500',
    color: TRADE_DESK.muted,
    marginTop: 4,
  },
  heroVisual: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    opacity: 0.85,
  },
  glanceBlock: { paddingHorizontal: HPAD, marginBottom: spacing.lg },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: TRADE_DESK.text,
    letterSpacing: -0.2,
  },
  sectionLink: {
    fontSize: 13,
    fontWeight: '700',
    color: TRADE_DESK.forest,
  },
  sectionHint: {
    fontSize: 12,
    fontWeight: '500',
    color: TRADE_DESK.muted,
    lineHeight: 17,
    marginTop: -4,
    marginBottom: spacing.sm,
  },
  billerRow: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  billerRowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  billerAmt: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  billerPct: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.meta, marginTop: 2 },
  billerBarTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: TRADE_DESK.surfaceMuted,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  billerBarFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: TRADE_DESK.forest,
  },
  dateMeta: { fontSize: 11, fontWeight: '500', color: TRADE_DESK.meta },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiTile: {
    width: '48%',
    flexGrow: 1,
    minWidth: '46%',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: R,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
  },
  kpiIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '700',
    color: TRADE_DESK.text,
    letterSpacing: -0.3,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: TRADE_DESK.muted,
    marginTop: 2,
  },
  kpiDelta: { fontSize: 10, fontWeight: '500', marginTop: 6 },
  quickBlock: { paddingHorizontal: HPAD, marginBottom: spacing.lg },
  linkText: { fontSize: 12, fontWeight: '600', color: TRADE_DESK.primary },
  quickRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'stretch' },
  quickPrimary: {
    flex: 1,
    minWidth: 120,
    backgroundColor: TRADE_DESK.primary,
    borderRadius: R,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  quickPrimaryLabel: { color: '#fff', fontWeight: '600', fontSize: 14 },
  quickSecondaryRow: { flex: 1, flexDirection: 'row', gap: spacing.xs },
  quickSecondary: {
    flex: 1,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderRadius: R,
    paddingVertical: spacing.sm,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 72,
  },
  quickSecIcon: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: TRADE_DESK.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  quickSecLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: TRADE_DESK.textSecondary,
    textAlign: 'center',
    lineHeight: 12,
  },
  blockPad: { paddingHorizontal: HPAD, marginBottom: spacing.lg },
  surface: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: R,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  listRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: TRADE_DESK.divider,
  },
  listIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listBody: { flex: 1, minWidth: 0 },
  listTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: TRADE_DESK.text,
  },
  listSub: {
    fontSize: 12,
    fontWeight: '400',
    color: TRADE_DESK.muted,
    marginTop: 2,
    lineHeight: 16,
  },
  salesTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
  salesAmount: {
    fontSize: 22,
    fontWeight: '700',
    color: TRADE_DESK.text,
    letterSpacing: -0.4,
  },
  trendPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  trendUp: { backgroundColor: '#EEF6EF' },
  trendDown: { backgroundColor: '#FFEBEE' },
  trendPillText: { fontSize: 11, fontWeight: '600' },
  chartCaption: {
    fontSize: 11,
    fontWeight: '500',
    color: TRADE_DESK.meta,
    marginTop: 4,
    marginBottom: spacing.sm,
  },
  salesBody: { flexDirection: 'row', gap: spacing.md, paddingBottom: spacing.sm },
  chartArea: {
    flex: 1.1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 72,
    paddingTop: spacing.xs,
  },
  barCol: { flex: 1, alignItems: 'center' },
  bar: { width: '72%', borderRadius: 3, minHeight: 6 },
  barLabel: { fontSize: 8, color: TRADE_DESK.meta, marginTop: 4 },
  payCol: { flex: 1, justifyContent: 'center', gap: 6 },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  payLabel: { flex: 1, fontSize: 11, fontWeight: '500', color: TRADE_DESK.textSecondary },
  payAmt: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.text },
  activityEnd: { alignItems: 'flex-end', marginRight: 2 },
  activityAmt: { fontSize: 13, fontWeight: '600', color: TRADE_DESK.text },
  activityTime: { fontSize: 10, fontWeight: '500', color: TRADE_DESK.meta, marginTop: 2 },
  emptyMeta: {
    fontSize: 12,
    color: TRADE_DESK.muted,
    paddingVertical: spacing.md,
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(44,36,25,0.35)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: TRADE_DESK.surface,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    padding: spacing.lg,
    maxHeight: '70%',
  },
  modalHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: TRADE_DESK.divider,
    marginBottom: spacing.md,
  },
  modalTitle: { fontSize: 17, fontWeight: '600', color: TRADE_DESK.text, marginBottom: spacing.md },
  modalItem: { paddingVertical: spacing.md, paddingHorizontal: spacing.xs, borderRadius: R },
  modalItemActive: { backgroundColor: TRADE_DESK.surfaceMuted },
  modalItemText: { fontSize: 15, fontWeight: '600', color: TRADE_DESK.text },
  modalItemSub: { fontSize: 12, color: TRADE_DESK.muted, marginTop: 2 },
  switchOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(44,36,25,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  switchCard: {
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    padding: spacing.xl,
    minWidth: 240,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
  },
  switchTitle: { marginTop: spacing.md, fontSize: 13, fontWeight: '600', color: TRADE_DESK.muted },
  switchSub: { marginTop: 4, fontSize: 17, fontWeight: '700', color: TRADE_DESK.text, textAlign: 'center' },
  allClear: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#EEF6EF',
    borderRadius: R,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#C8E6C9',
  },
  allClearIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allClearTitle: { fontSize: 14, fontWeight: '700', color: TRADE_DESK.text },
  allClearSub: { fontSize: 12, color: TRADE_DESK.textSecondary, marginTop: 2 },
  workspaceWrap: { paddingBottom: spacing.md },
  workspaceMainTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TRADE_DESK.text,
    paddingHorizontal: HPAD,
    marginBottom: spacing.md,
    letterSpacing: -0.2,
  },
  workspaceGroup: { paddingHorizontal: HPAD, marginBottom: spacing.lg },
  workspaceGroupTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: TRADE_DESK.meta,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  workspaceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  workspaceTile: {
    width: '48%',
    flexGrow: 1,
    minWidth: '46%',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 12,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
    minHeight: 112,
  },
  workspaceTileTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  workspaceIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workspaceBadge: {
    backgroundColor: '#FFEBEE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  workspaceBadgeText: { fontSize: 10, fontWeight: '800', color: TRADE_DESK.alert },
  workspaceTitle: { fontSize: 15, fontWeight: '700', color: TRADE_DESK.text },
  workspaceSub: { fontSize: 11, fontWeight: '500', color: TRADE_DESK.muted, marginTop: 4, lineHeight: 15 },
  moduleSheet: {
    backgroundColor: TRADE_DESK.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: spacing.lg,
    maxHeight: '88%',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: HPAD,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: R,
    backgroundColor: '#FFEBEE',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#FFCDD2',
  },
  errorBannerText: { flex: 1, fontSize: 13, fontWeight: '500', color: TRADE_DESK.text },
  heroShell: {
    marginHorizontal: HPAD,
    marginBottom: spacing.lg,
    borderRadius: 20,
    padding: spacing.lg,
    overflow: 'hidden',
  },
  heroShellCommand: {
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    shadowColor: '#0E1D15',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  heroGlassSheen: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 20,
  },
  heroShellLight: {
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  branchChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  branchChipOnDark: { backgroundColor: 'rgba(255,255,255,0.12)' },
  branchChipText: { flex: 1, fontSize: 12, fontWeight: '600', color: TRADE_DESK.textSecondary },
  textOnDark: { color: '#FFF' },
  heroIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  heroIconBtnOnDark: { backgroundColor: 'rgba(255,255,255,0.1)' },
  bellBadgeOnDark: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: TRADE_DESK.earthLight,
    borderWidth: 1.5,
    borderColor: TRADE_DESK.forestDeep,
  },
  heroAvatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarOnDark: { backgroundColor: '#F5E6D8' },
  heroEyebrow: { fontSize: 13, fontWeight: '500', color: TRADE_DESK.muted },
  heroEyebrowOnDark: { color: '#D4C4B0' },
  heroName: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5, color: TRADE_DESK.text, marginTop: 2 },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: spacing.sm,
  },
  heroRole: { fontSize: 13, fontWeight: '600', color: TRADE_DESK.primary },
  heroRoleOnDark: { color: '#E8D5C4' },
  heroDate: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.meta },
  heroDateOnDark: { color: '#A89888' },
  heroCompany: { fontSize: 12, fontWeight: '500', color: TRADE_DESK.muted, marginTop: 4 },
  heroCompanyOnDark: { color: '#B8A99A' },
  heroMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  heroMetricCell: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 92,
    maxWidth: '32%',
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  heroMetricCellOnDark: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  heroPulseGlass: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  heroPulseAmountLight: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.8,
    color: TRADE_DESK.forestDeep,
    marginTop: 4,
  },
  heroPulseSubLight: {
    fontSize: 13,
    fontWeight: '600',
    color: TRADE_DESK.muted,
    marginTop: 4,
  },
  heroPulseChipLight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  heroPulseChipSecondaryLight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
  },
  heroPulseChipTextLight: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.forest },
  heroPulseChipTextSecondaryLight: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.textSecondary },
  heroPulseEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: TRADE_DESK.forestMuted,
  },
  heroPulseAmount: {
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -1,
    color: '#FFF',
    marginTop: 4,
  },
  heroPulseSub: {
    fontSize: 13,
    fontWeight: '600',
    color: '#D4E8DC',
    marginTop: 4,
  },
  heroPulseActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  heroPulseChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(46, 125, 50, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(168, 230, 193, 0.35)',
  },
  heroPulseChipSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  heroPulseChipText: { fontSize: 13, fontWeight: '700', color: '#F1FFF5' },
  heroPulseChipTextSecondary: { fontSize: 13, fontWeight: '700', color: '#E8D5C4' },
  heroMetricValue: { fontSize: 15, fontWeight: '800', color: TRADE_DESK.text },
  heroMetricLabel: { fontSize: 10, fontWeight: '600', color: TRADE_DESK.muted, marginTop: 2 },
  heroMetricLabelOnDark: { color: '#C9B8A8' },
  heroMetricsCaption: {
    marginTop: spacing.sm,
    fontSize: 12,
    fontWeight: '600',
    color: TRADE_DESK.muted,
    lineHeight: 17,
  },
  heroMetricsCaptionOnDark: { color: '#D4C4B5' },
  heroPrimaryBtn: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: '#F4FAF6',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(168, 230, 193, 0.35)',
  },
  heroPrimaryBtnText: { flex: 1, fontSize: 16, fontWeight: '800', color: TRADE_DESK.forest },
  salesFarmCard: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.surface,
  },
  salesFarmHeader: {
    backgroundColor: TRADE_DESK.forest,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    overflow: 'hidden',
  },
  salesFarmHeaderGlow: {
    position: 'absolute',
    right: -24,
    top: -24,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  salesFarmHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  salesFarmEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.75)',
  },
  salesFarmAmount: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFF',
    letterSpacing: -0.8,
    marginTop: 4,
  },
  salesFarmSub: { fontSize: 11, fontWeight: '500', color: 'rgba(255,255,255,0.65)', marginTop: 6 },
  salesFarmTrend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  salesFarmTrendDown: { backgroundColor: 'rgba(179, 38, 30, 0.35)' },
  salesFarmTrendText: { fontSize: 12, fontWeight: '800', color: '#E8F5E9' },
  salesFarmChartIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  salesFarmBody: { padding: spacing.lg, backgroundColor: TRADE_DESK.surface },
  salesFarmSectionLbl: {
    fontSize: 12,
    fontWeight: '700',
    color: TRADE_DESK.primary,
    letterSpacing: 0.3,
    marginBottom: spacing.sm,
  },
  salesFarmChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 88,
    paddingTop: spacing.xs,
  },
  salesFarmBarCol: { flex: 1, alignItems: 'center' },
  salesFarmBar: {
    width: '68%',
    borderRadius: 6,
    minHeight: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  salesFarmBarToday: {
    shadowColor: TRADE_DESK.forest,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  salesFarmBarLbl: { fontSize: 9, fontWeight: '500', color: TRADE_DESK.meta, marginTop: 6 },
  salesFarmBarLblToday: { fontWeight: '800', color: TRADE_DESK.forest },
  salesFarmPayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  salesFarmPayTile: {
    width: '48%',
    flexGrow: 1,
    minWidth: '46%',
    borderRadius: 12,
    padding: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
  },
  salesFarmPayTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  salesFarmPayPct: { fontSize: 11, fontWeight: '800' },
  salesFarmPayLabel: { fontSize: 11, fontWeight: '600', color: TRADE_DESK.textSecondary, marginTop: 6 },
  salesFarmPayAmt: { fontSize: 14, fontWeight: '800', color: TRADE_DESK.text, marginTop: 2 },
  salesFarmFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: TRADE_DESK.divider,
    backgroundColor: TRADE_DESK.surfaceMuted,
  },
  salesFarmFooterText: { fontSize: 13, fontWeight: '700', color: TRADE_DESK.forest },
  priorityBlock: { marginBottom: spacing.lg },
  priorityHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: HPAD,
    marginBottom: spacing.sm,
  },
  priorityTitle: { fontSize: 17, fontWeight: '700', color: TRADE_DESK.text, letterSpacing: -0.2 },
  priorityCount: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: TRADE_DESK.alert,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  priorityCountText: { fontSize: 11, fontWeight: '800', color: '#FFF' },
  priorityOk: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  priorityOkText: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.positive },
  briefingRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm,
    marginHorizontal: HPAD,
    marginBottom: spacing.sm,
  },
  briefingMuteLbl: { fontSize: 11, fontWeight: '800', color: TRADE_DESK.forest },
  briefingMuteLblOn: { color: TRADE_DESK.muted },
  briefingMuteBtn: {
    width: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  briefingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.border,
  },
  briefingMic: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TRADE_DESK.heroBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.forestMuted,
  },
  briefingMicOn: { backgroundColor: TRADE_DESK.forest, borderColor: TRADE_DESK.forestDeep },
  briefingChipTitle: { fontSize: 13, fontWeight: '800', color: TRADE_DESK.text },
  briefingChipSub: { fontSize: 11, fontWeight: '500', color: TRADE_DESK.muted, marginTop: 2 },
  priorityEmpty: {
    fontSize: 13,
    color: TRADE_DESK.muted,
    paddingHorizontal: HPAD,
    lineHeight: 18,
  },
  priorityScroll: { paddingHorizontal: HPAD, gap: spacing.sm, paddingBottom: 4 },
  priorityCard: {
    width: 272,
    borderRadius: 16,
    padding: spacing.md,
    borderLeftWidth: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  priorityCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: 8 },
  priorityIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priorityCardTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: TRADE_DESK.text, lineHeight: 20 },
  priorityCardMsg: { fontSize: 12, lineHeight: 17, color: TRADE_DESK.textSecondary, marginBottom: spacing.sm },
  priorityCta: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  priorityCtaText: { fontSize: 13, fontWeight: '800' },
  stripBlock: { paddingHorizontal: HPAD, marginBottom: spacing.lg },
  stripHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  stripTitle: { fontSize: 17, fontWeight: '700', color: TRADE_DESK.text },
  stripCard: {
    flexDirection: 'row',
    backgroundColor: TRADE_DESK.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
    overflow: 'hidden',
  },
  stripItem: { flex: 1, alignItems: 'center', paddingVertical: spacing.md, paddingHorizontal: 4 },
  stripItemDivider: {
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: TRADE_DESK.divider,
  },
  stripIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: TRADE_DESK.surfaceMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: TRADE_DESK.divider,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  stripLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: TRADE_DESK.textSecondary,
    textAlign: 'center',
    lineHeight: 13,
  },
});
