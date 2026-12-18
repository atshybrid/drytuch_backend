import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type RefreshControlProps,
  type ViewStyle,
} from 'react-native';
import { MfgHoneyLoaderLottie } from './mfg-honey-loader-lottie';
import { useMfgHoneyLoader } from '../lib/mfg-loader-context';
import { useTheme } from '../theme/ThemeContext';

export function Screen({
  children,
  scroll,
  style,
  refreshControl,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: ViewStyle;
  refreshControl?: React.ReactElement;
}) {
  const t = useTheme();
  const inner = (
    <View style={[styles.screen, { backgroundColor: t.bg }, style]}>{children}</View>
  );
  if (scroll) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: t.bg }}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl as React.ReactElement<RefreshControlProps> | undefined}
      >
        {children}
      </ScrollView>
    );
  }
  return inner;
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const t = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }, style]}>
      {children}
    </View>
  );
}

export function StatGrid({ items }: { items: Array<{ label: string; value: string }> }) {
  const t = useTheme();
  return (
    <View style={styles.statGrid}>
      {items.map((item) => (
        <View
          key={item.label}
          style={[styles.statCell, { backgroundColor: t.card, borderColor: t.border }]}
        >
          <Text style={[styles.statLabel, { color: t.muted }]}>{item.label}</Text>
          <Text style={[styles.statValue, { color: t.text }]}>{item.value}</Text>
        </View>
      ))}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  right,
  onPress,
}: {
  title: string;
  subtitle?: string;
  right?: string;
  onPress?: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderColor: t.border, opacity: pressed && onPress ? 0.85 : 1 },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: t.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.rowSub, { color: t.muted }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <Text style={[styles.rowRight, { color: t.primary }]}>{right}</Text> : null}
    </Pressable>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  style,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'ghost';
  style?: ViewStyle;
}) {
  const t = useTheme();
  const isGhost = variant === 'ghost';
  const inactive = loading || disabled;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.btn,
        isGhost
          ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: t.border }
          : { backgroundColor: t.primary },
        inactive && { opacity: 0.5 },
        (pressed && !inactive) && { opacity: 0.85 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isGhost ? t.primary : '#fff'} />
      ) : (
        <Text style={[styles.btnText, { color: isGhost ? t.primary : '#fff' }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function LoadingState({ message = 'Loading…' }: { message?: string }) {
  const t = useTheme();
  const honeyLoader = useMfgHoneyLoader();
  return (
    <View style={[styles.center, { backgroundColor: t.bg }]}>
      {honeyLoader ? (
        <MfgHoneyLoaderLottie message={message} />
      ) : (
        <>
          <ActivityIndicator size="large" color={t.primary} />
          <Text style={[styles.loadingText, { color: t.muted }]}>{message}</Text>
        </>
      )}
    </View>
  );
}

export function EmptyState({ message }: { message: string }) {
  const t = useTheme();
  return (
    <View style={styles.center}>
      <Text style={[styles.emptyText, { color: t.muted }]}>{message}</Text>
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[styles.sectionTitle, { color: t.text }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16 },
  scrollContent: { padding: 20, paddingBottom: 36 },
  card: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  statCell: {
    width: '47%',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
  },
  statLabel: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
  statValue: { fontSize: 22, fontWeight: '700', marginTop: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowSub: { fontSize: 13, marginTop: 2 },
  rowRight: { fontSize: 14, fontWeight: '600' },
  btn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  btnText: { fontSize: 16, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loadingText: { marginTop: 12, fontSize: 14 },
  emptyText: { fontSize: 15, textAlign: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: 10, marginTop: 8 },
});
