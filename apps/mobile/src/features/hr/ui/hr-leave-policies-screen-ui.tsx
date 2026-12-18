import React from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon } from '../../../components/mfg-icons';
import { hrTabScrollPaddingBottom } from '../HrShell';
import {
  type LeavePolicyItem,
  policyLinesSummary,
  roleDisplayCode,
} from '../hr-leave-policy.util';
import { B, tabular } from '../theme';
import { Btn } from './primitives';

export function HrLeavePoliciesTopBar({
  onBack,
  search,
  onSearchChange,
  showing,
  total,
}: {
  onBack: () => void;
  search: string;
  onSearchChange: (q: string) => void;
  showing: number;
  total: number;
}) {
  return (
    <View style={styles.topWrap}>
      <View style={styles.topRow}>
        <Pressable
          onPress={onBack}
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.88 }]}
        >
          <Text style={styles.backGlyph}>←</Text>
        </Pressable>
        <View style={styles.searchBox}>
          <MfgIcon name="search" size={20} color={B.muted} />
          <TextInput
            value={search}
            onChangeText={onSearchChange}
            placeholder="Search policy, code, role, leave type…"
            placeholderTextColor={B.muted}
            style={styles.searchInput}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
      </View>
      <Text style={styles.countLine}>
        {showing} of {total} policies
      </Text>
    </View>
  );
}

export function HrLeavePoliciesActionRow({
  canEdit,
  onAdd,
  onInit,
}: {
  canEdit: boolean;
  onAdd: () => void;
  onInit: () => void;
}) {
  if (!canEdit) return null;
  return (
    <View style={styles.actionRow}>
      <View style={{ flex: 1 }}>
        <Btn kind="primary" label="Add policy" onPress={onAdd} />
      </View>
      <View style={{ flex: 1 }}>
        <Btn kind="secondary" label="Sync balances" onPress={onInit} />
      </View>
    </View>
  );
}

export function HrLeavePolicyCard({
  policy,
  onPress,
  canEdit,
}: {
  policy: LeavePolicyItem;
  onPress?: () => void;
  canEdit: boolean;
}) {
  const summary = policyLinesSummary(policy.lines);
  const totalDays = policy.lines.reduce((s, l) => s + l.annualDays, 0);

  return (
    <Pressable
      onPress={canEdit ? onPress : undefined}
      style={({ pressed }) => [styles.card, pressed && canEdit && { opacity: 0.94 }]}
    >
      <View style={styles.cardHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {policy.name}
          </Text>
          <Text style={styles.cardCode} numberOfLines={1}>
            {policy.code}
            {policy.isDefault ? ' · default fallback' : ''}
            {!policy.isActive ? ' · inactive' : ''}
          </Text>
        </View>
        {canEdit ? <MfgIcon name="chevron-right" size={20} color={B.muted} /> : null}
      </View>

      <Text style={styles.summaryLine} numberOfLines={2}>
        {summary}
      </Text>

      <View style={styles.metaRow}>
        <View style={styles.daysPill}>
          <Text style={[styles.daysPillText, tabular]}>{totalDays}d total</Text>
        </View>
        {policy.isDefault ? (
          <View style={[styles.badge, styles.badgeDefault]}>
            <Text style={styles.badgeDefaultText}>Default</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.roleRow}>
        {policy.roleRules.length ? (
          policy.roleRules.slice(0, 6).map((r) => (
            <View key={r.roleCode} style={styles.roleChip}>
              <Text style={styles.roleChipText}>{roleDisplayCode(r.roleCode)}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.noRoles}>No roles mapped — assign in Role mapping below</Text>
        )}
        {policy.roleRules.length > 6 ? (
          <Text style={styles.moreRoles}>+{policy.roleRules.length - 6} roles</Text>
        ) : null}
      </View>

      {canEdit ? <Text style={styles.cardFoot}>Tap to edit days, name & default flag</Text> : null}
    </Pressable>
  );
}

export function HrLeaveRoleMappingRow({
  roleCode,
  roleName,
  policyName,
  onPress,
}: {
  roleCode: string;
  roleName: string;
  policyName: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.roleMapRow, pressed && { opacity: 0.92 }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.roleMapTitle} numberOfLines={1}>
          {roleName}
        </Text>
        <Text style={styles.roleMapSub} numberOfLines={1}>
          {roleDisplayCode(roleCode)}
        </Text>
      </View>
      <View style={styles.roleMapPolicy}>
        <Text style={styles.roleMapPolicyText} numberOfLines={1}>
          {policyName}
        </Text>
        <MfgIcon name="chevron-right" size={18} color={B.muted} />
      </View>
    </Pressable>
  );
}

export function HrLeavePoliciesList({
  loading,
  onRefresh,
  header,
  policies,
  renderPolicy,
  footer,
  ListEmptyComponent,
}: {
  loading: boolean;
  onRefresh: () => void;
  header?: React.ReactElement;
  policies: LeavePolicyItem[];
  renderPolicy: (p: LeavePolicyItem) => React.ReactElement;
  footer?: React.ReactElement;
  ListEmptyComponent?: React.ReactElement | null;
}) {
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      data={policies}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => renderPolicy(item)}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} />}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingBottom: hrTabScrollPaddingBottom(insets.bottom),
        gap: 10,
        flexGrow: 1,
      }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
      ListEmptyComponent={ListEmptyComponent ?? undefined}
    />
  );
}

const styles = StyleSheet.create({
  topWrap: { paddingHorizontal: 16, paddingTop: Platform.OS === 'ios' ? 8 : 12, paddingBottom: 8, gap: 6 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: B.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: B.line,
  },
  backGlyph: { fontSize: 20, color: B.ink },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: B.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: B.line,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '600', color: B.ink, paddingVertical: 8 },
  countLine: { fontSize: 12, color: B.muted, paddingHorizontal: 4 },
  actionRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  card: {
    backgroundColor: B.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: B.line,
    padding: 14,
    gap: 8,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: B.ink },
  cardCode: { fontSize: 12, color: B.muted, marginTop: 2, fontWeight: '600' },
  summaryLine: { fontSize: 13, color: B.ink, fontWeight: '600', lineHeight: 18 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  daysPill: { backgroundColor: B.greenSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  daysPillText: { fontSize: 12, fontWeight: '800', color: B.greenDark },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeDefault: { backgroundColor: B.amberSoft },
  badgeDefaultText: { fontSize: 11, fontWeight: '800', color: B.amber },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  roleChip: { backgroundColor: B.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  roleChipText: { fontSize: 11, fontWeight: '800', color: B.greenDark },
  noRoles: { fontSize: 12, color: B.muted, fontStyle: 'italic' },
  moreRoles: { fontSize: 11, color: B.muted, fontWeight: '700' },
  cardFoot: { fontSize: 11, color: B.muted, marginTop: 2 },
  roleMapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: B.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: B.line,
    marginBottom: 8,
  },
  roleMapTitle: { fontSize: 15, fontWeight: '800', color: B.ink },
  roleMapSub: { fontSize: 12, color: B.muted, marginTop: 2 },
  roleMapPolicy: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '42%' },
  roleMapPolicyText: { fontSize: 13, fontWeight: '700', color: B.greenDark, flexShrink: 1 },
});
