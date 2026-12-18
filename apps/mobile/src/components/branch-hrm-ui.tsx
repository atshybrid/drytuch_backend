import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { MfgIcon } from './mfg-icons';
import { TRADE_DESK } from '../theme/mfg-tokens';

export function HrmScreenHeader({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
}) {
  return (
    <View style={{ marginBottom: 16 }}>
      {onBack ? (
        <Pressable onPress={onBack} style={{ marginBottom: 12 }} hitSlop={8}>
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <MfgIcon name="chevron-down" size={22} color={TRADE_DESK.text} />
          </View>
        </Pressable>
      ) : null}
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function HrmFieldLabel({ children, required }: { children: string; required?: boolean }) {
  return (
    <Text style={styles.label}>
      {children}
      {required ? ' *' : ''}
    </Text>
  );
}

export function HrmTextInput(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={TRADE_DESK.muted}
      style={styles.input}
      {...props}
    />
  );
}

export function HrmChipRow<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.chipRow}>
      {options.map((opt) => {
        const on = value === opt;
        return (
          <Pressable key={opt} onPress={() => onChange(opt)} style={[styles.chip, on && styles.chipOn]}>
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{opt.replace(/_/g, ' ')}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function HrmEmployeeCard({
  name,
  code,
  meta,
  badge,
}: {
  name: string;
  code: string;
  meta?: string;
  badge?: { label: string; tone: 'warn' | 'ok' | 'muted' };
}) {
  return (
    <View style={styles.empCard}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{name.slice(0, 2).toUpperCase()}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.empName}>{name}</Text>
        <Text style={styles.empMeta}>ID: {code}{meta ? ` · ${meta}` : ''}</Text>
      </View>
      {badge ? (
        <View
          style={[
            styles.badge,
            badge.tone === 'warn' && styles.badgeWarn,
            badge.tone === 'ok' && styles.badgeOk,
          ]}
        >
          <Text style={styles.badgeText}>{badge.label}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function HrmSectionCard({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View style={styles.sectionCard}>
      {title ? <Text style={styles.sectionTitle}>{title}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '800', color: TRADE_DESK.text },
  subtitle: { color: TRADE_DESK.muted, marginTop: 4, fontSize: 14 },
  label: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginBottom: 6, marginTop: 12 },
  input: {
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 12,
    color: TRADE_DESK.text,
    fontWeight: '600',
    backgroundColor: TRADE_DESK.card,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    backgroundColor: TRADE_DESK.card,
  },
  chipOn: { borderColor: TRADE_DESK.forest, backgroundColor: '#E8F5E9' },
  chipText: { fontWeight: '800', fontSize: 11, color: TRADE_DESK.text },
  chipTextOn: { color: TRADE_DESK.forest },
  empCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: TRADE_DESK.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 14,
    marginBottom: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E8F5E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontWeight: '800', color: TRADE_DESK.forest },
  empName: { fontWeight: '800', color: TRADE_DESK.text },
  empMeta: { fontSize: 11, color: TRADE_DESK.muted, marginTop: 2 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: TRADE_DESK.bg,
  },
  badgeWarn: { backgroundColor: '#FEF3C7' },
  badgeOk: { backgroundColor: '#DCFCE7' },
  badgeText: { fontSize: 10, fontWeight: '800', color: TRADE_DESK.text },
  sectionCard: {
    backgroundColor: TRADE_DESK.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 14,
    marginBottom: 12,
  },
  sectionTitle: { fontWeight: '800', color: TRADE_DESK.text, marginBottom: 10 },
});
