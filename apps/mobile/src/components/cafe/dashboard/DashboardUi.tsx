import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { formatInr } from '../../../lib/format';
import type { CafeDashboardAccent } from '../../../lib/cafe-dashboard-theme';
import { cafeSemantic } from '../../../theme/cafe-semantic';

export const DASH_BRAND = cafeSemantic.brand;
export const DASH_HERO_BG = '#292524';

export function formatDashboardDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function CafeDashboardHeader({
  cafeName,
  roleLabel,
  accent,
  userInitials,
  contextLine,
  onProfile,
}: {
  cafeName: string;
  roleLabel?: string;
  accent?: CafeDashboardAccent;
  userInitials?: string;
  contextLine?: string;
  onProfile?: () => void;
}) {
  const theme = useTheme();
  const brand = accent?.primary ?? DASH_BRAND;
  const chip = accent?.soft ?? '#ffedd5';
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: chip,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon source="coffee" size={26} color={brand} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 17, fontWeight: '900', color: theme.colors.onSurface }} numberOfLines={1}>
            {cafeName || 'Gumasta Cafe'}
          </Text>
          <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant, marginTop: 1 }}>
            Good food. Better days.
            {roleLabel ? ` · ${roleLabel}` : ''}
          </Text>
        </View>
        {onProfile ? (
          <Pressable
            onPress={onProfile}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: chip,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontWeight: '900', color: brand, fontSize: 13 }}>{userInitials ?? '…'}</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
        <Text style={{ fontSize: 12, fontWeight: '600', color: theme.colors.onSurfaceVariant }}>
          Today, {formatDashboardDate()}
        </Text>
        {contextLine ? (
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 8,
              backgroundColor: theme.colors.surfaceVariant,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: theme.colors.onSurface }}>{contextLine}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function SalesHeroCard({
  title,
  amount,
  bills,
  itemCount,
  subline,
  paymentSplit,
  heroBg,
}: {
  title: string;
  amount: number;
  bills: number;
  itemCount?: number | null;
  subline?: string;
  paymentSplit?: Record<string, number>;
  heroBg?: string;
}) {
  const labels: Record<string, string> = {
    CASH: 'Cash',
    UPI: 'UPI',
    CARD: 'Card',
    CREDIT: 'Credit',
    PASS: 'Pass',
    MIXED: 'Mixed',
  };
  const order = ['CASH', 'UPI', 'CARD', 'PASS', 'CREDIT', 'MIXED'];
  const entries = order
    .map((k) => [k, paymentSplit?.[k] ?? 0] as const)
    .filter(([, v]) => v > 0);
  const extra = Object.entries(paymentSplit ?? {}).filter(
    ([k, v]) => v > 0 && !order.includes(k),
  );
  const allEntries = [...entries, ...extra];
  return (
    <View
      style={{
        borderRadius: 16,
        overflow: 'hidden',
        marginBottom: 12,
        backgroundColor: heroBg ?? DASH_HERO_BG,
      }}
    >
      <View style={{ paddingHorizontal: 16, paddingVertical: 16 }}>
        <Text style={{ color: '#d6d3d1', fontSize: 12, fontWeight: '600' }}>{title}</Text>
        <Text style={{ color: '#fff', fontSize: 34, fontWeight: '900', marginTop: 4, letterSpacing: -0.5 }}>
          {formatInr(amount)}
        </Text>
        <Text style={{ color: '#a8a29e', fontSize: 13, marginTop: 8 }}>
          {bills} bills
          {itemCount != null && itemCount > 0 ? ` · ${itemCount} items` : ''}
          {subline ? ` · ${subline}` : ''}
        </Text>
        {allEntries.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            {allEntries.map(([k, v]) => (
              <View
                key={k}
                style={{
                  flex: 1,
                  minWidth: '28%',
                  paddingVertical: 8,
                  paddingHorizontal: 10,
                  borderRadius: 10,
                  backgroundColor: 'rgba(255,255,255,0.08)',
                }}
              >
                <Text style={{ color: '#a8a29e', fontSize: 10, fontWeight: '600' }}>{labels[k] ?? k}</Text>
                <Text style={{ color: '#fafaf9', fontSize: 13, fontWeight: '800', marginTop: 2 }}>{formatInr(v)}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function KpiGrid({
  items,
  accent,
}: {
  items: Array<{
    key: string;
    label: string;
    value: string | number;
    icon?: string;
    tone?: 'ok' | 'warn' | 'err' | 'neutral';
    onPress?: () => void;
  }>;
  accent?: CafeDashboardAccent;
}) {
  const theme = useTheme();
  const toneColor = (t?: string) => {
    if (t === 'warn') return '#c2410c';
    if (t === 'err') return '#b91c1c';
    if (t === 'ok') return '#15803d';
    return theme.colors.onSurface;
  };
  const iconColor = accent?.primary ?? DASH_BRAND;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
      {items.map((item) => {
        const inner = (
          <View
            style={{
              flex: 1,
              minWidth: '46%',
              paddingVertical: 12,
              paddingHorizontal: 12,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: theme.colors.outlineVariant,
              backgroundColor: theme.colors.surface,
            }}
          >
            {item.icon ? (
              <Icon source={item.icon} size={18} color={item.tone === 'warn' ? '#c2410c' : iconColor} />
            ) : null}
            <Text style={{ fontSize: 24, fontWeight: '900', color: toneColor(item.tone), marginTop: item.icon ? 6 : 0 }}>
              {item.value}
            </Text>
            <Text style={{ fontSize: 11, fontWeight: '600', color: theme.colors.onSurfaceVariant, marginTop: 2 }}>
              {item.label}
            </Text>
          </View>
        );
        if (item.onPress) {
          return (
            <Pressable key={item.key} onPress={item.onPress} style={{ width: '48%', flexGrow: 1 }}>
              {inner}
            </Pressable>
          );
        }
        return <View key={item.key} style={{ width: '48%', flexGrow: 1 }}>{inner}</View>;
      })}
    </View>
  );
}

export function QuickActionGrid({
  actions,
  accent,
}: {
  actions: Array<{ key: string; label: string; icon: string; onPress: () => void }>;
  accent?: CafeDashboardAccent;
}) {
  if (actions.length === 0) return null;
  const brand = accent?.primary ?? DASH_BRAND;
  const soft = accent?.soft ?? '#ffedd5';
  return (
    <View style={{ marginBottom: 14 }}>
      <DashboardSectionTitle title="Quick actions" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingRight: 8 }}>
        {actions.map((a) => (
          <Pressable key={a.key} onPress={a.onPress} style={{ alignItems: 'center', width: 76 }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                backgroundColor: soft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon source={a.icon} size={24} color={brand} />
            </View>
            <Text style={{ fontSize: 10, fontWeight: '700', marginTop: 6, textAlign: 'center' }}>{a.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export type RecentActivityRow = {
  key: string;
  title: string;
  subtitle: string;
  icon: string;
  onPress?: () => void;
};

export function RecentActivityList({ items }: { items: RecentActivityRow[] }) {
  const theme = useTheme();
  if (items.length === 0) return null;
  return (
    <View style={{ marginBottom: 12 }}>
      <DashboardSectionTitle title="Recent activity" />
      {items.map((item) => (
        <Pressable
          key={item.key}
          onPress={item.onPress}
          disabled={!item.onPress}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.outlineVariant,
          }}
        >
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              backgroundColor: theme.colors.surfaceVariant,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon source={item.icon} size={20} color={DASH_BRAND} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', fontSize: 14 }}>{item.title}</Text>
            <Text style={{ fontSize: 12, marginTop: 2, color: theme.colors.onSurfaceVariant }}>{item.subtitle}</Text>
          </View>
          {item.onPress ? <Icon source="chevron-right" size={20} color={theme.colors.onSurfaceVariant} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

export function DashboardSectionTitle({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
      <Text style={{ fontSize: 14, fontWeight: '800', color: theme.colors.onSurface }}>{title}</Text>
      {action ? (
        <Pressable onPress={action.onPress} hitSlop={8}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: DASH_BRAND }}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ApprovalBanner({
  total,
  detail,
  onPress,
}: {
  total: number;
  detail: string;
  onPress: () => void;
}) {
  if (total <= 0) return null;
  return (
    <Pressable
      onPress={onPress}
      style={{
        marginBottom: 12,
        padding: 14,
        borderRadius: 12,
        backgroundColor: '#fff7ed',
        borderWidth: 1,
        borderColor: '#fdba74',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <Icon source="alert-circle-outline" size={22} color="#c2410c" />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '800', color: '#9a3412' }}>{total} pending approval</Text>
        <Text style={{ fontSize: 12, marginTop: 2, opacity: 0.85 }}>{detail}</Text>
      </View>
      <Icon source="chevron-right" size={22} color="#c2410c" />
    </Pressable>
  );
}

export function NeedsAttentionList({
  items,
}: {
  items: Array<{ key: string; title: string; subtitle: string; tone?: 'warn' | 'err'; onPress?: () => void }>;
}) {
  const theme = useTheme();
  if (items.length === 0) return null;
  return (
    <View style={{ marginBottom: 12 }}>
      <DashboardSectionTitle title="Needs attention" />
      {items.map((item) => (
        <Pressable
          key={item.key}
          onPress={item.onPress}
          disabled={!item.onPress}
          style={{
            paddingVertical: 12,
            paddingHorizontal: 12,
            marginBottom: 8,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: item.tone === 'warn' ? '#fed7aa' : theme.colors.outlineVariant,
            backgroundColor: item.tone === 'warn' ? '#fffbeb' : theme.colors.surface,
          }}
        >
          <Text style={{ fontWeight: '800', fontSize: 14 }}>{item.title}</Text>
          <Text style={{ fontSize: 12, marginTop: 4, color: theme.colors.onSurfaceVariant }}>{item.subtitle}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function OpsKpiStrip({
  items,
  accent,
}: {
  items: Array<{ label: string; value: number | string }>;
  accent?: CafeDashboardAccent;
}) {
  const theme = useTheme();
  const border = accent?.soft ?? theme.colors.surfaceVariant;
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
      {items.map((item) => (
        <View
          key={item.label}
          style={{
            flex: 1,
            paddingVertical: 12,
            paddingHorizontal: 6,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.colors.outlineVariant,
            backgroundColor: border,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 22, fontWeight: '900', color: accent?.primary ?? theme.colors.onSurface }}>
            {item.value}
          </Text>
          <Text style={{ fontSize: 10, fontWeight: '600', color: theme.colors.onSurfaceVariant, textAlign: 'center' }}>
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function CompactPrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={{
        marginBottom: 14,
        backgroundColor: disabled ? '#d6d3d1' : DASH_BRAND,
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function ShiftStatusBanner({
  status,
  isOpen,
  subtitle,
  actionLabel,
  onAction,
  actionDisabled,
}: {
  status: string;
  isOpen: boolean;
  subtitle: string;
  actionLabel: string;
  onAction: () => void;
  actionDisabled?: boolean;
}) {
  const pending = status === 'CLOSED_PENDING';
  const bg = isOpen ? '#dcfce7' : pending ? '#ffedd5' : '#f5f5f4';
  const border = isOpen ? '#86efac' : pending ? '#fdba74' : '#e7e5e4';
  const title = isOpen ? 'Shift open' : pending ? 'Shift pending approval' : 'Counter shift closed';
  const hideAction = pending || actionDisabled;
  return (
    <View
      style={{
        marginBottom: 12,
        padding: 14,
        borderRadius: 12,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: border,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800', fontSize: 15 }}>{title}</Text>
          <Text style={{ fontSize: 12, marginTop: 4, opacity: 0.8 }}>{subtitle}</Text>
        </View>
        {!hideAction ? (
          <Pressable
            onPress={onAction}
            style={{
              paddingVertical: 8,
              paddingHorizontal: 12,
              borderRadius: 8,
              backgroundColor: isOpen ? '#fff' : DASH_BRAND,
            }}
          >
            <Text style={{ fontWeight: '800', fontSize: 12, color: isOpen ? DASH_BRAND : '#fff' }}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function PrinterStatusBanner({ onConnect }: { onConnect: () => void }) {
  return (
    <Pressable
      onPress={onConnect}
      style={{
        marginBottom: 12,
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#fecaca',
        backgroundColor: '#fef2f2',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <Icon source="printer-off" size={20} color="#b91c1c" />
      <Text style={{ flex: 1, fontSize: 13, fontWeight: '600' }}>Printer not connected</Text>
      <Text style={{ fontSize: 12, fontWeight: '800', color: DASH_BRAND }}>Connect</Text>
    </Pressable>
  );
}

export function CounterMiniStats({
  items,
}: {
  items: Array<{ key: string; label: string; value: number | string; icon: string }>;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
      {items.map((item) => (
        <View
          key={item.key}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            padding: 10,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.colors.outlineVariant,
            backgroundColor: theme.colors.surface,
          }}
        >
          <Icon source={item.icon} size={20} color="#15803d" />
          <View>
            <Text style={{ fontSize: 16, fontWeight: '900' }}>{item.value}</Text>
            <Text style={{ fontSize: 9, fontWeight: '700', color: theme.colors.onSurfaceVariant }}>{item.label}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function CounterQuickActions({
  actions,
  variant = 'row',
}: {
  actions: Array<{
    key: string;
    label: string;
    icon: string;
    onPress: () => void;
    disabled?: boolean;
    tone?: 'green' | 'blue' | 'orange' | 'neutral';
  }>;
  variant?: 'row' | 'grid';
}) {
  const theme = useTheme();
  const toneBg = (t?: string) => {
    if (t === 'green') return '#dcfce7';
    if (t === 'blue') return '#dbeafe';
    if (t === 'orange') return '#ffedd5';
    return theme.colors.surface;
  };
  const toneIcon = (t?: string) => {
    if (t === 'green') return '#15803d';
    if (t === 'blue') return '#1d4ed8';
    if (t === 'orange') return '#c2410c';
    return DASH_BRAND;
  };
  if (variant === 'grid') {
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        {actions.map((a) => (
          <Pressable
            key={a.key}
            onPress={a.onPress}
            disabled={a.disabled}
            style={{
              width: '48%',
              flexGrow: 1,
              minHeight: 88,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: a.disabled ? 0.45 : 1,
              paddingVertical: 14,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: theme.colors.outlineVariant,
              backgroundColor: toneBg(a.tone),
            }}
          >
            <Icon source={a.icon} size={28} color={toneIcon(a.tone)} />
            <Text style={{ fontSize: 12, fontWeight: '800', marginTop: 8, textAlign: 'center' }}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14, gap: 6 }}>
      {actions.map((a) => (
        <Pressable
          key={a.key}
          onPress={a.onPress}
          disabled={a.disabled}
          style={{
            flex: 1,
            alignItems: 'center',
            opacity: a.disabled ? 0.45 : 1,
            paddingVertical: 10,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.colors.outlineVariant,
            backgroundColor: theme.colors.surface,
          }}
        >
          <Icon source={a.icon} size={24} color={DASH_BRAND} />
          <Text style={{ fontSize: 10, fontWeight: '700', marginTop: 6, textAlign: 'center' }}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function KitchenFilterTabs<T extends string>({
  tabs,
  value,
  onChange,
  accent,
}: {
  tabs: Array<{ key: T; label: string; count?: number }>;
  value: T;
  onChange: (k: T) => void;
  accent?: CafeDashboardAccent;
}) {
  const theme = useTheme();
  const brand = accent?.primary ?? '#7c3aed';
  return (
    <View
      style={{
        flexDirection: 'row',
        marginBottom: 12,
        padding: 4,
        borderRadius: 12,
        backgroundColor: accent?.soft ?? theme.colors.surfaceVariant,
      }}
    >
      {tabs.map((f) => {
        const selected = value === f.key;
        return (
          <Pressable
            key={f.key}
            onPress={() => onChange(f.key)}
            style={{
              flex: 1,
              paddingVertical: 9,
              borderRadius: 9,
              backgroundColor: selected ? theme.colors.surface : 'transparent',
            }}
          >
            <Text style={{ textAlign: 'center', fontWeight: selected ? '800' : '600', fontSize: 11, color: selected ? brand : theme.colors.onSurfaceVariant }}>
              {f.label}
              {f.count != null && f.count > 0 ? ` (${f.count})` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function orderSourceLabel(orderType?: string, tableNo?: string, customerName?: string): string {
  if (orderType === 'TABLE' && tableNo) return `Table ${tableNo} · Dine in`;
  if (orderType === 'TABLE') return 'Dine in';
  if (orderType === 'DELIVERY') return customerName ? `${customerName} · Delivery` : 'Delivery';
  if (orderType === 'TOKEN' || orderType === 'PASS') return 'Takeaway';
  return customerName ?? 'Walk-in';
}
