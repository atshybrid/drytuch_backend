import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MobileAccountHint } from '@gumasta/mobile-api';
import { MaterialIcon, type MaterialIconName } from '../components/material-icon';
import { accountCardSubtitle, accountCardTitle } from './login-scope';
import { authTheme } from './auth-theme';
import { formatMobileMask } from './ui';

type IndustryVisual = {
  icon: MaterialIconName;
  tint: string;
  ring: string;
  tag: string;
};

const INDUSTRY_VISUAL: Record<string, IndustryVisual> = {
  MANUFACTURING: {
    icon: 'factory',
    tint: '#E8F5EC',
    ring: '#2F6B47',
    tag: 'Factory & branches',
  },
  ECOMMERCE: {
    icon: 'storefront-outline',
    tint: '#FDF0F3',
    ring: '#B83256',
    tag: 'Online store',
  },
  CAFE_OFFICE: {
    icon: 'coffee-outline',
    tint: '#FFF4E8',
    ring: '#B9793A',
    tag: 'Cafe & counter',
  },
  SPA_SALON: {
    icon: 'spa-outline',
    tint: '#F3EEFF',
    ring: '#7A3A99',
    tag: 'Salon desk',
  },
  WORKSPACE_RENT: {
    icon: 'office-building-outline',
    tint: '#EEF4FF',
    ring: '#2F6FB5',
    tag: 'Workspace',
  },
};

const DEFAULT_VISUAL: IndustryVisual = {
  icon: 'domain',
  tint: '#EEF2FF',
  ring: authTheme.primary,
  tag: 'Business account',
};

export function industryVisual(code?: string): IndustryVisual {
  if (!code) return DEFAULT_VISUAL;
  return INDUSTRY_VISUAL[code] ?? DEFAULT_VISUAL;
}

export function IndustryPickHero({ mobile, count }: { mobile: string; count: number }) {
  const codes = ['MANUFACTURING', 'ECOMMERCE', 'CAFE_OFFICE', 'WORKSPACE_RENT'] as const;
  return (
    <View style={styles.hero}>
      <View style={styles.heroArt}>
        {codes.slice(0, 3).map((code, i) => {
          const v = industryVisual(code);
          return (
            <View
              key={code}
              style={[
                styles.heroBubble,
                {
                  backgroundColor: v.tint,
                  borderColor: v.ring,
                  marginLeft: i === 0 ? 0 : -18,
                  zIndex: 3 - i,
                  transform: [{ translateY: i % 2 === 0 ? 0 : 6 }],
                },
              ]}
            >
              <MaterialIcon name={v.icon} size={26} color={v.ring} />
            </View>
          );
        })}
        <View style={[styles.heroBadge, { backgroundColor: authTheme.primary }]}>
          <Text style={styles.heroBadgeText}>{count}</Text>
        </View>
      </View>
      <Text style={styles.heroCaption}>
        {formatMobileMask(mobile)} · {count} {count === 1 ? 'account' : 'accounts'}
      </Text>
    </View>
  );
}

export function IndustryOptionCard({
  opt,
  onPress,
}: {
  opt: MobileAccountHint;
  onPress: () => void;
}) {
  const v = industryVisual(opt.industryCode);
  const title = accountCardTitle(opt);
  const sub = accountCardSubtitle(opt);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      accessibilityRole="button"
      accessibilityLabel={`Sign in to ${title}`}
    >
      <View style={[styles.iconWrap, { backgroundColor: v.tint, borderColor: v.ring }]}>
        <MaterialIcon name={v.icon} size={28} color={v.ring} />
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.cardSub} numberOfLines={1}>
          {sub ?? v.tag}
        </Text>
      </View>
      <MaterialIcon name="chevron-right" size={22} color={authTheme.muted} />
    </Pressable>
  );
}

export function BusinessScopeChip({ industryCode, label }: { industryCode?: string; label: string }) {
  const v = industryVisual(industryCode);
  return (
    <View style={[styles.chip, { backgroundColor: v.tint, borderColor: v.ring }]}>
      <MaterialIcon name={v.icon} size={18} color={v.ring} />
      <Text style={styles.chipText} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: 12, marginBottom: 20, alignItems: 'center' },
  heroArt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  heroBubble: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  heroBadge: {
    marginLeft: 10,
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  heroBadgeText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  heroCaption: { marginTop: 10, fontSize: 13, color: authTheme.muted, fontWeight: '600' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    backgroundColor: '#FFFFFF',
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardPressed: { opacity: 0.92, transform: [{ scale: 0.99 }] },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, minWidth: 0, gap: 3 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: authTheme.navy },
  cardSub: { fontSize: 13, color: authTheme.muted, fontWeight: '500' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  chipText: { fontSize: 14, fontWeight: '700', color: authTheme.navy, flexShrink: 1 },
});
