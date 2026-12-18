import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
  type ViewStyle,
} from 'react-native';
import {
  Badge,
  Button,
  Card,
  Divider,
  FAB,
  Icon,
  IconButton,
  List,
  Modal,
  Portal,
  Surface,
  Text,
  useTheme,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { greetingForHour } from '../mfg-ui';
import { formatInr, relativeTime } from '../../lib/format';
import type {
  ActivityItem,
  AttentionItem,
  PaymentBreakdown,
  SalesChartPoint,
} from '../../hooks/use-branch-dashboard';
import type { BranchSummary } from '../../lib/branch-context';
import { spacing } from '../../theme/design-tokens';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { BOTTOM_NAV_SCROLL_PAD } from '../../features/nav/branch-bottom-tab-bar';

export const MFG_DASH = {
  sales: TRADE_DESK.kpi.sales.tint,
  bills: TRADE_DESK.kpi.bills.tint,
  cash: TRADE_DESK.kpi.cash.tint,
  stock: TRADE_DESK.kpi.stock.tint,
  alert: TRADE_DESK.alert,
  hero: TRADE_DESK.heroBg,
  kpiBg: {
    sales: TRADE_DESK.kpi.sales.bg,
    bills: TRADE_DESK.kpi.bills.bg,
    cash: TRADE_DESK.kpi.cash.bg,
    stock: TRADE_DESK.kpi.stock.bg,
  },
} as const;

const HPAD = spacing.lg;

export function ManagerDashboardScroll({
  children,
  refreshControl,
  contentStyle,
  topInset,
}: {
  children: React.ReactNode;
  refreshControl?: React.ReactElement;
  contentStyle?: ViewStyle;
  topInset?: number;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const padTop = topInset ?? insets.top;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={[
        { paddingBottom: insets.bottom + BOTTOM_NAV_SCROLL_PAD + spacing.lg, paddingTop: padTop },
        contentStyle,
      ]}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl as React.ReactElement<import('react-native').RefreshControlProps> | undefined}
    >
      {children}
    </ScrollView>
  );
}

export function ManagerBranchSwitchingOverlay({ branchName }: { branchName: string }) {
  const theme = useTheme();
  return (
    <Portal>
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          backgroundColor: 'rgba(44, 36, 25, 0.35)',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100,
        }}
      >
        <Surface style={{ padding: spacing.xl, borderRadius: 16, alignItems: 'center', minWidth: 240 }} elevation={2}>
          <ActivityIndicator color={theme.colors.primary} />
          <Text variant="labelLarge" style={{ color: theme.colors.onSurfaceVariant, marginTop: spacing.md }}>
            Switching branch
          </Text>
          <Text variant="titleMedium" style={{ fontWeight: '700', marginTop: 4, textAlign: 'center' }}>
            {branchName}
          </Text>
        </Surface>
      </View>
    </Portal>
  );
}

export function ManagerTabHeader({
  title,
  subtitle,
  branchName,
  trailing,
  noInset,
}: {
  title: string;
  subtitle?: string;
  branchName?: string;
  trailing?: React.ReactNode;
  /** Set when parent scroll already applied safe-area top padding */
  noInset?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingHorizontal: HPAD, paddingTop: noInset ? spacing.sm : insets.top + spacing.sm, paddingBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Text variant="headlineSmall" style={{ fontWeight: '700' }}>{title}</Text>
          {subtitle ? (
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>{subtitle}</Text>
          ) : null}
          {branchName ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.sm }}>
              <Icon source="store-outline" size={14} color={theme.colors.primary} />
              <Text variant="labelLarge" style={{ color: theme.colors.onSurfaceVariant }} numberOfLines={1}>{branchName}</Text>
            </View>
          ) : null}
        </View>
        {trailing}
      </View>
    </View>
  );
}

export type ManagerHubItem = {
  id: string;
  title: string;
  description?: string;
  icon: string;
  iconColor?: string;
  onPress: () => void;
};

