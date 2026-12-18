/**
 * Shared building blocks used by every screen and every role.
 * Rule: a screen composes these + ui.tsx primitives; it never re-styles an avatar, row, empty state or banner itself.
 */
import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { Icon, IconName, Pill, Press, Rise, T } from './ui';
import { ProductArt } from './ProductArt';
import { useTheme } from '../theme/ThemeProvider';
import { useApp } from '../store/AppStore';
import { initials } from '../lib/orders';
import { Permission, Role, ROLES } from '../lib/roles';
import type { Product } from '../data/sample';

/* ---------- Avatar: initials in a soft brand tile ---------- */
export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const { c } = useTheme();
  const d = { sm: 38, md: 44, lg: 52 }[size];
  return (
    <View style={{ width: d, height: d, borderRadius: d * 0.32, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <T v={size === 'sm' ? 'bodyStrong' : 'h3'} color={c.primaryInk}>{initials(name)}</T>
    </View>
  );
}

/* ---------- IconTile: small square with an icon (list leading, module grid) ---------- */
export function IconTile({ name, tone = 'neutral', size = 34 }: { name: IconName; tone?: 'neutral' | 'primary' | 'ok' | 'warn' | 'bad' | 'info' | 'dark'; size?: number }) {
  const { c } = useTheme();
  const map = {
    neutral: [c.surface2, c.text], primary: [c.primarySoft, c.primaryInk], ok: [c.okSoft, c.ok],
    warn: [c.warnSoft, c.warn], bad: [c.badSoft, c.bad], info: [c.infoSoft, c.info], dark: [c.text, c.bg],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={Math.round(size * 0.48)} color={fg} />
    </View>
  );
}

/* ---------- Thumb: product image/illustration in a rounded square ---------- */
export function Thumb({ p, size = 44 }: { p: Product; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, overflow: 'hidden' }}>
      <ProductArt p={p} size={size} />
    </View>
  );
}

/* ---------- ListRow: the one row used in every card list ---------- */
export function ListRow({ left, title, subtitle, right, onPress, first, mono }: {
  left?: React.ReactNode; title: string; subtitle?: string; right?: React.ReactNode; onPress?: () => void; first?: boolean; mono?: boolean;
}) {
  const { c } = useTheme();
  const body = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="bodyStrong" numberOfLines={1}>{title}</T>
        {subtitle ? <T v={mono ? 'mono' : 'small'} color={mono ? c.muted : undefined} numberOfLines={1} style={mono ? { fontSize: 11.5 } : null}>{subtitle}</T> : null}
      </View>
      {right}
    </>
  );
  const style = [styles.row, { borderTopColor: c.line, borderTopWidth: first ? 0 : 1 }];
  return onPress ? <Press onPress={onPress} label={title} style={style}>{body}</Press> : <View style={style}>{body}</View>;
}

/* ---------- EmptyState ---------- */
export function EmptyState({ icon, title, body, tone = 'neutral' }: { icon: IconName; title: string; body: string; tone?: 'neutral' | 'ok' }) {
  const { c } = useTheme();
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={30} color={tone === 'ok' ? c.ok : c.muted} />
      <T v="bodyStrong" style={{ fontSize: 15 }}>{title}</T>
      <T v="small" style={{ textAlign: 'center' }}>{body}</T>
    </View>
  );
}

/* ---------- AlertBanner: tappable call-to-action strip ---------- */
export function AlertBanner({ icon, title, body, tone, onPress, i = 0 }: { icon: IconName; title: string; body: string; tone: 'warn' | 'info' | 'bad' | 'ok'; onPress?: () => void; i?: number }) {
  const { c } = useTheme();
  const fg = c[tone]; const bg = c[`${tone}Soft` as 'okSoft'];
  return (
    <Rise i={i}>
      <Press onPress={onPress} label={title} style={[styles.alert, { backgroundColor: bg }]}>
        <Icon name={icon} color={fg} />
        <View style={{ flex: 1 }}><T v="bodyStrong" color={fg}>{title}</T><T v="small" color={fg}>{body}</T></View>
        {onPress ? <Icon name="chevron-right" size={16} color={fg} /> : null}
      </Press>
    </Rise>
  );
}

/* ---------- RoleBadge ---------- */
export const RoleBadge = ({ role }: { role: Role }) => <Pill tone={ROLES[role].tone} label={ROLES[role].label} />;

/* ---------- Can: render children only when the signed-in role has the permission ---------- */
export function Can({ perm, children, fallback = null }: { perm: Permission; children: React.ReactNode; fallback?: React.ReactNode }) {
  const { can } = useApp();
  return <>{can(perm) ? children : fallback}</>;
}

/* ---------- ProfileCard: header card on Store menu and Account ---------- */
export function ProfileCard({ name, lines, role, extra }: { name: string; lines: string[]; role: Role; extra?: string }) {
  const { c } = useTheme();
  return (
    <Rise style={[styles.prof, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Avatar name={name} size="lg" />
      <View style={{ flex: 1, gap: 3 }}>
        <T v="h2" style={{ fontSize: 17 }}>{name}</T>
        {lines.map((l) => <T key={l} v="small" numberOfLines={1}>{l}</T>)}
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' }}><RoleBadge role={role} />{extra ? <Pill label={extra} /> : null}</View>
      </View>
    </Rise>
  );
}

/* ---------- ActionRow: title + description + trailing controls (settings-style) ---------- */
export function ActionRow({ title, body, children, first }: { title: string; body?: string; children: React.ReactNode; first?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.action, { borderTopColor: c.line, borderTopWidth: first ? 0 : 1 }]}>
      <View style={{ flex: 1, gap: 2 }}><T v="bodyStrong">{title}</T>{body ? <T v="small">{body}</T> : null}</View>
      <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View>
    </View>
  );
}

/* ---------- Grid: two-column wrap used for tiles ---------- */
export function Grid({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.grid, style]}>{children}</View>;
}
export const HALF: ViewStyle = { width: '48.4%' };

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 40, paddingHorizontal: 20 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, padding: 14, borderRadius: 18 },
  prof: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 22, borderWidth: 1 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
