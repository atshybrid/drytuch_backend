import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MfgIcon, type MfgIconName } from './mfg-icons';
import { useTheme } from '../theme/ThemeContext';

export function MfgHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={styles.headerRow}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.headerTitle, { color: t.text }]}>{title}</Text>
        {subtitle ? <Text style={[styles.headerSub, { color: t.muted }]}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function DashboardHeader({
  companyName,
  industryLabel,
  branchName,
  branchCode,
  greeting,
}: {
  companyName: string;
  industryLabel: string;
  branchName: string;
  branchCode: string;
  greeting: string;
}) {
  const t = useTheme();
  return (
    <LinearGradient
      colors={[t.primaryDark, t.primary, '#10b981']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.dashHeader}
    >
      <View style={styles.dashOrb} />
      <View style={[styles.dashOrb, styles.dashOrb2]} />
      <Text style={styles.dashGreeting}>{greeting}</Text>
      <Text style={styles.dashCompany}>{companyName}</Text>
      <Text style={styles.dashIndustry}>{industryLabel}</Text>
      <View style={styles.dashBranchRow}>
        <Text style={styles.dashBranch}>{branchName}</Text>
        <View style={styles.dashCodePill}>
          <Text style={styles.dashCode}>{branchCode}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

export function VoiceBillingBanner({ onPress }: { onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ opacity: pressed ? 0.92 : 1 }]}>
      <LinearGradient
        colors={['#1e3a5f', '#312e81', '#4c1d95']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.voiceBanner}
      >
        <View style={styles.voiceIconCircle}>
          <Text style={{ fontSize: 28 }}>🎙️</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.voiceTitle}>Voice billing</Text>
          <Text style={styles.voiceSub}>Live voice call — talk & bill like an agent</Text>
        </View>
        <Text style={styles.voiceCta}>Try →</Text>
      </LinearGradient>
    </Pressable>
  );
}

export function StatStrip({
  items,
}: {
  items: Array<{ label: string; value: string; accent?: string }>;
}) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.statStrip}>
      {items.map((item) => (
        <View
          key={item.label}
          style={[styles.statCard, { backgroundColor: t.card, borderColor: t.border }]}
        >
          <View style={[styles.statAccent, { backgroundColor: item.accent ?? t.primary }]} />
          <Text style={[styles.statLabel, { color: t.muted }]}>{item.label}</Text>
          <Text style={[styles.statValue, { color: t.text }]}>{item.value}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

export function MenuSection({
  title,
  items,
}: {
  title: string;
  items: Array<{
    id: string;
    label: string;
    icon: MfgIconName;
    tint?: string;
    onPress: () => void;
  }>;
}) {
  const t = useTheme();
  return (
    <View style={styles.section}>
      {title ? <Text style={[styles.sectionTitle, { color: t.text }]}>{title}</Text> : null}
      <View style={styles.menuGrid}>
        {items.map((item) => (
          <Pressable
            key={item.id}
            onPress={item.onPress}
            style={({ pressed }) => [
              styles.menuTile,
              {
                backgroundColor: t.card,
                borderColor: t.border,
                transform: [{ scale: pressed ? 0.98 : 1 }],
              },
            ]}
          >
            <View style={[styles.menuIcon, { backgroundColor: item.tint ?? `${t.primary}14` }]}>
              <MfgIcon name={item.icon} size={20} color={t.primary} />
            </View>
            <Text style={[styles.menuLabel, { color: t.text }]} numberOfLines={2}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function MenuGrid({
  items,
}: {
  items: Array<{
    id: string;
    label: string;
    icon: MfgIconName;
    color?: string;
    onPress: () => void;
  }>;
}) {
  return <MenuSection title="" items={items.map((i) => ({ ...i, tint: i.color }))} />;
}

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
}) {
  const tones = {
    success: { bg: '#dcfce7', text: '#166534' },
    warning: { bg: '#fef3c7', text: '#92400e' },
    danger: { bg: '#fee2e2', text: '#991b1b' },
    info: { bg: '#e0f2fe', text: '#075985' },
    neutral: { bg: '#f1f5f9', text: '#475569' },
  };
  const c = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.text }]}>{label}</Text>
    </View>
  );
}

export function LedgerRow({
  date,
  label,
  amount,
  direction,
}: {
  date: string;
  label: string;
  amount: string;
  direction: 'in' | 'out';
}) {
  const t = useTheme();
  return (
    <View style={[styles.ledgerRow, { borderColor: t.border }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.ledgerLabel, { color: t.text }]}>{label}</Text>
        <Text style={[styles.ledgerDate, { color: t.muted }]}>{date}</Text>
      </View>
      <Text style={[styles.ledgerAmt, { color: direction === 'in' ? '#166534' : '#991b1b' }]}>
        {direction === 'in' ? '+' : '-'}{amount}
      </Text>
    </View>
  );
}

export function HeroCard({
  label,
  value,
  style,
}: {
  label: string;
  value: string;
  style?: ViewStyle;
}) {
  const t = useTheme();
  return (
    <LinearGradient colors={[t.primaryDark, t.primary]} style={[styles.hero, style]}>
      <Text style={styles.heroLabel}>{label}</Text>
      <Text style={styles.heroValue}>{value}</Text>
    </LinearGradient>
  );
}

export function greetingForHour() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16 },
  header: { marginBottom: 16 },
  headerTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  headerSub: { fontSize: 13, marginTop: 4 },
  dashHeader: {
    borderRadius: 24,
    padding: 22,
    marginBottom: 16,
    overflow: 'hidden',
    minHeight: 148,
  },
  dashOrb: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.08)',
    top: -30,
    right: -20,
  },
  dashOrb2: { width: 80, height: 80, top: 60, right: 40, opacity: 0.5 },
  dashGreeting: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '600' },
  dashCompany: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: 10,
  },
  dashIndustry: { color: 'rgba(255,255,255,0.65)', fontSize: 12, marginTop: 2 },
  dashBranchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 10 },
  dashBranch: { color: '#fff', fontSize: 26, fontWeight: '800', flex: 1 },
  dashCodePill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  dashCode: { color: '#fff', fontWeight: '700', fontSize: 12 },
  voiceBanner: {
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 18,
  },
  voiceIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  voiceSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 },
  voiceCta: { color: '#c4b5fd', fontWeight: '800', fontSize: 15 },
  statStrip: { marginBottom: 18, marginHorizontal: -4 },
  statCard: {
    width: 132,
    borderRadius: 18,
    padding: 14,
    marginHorizontal: 4,
    borderWidth: 1,
    overflow: 'hidden',
  },
  statAccent: { position: 'absolute', top: 0, left: 0, right: 0, height: 3 },
  statLabel: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', marginTop: 4 },
  statValue: { fontSize: 20, fontWeight: '800', marginTop: 6 },
  section: { marginBottom: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  menuGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  menuTile: {
    width: '47%',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    minHeight: 100,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  menuIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  menuIconText: { fontSize: 20 },
  menuLabel: { fontSize: 13, fontWeight: '700', lineHeight: 17 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  ledgerLabel: { fontSize: 15, fontWeight: '600' },
  ledgerDate: { fontSize: 12, marginTop: 2 },
  ledgerAmt: { fontSize: 16, fontWeight: '700' },
  hero: { borderRadius: 20, padding: 20, marginBottom: 14 },
  heroLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '600', textTransform: 'uppercase' },
  heroValue: { color: '#fff', fontSize: 28, fontWeight: '800', marginTop: 6 },
});