export function ManagerHubSection({ title, items }: { title?: string; items: ManagerHubItem[] }) {
  return (
    <List.Section>
      {title ? <List.Subheader>{title}</List.Subheader> : null}
      {items.map((item, idx) => (
        <React.Fragment key={item.id}>
          <List.Item
            title={item.title}
            description={item.description}
            left={(p) => <List.Icon {...p} icon={item.icon} color={item.iconColor} />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
            onPress={item.onPress}
          />
          {idx < items.length - 1 ? <Divider /> : null}
        </React.Fragment>
      ))}
    </List.Section>
  );
}

export function ManagerHubCardGrid({
  title,
  items,
  columns = 2,
}: {
  title?: string;
  items: ManagerHubItem[];
  columns?: 1 | 2;
}) {
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.lg }}>
      {title ? (
        <Text variant="titleSmall" style={{ fontWeight: '700', marginBottom: spacing.sm, color: theme.colors.onSurfaceVariant }}>
          {title}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {items.map((item) => (
          <Pressable
            key={item.id}
            onPress={item.onPress}
            style={({ pressed }) => [
              {
                width: columns === 1 ? '100%' : '48%',
                flexGrow: columns === 1 ? 1 : 0,
                opacity: pressed ? 0.92 : 1,
                transform: [{ scale: pressed ? 0.98 : 1 }],
              },
            ]}
          >
            <Surface
              style={{
                borderRadius: 16,
                padding: spacing.md,
                minHeight: 108,
                borderWidth: 1,
                borderColor: TRADE_DESK.border,
                backgroundColor: TRADE_DESK.card,
              }}
              elevation={0}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: `${item.iconColor ?? theme.colors.primary}18`,
                  marginBottom: spacing.sm,
                }}
              >
                <Icon source={item.icon} size={22} color={item.iconColor ?? theme.colors.primary} />
              </View>
              <Text variant="titleSmall" style={{ fontWeight: '700' }} numberOfLines={2}>
                {item.title}
              </Text>
              {item.description ? (
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }} numberOfLines={2}>
                  {item.description}
                </Text>
              ) : null}
            </Surface>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function ManagerFab({ icon, onPress, label }: { icon: string; onPress: () => void; label?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <FAB
      icon={icon}
      label={label}
      onPress={onPress}
      style={{ position: 'absolute', right: spacing.lg, bottom: insets.bottom + 72 }}
    />
  );
}

export function ManagerDashboardHeader({
  userName,
  roleLabel,
  companyName,
  branchName,
  attentionCount,
  onBellPress,
  onAvatarPress,
  onBranchPress,
}: {
  userName: string;
  roleLabel: string;
  companyName: string;
  branchName: string;
  attentionCount?: number;
  onBellPress?: () => void;
  onAvatarPress?: () => void;
  onBranchPress?: () => void;
}) {
  const theme = useTheme();
  const first = userName.split(' ')[0] ?? userName;
  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <View style={{ paddingHorizontal: HPAD, paddingBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="headlineSmall" style={{ fontWeight: '800', color: TRADE_DESK.text }}>
            {greetingForHour()}, {first}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 8 }}>
            <Surface
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 20,
                backgroundColor: TRADE_DESK.heroBg,
              }}
              elevation={0}
            >
              <Text variant="labelSmall" style={{ fontWeight: '700', color: TRADE_DESK.primaryDark }}>
                {roleLabel}
              </Text>
            </Surface>
            <Pressable
              onPress={onBranchPress}
              disabled={!onBranchPress}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 2,
                maxWidth: '100%',
              }}
            >
              <Icon source="store-outline" size={14} color={theme.colors.primary} />
              <Text variant="labelMedium" style={{ color: TRADE_DESK.textSecondary, fontWeight: '600' }} numberOfLines={1}>
                {branchName}
              </Text>
              {onBranchPress ? <Icon source="chevron-down" size={14} color={TRADE_DESK.muted} /> : null}
            </Pressable>
          </View>
          <Text variant="labelSmall" style={{ color: TRADE_DESK.muted, marginTop: 6 }} numberOfLines={1}>
            {companyName}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View>
            <IconButton icon="bell-outline" size={22} onPress={onBellPress} disabled={!onBellPress} />
            {attentionCount && attentionCount > 0 ? (
              <Badge size={16} style={{ position: 'absolute', top: 6, right: 6 }}>{attentionCount}</Badge>
            ) : null}
          </View>
          <Pressable onPress={onAvatarPress} disabled={!onAvatarPress}>
            <Surface
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.colors.primary,
              }}
              elevation={0}
            >
              <Text style={{ color: theme.colors.onPrimary, fontWeight: '700', fontSize: 13 }}>{initials || '?'}</Text>
            </Surface>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export function ManagerTodayHero({
  displayDate,
  salesLabel,
  billCount,
  cashLabel,
  trend,
  chart,
  onPress,
  onPrimaryAction,
  primaryLabel,
}: {
  displayDate: string;
  salesLabel: string;
  billCount: number;
  cashLabel: string;
  trend?: number | null;
  chart: SalesChartPoint[];
  onPress?: () => void;
  onPrimaryAction?: () => void;
  primaryLabel?: string;
}) {
  const theme = useTheme();
  const max = Math.max(...chart.map((c) => c.total), 1);
  const todayKey = chart[chart.length - 1]?.date;

  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.lg }}>
      <Pressable onPress={onPress} disabled={!onPress}>
        <Surface
          style={{
            borderRadius: 16,
            padding: spacing.lg,
            backgroundColor: TRADE_DESK.surface,
            borderWidth: 1,
            borderColor: TRADE_DESK.border,
          }}
          elevation={0}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text variant="labelSmall" style={{ color: TRADE_DESK.muted, fontWeight: '700', letterSpacing: 0.6 }}>
                TODAY · {displayDate}
              </Text>
              <Text variant="headlineLarge" style={{ fontWeight: '800', color: TRADE_DESK.text, marginTop: 4 }}>
                {salesLabel}
              </Text>
              <Text variant="bodySmall" style={{ color: TRADE_DESK.textSecondary, marginTop: 6 }}>
                {billCount} bill{billCount === 1 ? '' : 's'} · {cashLabel} cash
              </Text>
              {trend != null ? (
                <Text
                  variant="labelSmall"
                  style={{
                    marginTop: 6,
                    fontWeight: '700',
                    color: trend >= 0 ? TRADE_DESK.positive : TRADE_DESK.alert,
                  }}
                >
                  {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}% vs yesterday
                </Text>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 48, gap: 3, width: 72 }}>
              {chart.slice(-5).map((point) => {
                const h = Math.max(4, Math.round((point.total / max) * 40));
                const isToday = point.date === todayKey;
                return (
                  <View
                    key={point.date}
                    style={{
                      flex: 1,
                      height: h,
                      borderRadius: 3,
                      backgroundColor: isToday ? theme.colors.primary : TRADE_DESK.divider,
                    }}
                  />
                );
              })}
            </View>
          </View>
          {onPrimaryAction && primaryLabel ? (
            <Button mode="contained" icon="cart-plus" onPress={onPrimaryAction} style={{ marginTop: spacing.md }}>
              {primaryLabel}
            </Button>
          ) : null}
        </Surface>
      </Pressable>
    </View>
  );
}

export type WorkspaceModule = {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  accent: string;
  badge?: string;
  onPress: () => void;
};

export type WorkspaceModuleGroup = {
  id: string;
  title: string;
  modules: WorkspaceModule[];
};

export function ManagerWorkspaceGrid({ groups }: { groups: WorkspaceModuleGroup[] }) {
  if (!groups.length) return null;
  return (
    <View style={{ marginBottom: spacing.lg }}>
      {groups.map((group) => (
        <View key={group.id} style={{ marginBottom: spacing.md }}>
          <Text
            variant="labelSmall"
            style={{
              paddingHorizontal: HPAD,
              marginBottom: spacing.sm,
              fontWeight: '800',
              letterSpacing: 0.8,
              color: TRADE_DESK.muted,
            }}
          >
            {group.title.toUpperCase()}
          </Text>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              paddingHorizontal: HPAD,
              gap: spacing.sm,
            }}
          >
            {group.modules.map((mod) => (
              <Pressable key={mod.id} onPress={mod.onPress} style={{ width: '48%', flexGrow: 1, minWidth: '46%' }}>
                <Surface
                  style={{
                    padding: spacing.md,
                    borderRadius: 14,
                    backgroundColor: TRADE_DESK.surface,
                    borderWidth: 1,
                    borderColor: TRADE_DESK.border,
                    minHeight: 108,
                  }}
                  elevation={0}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        backgroundColor: `${mod.accent}18`,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon source={mod.icon} size={22} color={mod.accent} />
                    </View>
                    {mod.badge ? (
                      <Surface style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: TRADE_DESK.heroBg }} elevation={0}>
                        <Text variant="labelSmall" style={{ fontWeight: '800', color: TRADE_DESK.alert, fontSize: 10 }}>
                          {mod.badge}
                        </Text>
                      </Surface>
                    ) : null}
                  </View>
                  <Text variant="titleSmall" style={{ fontWeight: '800', marginTop: spacing.sm, color: TRADE_DESK.text }}>
                    {mod.title}
                  </Text>
                  <Text variant="labelSmall" style={{ color: TRADE_DESK.muted, marginTop: 2 }} numberOfLines={2}>
                    {mod.subtitle}
                  </Text>
                </Surface>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export function ManagerAttentionEmpty() {
  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.md }}>
      <Surface
        style={{
          padding: spacing.md,
          borderRadius: 12,
          backgroundColor: TRADE_DESK.kpi.sales.bg,
          borderWidth: 1,
          borderColor: TRADE_DESK.border,
        }}
        elevation={0}
      >
        <Text variant="labelLarge" style={{ fontWeight: '700', color: TRADE_DESK.positive }}>
          All clear
        </Text>
        <Text variant="bodySmall" style={{ color: TRADE_DESK.textSecondary, marginTop: 4 }}>
          No pending approvals or stock actions right now.
        </Text>
      </Surface>
    </View>
  );
}

/** @deprecated Home no longer uses hero strip — kept for compatibility */
export function ManagerHeroStrip() {
  return null;
}

export type ManagerDeskTile = {
  id: string;
  label: string;
  value: string;
  hint?: string;
  icon: string;
  tint: string;
  backgroundColor: string;
  alert?: boolean;
  onPress?: () => void;
};

export function ManagerDeskOverview({ tiles }: { tiles: ManagerDeskTile[] }) {
  if (!tiles.length) return null;
  const theme = useTheme();
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text variant="titleMedium" style={{ fontWeight: '600', paddingHorizontal: HPAD, marginBottom: spacing.sm }}>
        Manager desk
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: HPAD, gap: spacing.sm }}
      >
        {tiles.map((tile) => (
          <Pressable key={tile.id} onPress={tile.onPress} style={{ width: 152 }}>
            <Surface
              style={{
                padding: spacing.md,
                borderRadius: 14,
                backgroundColor: tile.backgroundColor,
                minHeight: 108,
              }}
              elevation={1}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    backgroundColor: 'rgba(255,255,255,0.7)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon source={tile.icon} size={20} color={tile.tint} />
                </View>
                {tile.alert ? (
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: MFG_DASH.alert }} />
                ) : null}
              </View>
              <Text variant="headlineSmall" style={{ fontWeight: '800', marginTop: spacing.sm, color: tile.tint }}>
                {tile.value}
              </Text>
              <Text variant="labelMedium" style={{ fontWeight: '600', marginTop: 2 }}>{tile.label}</Text>
              {tile.hint ? (
                <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }} numberOfLines={2}>
                  {tile.hint}
                </Text>
              ) : null}
            </Surface>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export function ManagerShortcutRow({ actions }: { actions: ManagerAction[] }) {
  const theme = useTheme();
  if (!actions.length) return null;
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text variant="titleMedium" style={{ fontWeight: '600', paddingHorizontal: HPAD, marginBottom: spacing.sm }}>
        Manage branch
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: HPAD, gap: spacing.md }}
      >
        {actions.map((a) => (
          <Pressable key={a.id} onPress={a.onPress} style={{ alignItems: 'center', width: 72 }}>
            <Surface
              style={{
                width: 56,
                height: 56,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.colors.primaryContainer,
              }}
              elevation={0}
            >
              <Icon source={a.icon} size={26} color={theme.colors.primary} />
            </Surface>
            <Text variant="labelSmall" style={{ marginTop: 6, textAlign: 'center', fontWeight: '600' }} numberOfLines={2}>
              {a.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export type ManagerKpiItem = {
  key: string;
  label: string;
  value: string;
  trend?: number | null;
  context?: string;
  contextAlert?: boolean;
  icon: string;
  color: string;
  backgroundColor?: string;
  onPress?: () => void;
};

export function ManagerKpiMatrix({ displayDate, items }: { displayDate: string; items: ManagerKpiItem[] }) {
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: spacing.sm }}>
        <Text variant="titleSmall" style={{ fontWeight: '700', letterSpacing: 0.2 }}>TODAY</Text>
        <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>{displayDate}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {items.map((item) => (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            style={{ width: '48%', flexGrow: 1, minWidth: '46%' }}
          >
            <Surface
              style={{
                padding: spacing.md,
                borderRadius: 8,
                backgroundColor: theme.colors.surface,
                borderWidth: 1,
                borderColor: theme.colors.outlineVariant,
              }}
              elevation={0}
            >
              <Icon source={item.icon} size={20} color={item.color} />
              <Text variant="titleLarge" style={{ fontWeight: '700', marginTop: spacing.sm }}>{item.value}</Text>
              <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant, marginTop: 2 }}>{item.label}</Text>
              {item.trend != null ? (
                <Text variant="labelSmall" style={{ marginTop: 4, color: item.trend >= 0 ? MFG_DASH.sales : MFG_DASH.alert }}>
                  {item.trend >= 0 ? '↑' : '↓'} {Math.abs(item.trend)}% vs yesterday
                </Text>
              ) : item.context ? (
                <Text variant="labelSmall" style={{ marginTop: 4, color: item.contextAlert ? MFG_DASH.alert : theme.colors.onSurfaceVariant }}>
                  {item.context}
                </Text>
              ) : null}
            </Surface>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export type ManagerAction = { id: string; label: string; icon: string; onPress: () => void };

export function ManagerQuickActionsBar({
  primary,
  secondary,
  onMore,
}: {
  primary?: ManagerAction;
  secondary: ManagerAction[];
  onMore?: () => void;
}) {
  const theme = useTheme();
  const row = secondary.slice(0, 4);
  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.md }}>
      {primary ? (
        <Button mode="contained" icon={primary.icon} onPress={primary.onPress} style={{ marginBottom: spacing.sm }}>
          {primary.label}
        </Button>
      ) : null}
      {row.length ? (
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {row.map((a) => (
            <Pressable key={a.id} onPress={a.onPress} style={{ flex: 1, alignItems: 'center', paddingVertical: spacing.sm }}>
              <Surface
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 8,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: theme.colors.surface,
                  borderWidth: 1,
                  borderColor: theme.colors.outlineVariant,
                }}
                elevation={0}
              >
                <Icon source={a.icon} size={22} color={theme.colors.primary} />
              </Surface>
              <Text variant="labelSmall" style={{ marginTop: 6, textAlign: 'center', fontWeight: '500' }} numberOfLines={2}>
                {a.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {onMore ? (
        <Button mode="text" compact onPress={onMore} style={{ alignSelf: 'flex-end', marginTop: 2 }}>
          More actions
        </Button>
      ) : null}
    </View>
  );
}

export function ManagerBottomSheet({
  visible,
  title,
  subtitle,
  onClose,
  children,
  aboveScroll,
  footer,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Fixed block above the scroll area (e.g. amount field) — avoids keyboard scroll jumps */
  aboveScroll?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onClose}
        contentContainerStyle={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          margin: 0,
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          backgroundColor: theme.colors.surface,
          maxHeight: '92%',
          paddingBottom: footer ? 0 : insets.bottom + spacing.sm,
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 8 : 0}
          style={{ maxHeight: '100%' }}
        >
          <View style={{ paddingHorizontal: HPAD, paddingTop: spacing.md, paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.colors.outlineVariant }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: theme.colors.outlineVariant, alignSelf: 'center', marginBottom: spacing.sm }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text variant="titleLarge" style={{ fontWeight: '700' }}>{title}</Text>
                {subtitle ? <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 2 }}>{subtitle}</Text> : null}
              </View>
              <IconButton icon="close" onPress={onClose} />
            </View>
          </View>
          {aboveScroll}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets={false}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: footer ? spacing.sm : spacing.lg }}
          >
            {children}
          </ScrollView>
          {footer ? (
            <View style={{ paddingHorizontal: HPAD, paddingTop: spacing.sm, paddingBottom: insets.bottom + spacing.md, borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant }}>
              {footer}
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>
    </Portal>
  );
}

export function ManagerActionsSheet({
  visible,
  onClose,
  actions,
}: {
  visible: boolean;
  onClose: () => void;
  actions: ManagerAction[];
}) {
  return (
    <ManagerBottomSheet visible={visible} title="Branch actions" subtitle="Manager shortcuts" onClose={onClose}>
      <List.Section>
        {actions.map((a) => (
          <List.Item
            key={a.id}
            title={a.label}
            left={(p) => <List.Icon {...p} icon={a.icon} />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
            onPress={() => {
              onClose();
              a.onPress();
            }}
          />
        ))}
      </List.Section>
    </ManagerBottomSheet>
  );
}

export function ManagerBranchSheet({
  visible,
  branches,
  currentId,
  onClose,
  onSelect,
}: {
  visible: boolean;
  branches: BranchSummary[];
  currentId: string;
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  return (
    <ManagerBottomSheet visible={visible} title="Switch branch" onClose={onClose}>
      <List.Section>
        {branches.map((b) => (
          <List.Item
            key={b.id}
            title={b.name}
            description={b.code}
            left={(p) => <List.Icon {...p} icon="store-outline" />}
            right={(p) => (b.id === currentId ? <List.Icon {...p} icon="check" color={MFG_DASH.sales} /> : null)}
            onPress={() => {
              onClose();
              onSelect(b.id);
            }}
          />
        ))}
      </List.Section>
    </ManagerBottomSheet>
  );
}

function attentionMeta(item: AttentionItem): { icon: string; color: string } {
  const t = item.title.toLowerCase();
  if (t.includes('stock') || t.includes('low')) return { icon: 'package-variant', color: MFG_DASH.alert };
  if (t.includes('receipt') || t.includes('inbound')) return { icon: 'truck-delivery-outline', color: '#E65100' };
  if (t.includes('expense')) return { icon: 'file-document-outline', color: '#AD1457' };
  if (t.includes('biller') || t.includes('counter')) return { icon: 'cash-register', color: '#F57F17' };
  return { icon: 'alert-circle-outline', color: MFG_DASH.alert };
}

export function ManagerAttentionBlock({
  items,
  onPress,
}: {
  items: AttentionItem[];
  onPress: (screen: string) => void;
}) {
  if (!items.length) return null;
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text variant="titleSmall" style={{ fontWeight: '700', paddingHorizontal: HPAD, marginBottom: spacing.xs, letterSpacing: 0.2 }}>
        NEEDS ACTION
      </Text>
      <Card mode="outlined" style={{ marginHorizontal: HPAD }} contentStyle={{ paddingVertical: 0 }}>
        {items.map((item, idx) => {
          const meta = attentionMeta(item);
          return (
            <React.Fragment key={item.id}>
              <List.Item
                title={item.title}
                description={item.message}
                descriptionNumberOfLines={2}
                left={(p) => <List.Icon {...p} icon={meta.icon} color={meta.color} />}
                right={(p) => <List.Icon {...p} icon="chevron-right" />}
                onPress={() => onPress(item.screen)}
              />
              {idx < items.length - 1 ? <Divider /> : null}
            </React.Fragment>
          );
        })}
      </Card>
    </View>
  );
}

export function ManagerSalesAnalytics({
  chart,
  payments,
  onPress,
}: {
  totalLabel?: string;
  trend?: number | null;
  chart: SalesChartPoint[];
  payments: PaymentBreakdown;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const max = Math.max(...chart.map((c) => c.total), 1);
  const todayKey = chart[chart.length - 1]?.date;
  const payRows = [
    { key: 'cash', label: 'Cash', amount: payments.cash, icon: 'cash', color: MFG_DASH.sales },
    { key: 'upi', label: 'UPI', amount: payments.upi, icon: 'cellphone', color: '#6A1B9A' },
    { key: 'card', label: 'Card', amount: payments.card, icon: 'credit-card-outline', color: MFG_DASH.bills },
    { key: 'others', label: 'Others', amount: payments.others, icon: 'dots-horizontal', color: theme.colors.onSurfaceVariant },
  ];

  return (
    <View style={{ paddingHorizontal: HPAD, marginBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xs }}>
        <Text variant="titleSmall" style={{ fontWeight: '700', letterSpacing: 0.2 }}>7-DAY TREND</Text>
        {onPress ? <Button mode="text" compact onPress={onPress}>Reports</Button> : null}
      </View>
      <Card mode="outlined" onPress={onPress}>
        <Card.Content>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1.1, flexDirection: 'row', alignItems: 'flex-end', height: 64, justifyContent: 'space-between' }}>
              {chart.map((point) => {
                const h = Math.max(6, Math.round((point.total / max) * 52));
                const isToday = point.date === todayKey;
                return (
                  <View key={point.date} style={{ flex: 1, alignItems: 'center' }}>
                    <View style={{ width: '70%', height: h, borderRadius: 3, backgroundColor: isToday ? theme.colors.primary : theme.colors.surfaceVariant }} />
                    <Text variant="labelSmall" style={{ fontSize: 8, marginTop: 4, color: theme.colors.onSurfaceVariant }} numberOfLines={1}>
                      {point.label.split(' ')[0]}
                    </Text>
                  </View>
                );
              })}
            </View>
            <View style={{ flex: 1, justifyContent: 'center', gap: 6 }}>
              {payRows.map((row) => (
                <View key={row.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon source={row.icon} size={14} color={row.color} />
                  <Text variant="labelSmall" style={{ flex: 1, color: theme.colors.onSurfaceVariant }}>{row.label}</Text>
                  <Text variant="labelSmall" style={{ fontWeight: '600' }}>{formatInr(row.amount)}</Text>
                </View>
              ))}
            </View>
          </View>
        </Card.Content>
      </Card>
    </View>
  );
}

function activityIcon(type: ActivityItem['type']) {
  switch (type) {
    case 'sale':
      return { icon: 'cart-outline', color: MFG_DASH.sales };
    case 'stock':
      return { icon: 'package-variant-closed', color: MFG_DASH.bills };
    case 'expense':
      return { icon: 'receipt-text-outline', color: TRADE_DESK.forest };
    default:
      return { icon: 'history', color: '#8A7B6C' };
  }
}

export function ManagerActivityBlock({
  items,
  onItemPress,
}: {
  items: ActivityItem[];
  onItemPress?: (item: ActivityItem) => void;
}) {
  if (!items.length) return null;
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text variant="titleSmall" style={{ fontWeight: '700', paddingHorizontal: HPAD, marginBottom: spacing.xs, letterSpacing: 0.2 }}>
        RECENT
      </Text>
      <Card mode="outlined" style={{ marginHorizontal: HPAD }} contentStyle={{ paddingVertical: 0 }}>
        {
          items.map((item, idx) => {
            const meta = activityIcon(item.type);
            return (
              <React.Fragment key={item.id}>
                <List.Item
                  title={item.title}
                  description={item.subtitle}
                  onPress={onItemPress ? () => onItemPress(item) : undefined}
                  left={(p) => <List.Icon {...p} icon={meta.icon} color={meta.color} />}
                  right={() => (
                    <View style={{ alignItems: 'flex-end', justifyContent: 'center', marginRight: 4 }}>
                      {item.amount ? <Text variant="labelLarge" style={{ fontWeight: '600' }}>{item.amount}</Text> : null}
                      <Text variant="labelSmall" style={{ color: '#A6988A' }}>{relativeTime(item.at)}</Text>
                    </View>
                  )}
                />
                {idx < items.length - 1 ? <Divider /> : null}
              </React.Fragment>
            );
          })
        }
      </Card>
    </View>
  );
}
