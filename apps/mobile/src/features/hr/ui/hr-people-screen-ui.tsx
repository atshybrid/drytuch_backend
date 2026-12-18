import React from 'react';
import { FlatList, Image, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MfgIcon, type MfgIconName } from '../../../components/mfg-icons';
import { MaterialIcon } from '../../../components/material-icon';
import { hrTabScrollPaddingBottom } from '../HrShell';
import { BottomSheet } from './sheets';
import { Btn } from './primitives';
import { B, tabular } from '../theme';
import type { HrWorkforceScope } from '../hr-employee-query';

type FilterChip = { value: string; label: string };

export type HrPeopleFilterState = {
  workforceScope: HrWorkforceScope;
  legalEntityId: string;
  workPlacement: string;
  retailBranchId: string;
  includeInactive: boolean;
};

const WORKFORCE_SCOPE_TABS: { key: HrWorkforceScope; label: string; short: string }[] = [
  { key: '', label: 'All staff', short: 'All' },
  { key: 'branch', label: 'Outlets', short: 'Outlets' },
  { key: 'company', label: 'HQ / plant', short: 'HQ' },
];

const PLACEMENT_CHIPS: FilterChip[] = [
  { value: '', label: 'All types' },
  { value: 'PLANT', label: 'Factory / plant' },
  { value: 'UNIT_ADMIN', label: 'Child company' },
  { value: 'TRADE_BRANCH', label: 'Shop staff' },
  { value: 'HQ_GROUP', label: 'Group HQ' },
  { value: 'FIELD', label: 'Field' },
  { value: 'WAREHOUSE', label: 'Warehouse' },
];

export function countPeopleSheetFilters(state: HrPeopleFilterState): number {
  let n = 0;
  if (state.workPlacement) n += 1;
  if (state.legalEntityId) n += 1;
  if (state.retailBranchId) n += 1;
  if (state.includeInactive) n += 1;
  return n;
}

export function HrPeopleAppBar({
  search,
  onSearchChange,
  canEdit,
  onAdd,
  onOpenFilters,
  filterBadge,
}: {
  search: string;
  onSearchChange: (q: string) => void;
  canEdit?: boolean;
  onAdd?: () => void;
  onOpenFilters: () => void;
  filterBadge: number;
}) {
  return (
    <View style={[styles.appBar, { paddingTop: 8, paddingBottom: 10 }]}>
      <View style={styles.appBarRow}>
        <View style={styles.searchBox}>
          <MfgIcon name="search" size={20} color={B.muted} />
          <TextInput
            value={search}
            onChangeText={onSearchChange}
            placeholder="Search name, code, mobile…"
            placeholderTextColor={B.muted}
            style={styles.searchInput}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
        <Pressable
          onPress={onOpenFilters}
          style={styles.filterBtn}
          accessibilityRole="button"
          accessibilityLabel="Filters"
        >
          <MfgIcon name="filter" size={22} color={filterBadge ? B.greenDark : B.ink} />
          {filterBadge > 0 ? (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{filterBadge > 9 ? '9+' : filterBadge}</Text>
            </View>
          ) : null}
        </Pressable>
        {canEdit && onAdd ? (
          <Pressable onPress={onAdd} style={styles.fab} accessibilityRole="button" accessibilityLabel="Add employee">
            <MfgIcon name="add" size={26} color={B.onGreen} />
          </Pressable>
        ) : (
          <View style={styles.fabPlaceholder}>
            <MfgIcon name="people" size={22} color={B.green} />
          </View>
        )}
      </View>
    </View>
  );
}

/** Web-style scope tabs — one compact row, always visible */
export function HrPeopleScopeStrip({
  value,
  onChange,
  totalCount,
  showingCount,
}: {
  value: HrWorkforceScope;
  onChange: (v: HrWorkforceScope) => void;
  totalCount: number;
  showingCount: number;
}) {
  return (
    <View style={styles.scopeStrip}>
      <View style={styles.scopeTabs}>
        {WORKFORCE_SCOPE_TABS.map((tab) => {
          const on = value === tab.key;
          return (
            <Pressable
              key={tab.key || 'all'}
              onPress={() => onChange(tab.key)}
              style={[styles.scopeTab, on && styles.scopeTabOn]}
            >
              <Text style={[styles.scopeTabText, on && styles.scopeTabTextOn]} numberOfLines={1}>
                {tab.short}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.scopeCount, tabular]} numberOfLines={1}>
        {showingCount === totalCount ? `${totalCount}` : `${showingCount}/${totalCount}`}
      </Text>
    </View>
  );
}

export function HrPeopleAppliedFilters({
  chips,
  onClearAll,
}: {
  chips: Array<{ key: string; label: string; onRemove: () => void }>;
  onClearAll: () => void;
}) {
  if (!chips.length) return null;
  return (
    <View style={styles.appliedRow}>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={chips}
        keyExtractor={(c) => c.key}
        contentContainerStyle={styles.appliedList}
        renderItem={({ item }) => (
          <Pressable onPress={item.onRemove} style={styles.appliedChip}>
            <Text style={styles.appliedChipText} numberOfLines={1}>
              {item.label}
            </Text>
            <Text style={styles.appliedChipX}>×</Text>
          </Pressable>
        )}
      />
      <Pressable onPress={onClearAll} hitSlop={8}>
        <Text style={styles.clearAll}>Clear</Text>
      </Pressable>
    </View>
  );
}

function SheetSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.sheetSection}>
      <Text style={styles.sheetSectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function WrapChips({ items, value, onChange }: { items: FilterChip[]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={styles.wrapChips}>
      {items.map((item) => {
        const on = value === item.value;
        return (
          <Pressable
            key={item.value || '__all__'}
            onPress={() => onChange(item.value)}
            style={[styles.wrapChip, on && styles.wrapChipOn]}
          >
            <Text style={[styles.wrapChipText, on && styles.wrapChipTextOn]} numberOfLines={2}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function HrPeopleFiltersSheet({
  visible,
  onClose,
  state,
  onChange,
  companies,
  branches,
  companyLocked,
}: {
  visible: boolean;
  onClose: () => void;
  state: HrPeopleFilterState;
  onChange: (patch: Partial<HrPeopleFilterState>) => void;
  companies: FilterChip[];
  branches: FilterChip[];
  companyLocked?: boolean;
}) {
  const showBranch = state.workforceScope === '' || state.workforceScope === 'branch';
  const companyItems: FilterChip[] = companyLocked
    ? companies.filter((c) => c.value === state.legalEntityId)
    : [{ value: '', label: 'All companies' }, ...companies];

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Filters" sub="Company, work type, outlet, status">
      <SheetSection title="Status">
        <View style={styles.segment}>
          <Pressable
            onPress={() => onChange({ includeInactive: false })}
            style={[styles.segmentBtn, !state.includeInactive && styles.segmentBtnOn]}
          >
            <Text style={[styles.segmentText, !state.includeInactive && styles.segmentTextOn]}>Active only</Text>
          </Pressable>
          <Pressable
            onPress={() => onChange({ includeInactive: true })}
            style={[styles.segmentBtn, state.includeInactive && styles.segmentBtnOn]}
          >
            <Text style={[styles.segmentText, state.includeInactive && styles.segmentTextOn]}>Include inactive</Text>
          </Pressable>
        </View>
      </SheetSection>

      {!companyLocked ? (
        <SheetSection title="GST company">
          <WrapChips items={companyItems} value={state.legalEntityId} onChange={(v) => onChange({ legalEntityId: v })} />
        </SheetSection>
      ) : null}

      <SheetSection title="Work type">
        <WrapChips
          items={PLACEMENT_CHIPS}
          value={state.workPlacement}
          onChange={(v) => onChange({ workPlacement: v })}
        />
      </SheetSection>

      {showBranch && branches.length ? (
        <SheetSection title="Outlet / branch">
          <WrapChips
            items={[{ value: '', label: 'All outlets' }, ...branches]}
            value={state.retailBranchId}
            onChange={(v) => onChange({ retailBranchId: v })}
          />
        </SheetSection>
      ) : null}

      <Btn label="Done" onPress={onClose} kind="primary" />
      <View style={{ height: 16 }} />
    </BottomSheet>
  );
}

function MetaLine({ icon, label, value }: { icon: MfgIconName; label: string; value: string }) {
  if (!value.trim()) return null;
  return (
    <View style={styles.metaLine}>
      <View style={styles.metaIconWrap}>
        <MfgIcon name={icon} size={15} color={B.green} />
      </View>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={[styles.metaValue, tabular]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export function HrPeopleEmployeeCard({
  name,
  code,
  mobile,
  photoUrl,
  outlet,
  company,
  designation,
  department,
  shift,
  roleCode,
  faceStatus,
  isActive,
  onPress,
  onFaceEnroll,
  onIdCard,
  onLetters,
}: {
  name: string;
  code: string;
  mobile?: string;
  photoUrl?: string;
  outlet?: string;
  company?: string;
  designation?: string;
  department?: string;
  shift?: string;
  roleCode?: string;
  faceStatus?: 'ACTIVE' | 'PENDING' | null;
  isActive?: boolean;
  onPress: () => void;
  onFaceEnroll?: () => void;
  onIdCard?: () => void;
  onLetters?: () => void;
}) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?';

  const faceActionLabel = faceStatus === 'ACTIVE' ? 'Retake face' : 'Face enroll';

  return (
    <View style={styles.cardWrap}>
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.94 }]}>
      <View style={styles.cardHead}>
        <View style={styles.avatar}>
          {photoUrl ? (
            <Image source={{ uri: photoUrl }} style={styles.avatarImage} />
          ) : (
            <Text style={styles.avatarText}>{initials}</Text>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardName} numberOfLines={1}>
            {name}
          </Text>
          {designation ? (
            <Text style={styles.roleCode} numberOfLines={1}>
              {designation}
            </Text>
          ) : roleCode ? (
            <Text style={styles.roleCode} numberOfLines={1}>
              {roleCode.replace(/^MFG_/, '').replace(/_/g, ' ')}
            </Text>
          ) : null}
        </View>
        <View style={styles.badges}>
          {isActive === false ? (
            <View style={styles.pillMuted}>
              <Text style={styles.pillMutedText}>Inactive</Text>
            </View>
          ) : null}
          {faceStatus === 'PENDING' ? (
            <View style={styles.pillWarn}>
              <Text style={styles.pillWarnText}>Face pending</Text>
            </View>
          ) : faceStatus === 'ACTIVE' ? (
            <View style={styles.pillOk}>
              <MfgIcon name="check" size={12} color={B.green} />
            </View>
          ) : null}
        </View>
        <MfgIcon name="chevron-right" size={20} color={B.muted} />
      </View>
      <View style={styles.metaBlock}>
        <MetaLine icon="tag" label="ID" value={code} />
        <MetaLine icon="bank" label="Company" value={company ?? ''} />
        <MetaLine icon="map" label="Outlet" value={outlet ?? ''} />
        <MetaLine icon="person" label="Mobile" value={mobile ?? ''} />
      </View>
      </Pressable>
      {isActive !== false && (onFaceEnroll || onIdCard || onLetters) ? (
        <View style={styles.cardActionsRow}>
          {onFaceEnroll ? (
            <Pressable
              onPress={onFaceEnroll}
              style={({ pressed }) => [
                styles.cardActionBtn,
                onIdCard || onLetters ? styles.cardActionBtnSplit : null,
                faceStatus !== 'ACTIVE' && styles.cardActionBtnWarn,
                pressed && { opacity: 0.92 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${faceActionLabel} for ${name}`}
            >
              <MaterialIcon name="face-recognition" size={18} color={faceStatus === 'ACTIVE' ? B.greenDark : B.amber} />
              <Text style={[styles.cardFaceBtnText, faceStatus !== 'ACTIVE' && styles.cardFaceBtnTextWarn]}>
                {faceActionLabel}
              </Text>
            </Pressable>
          ) : null}
          {onIdCard ? (
            <Pressable
              onPress={onIdCard}
              style={({ pressed }) => [
                styles.cardActionBtn,
                styles.cardActionBtnId,
                onLetters ? styles.cardActionBtnSplit : null,
                pressed && { opacity: 0.92 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`ID card for ${name}`}
            >
              <MfgIcon name="card" size={18} color={B.greenDark} />
              <Text style={styles.cardFaceBtnText}>ID card</Text>
            </Pressable>
          ) : null}
          {onLetters ? (
            <Pressable
              onPress={onLetters}
              style={({ pressed }) => [styles.cardActionBtn, styles.cardActionBtnId, pressed && { opacity: 0.92 }]}
              accessibilityRole="button"
              accessibilityLabel={`Offer and appointment letters for ${name}`}
            >
              <MfgIcon name="document" size={18} color={B.greenDark} />
              <Text style={styles.cardFaceBtnText}>Letters</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function HrPeopleList<T>({
  loading,
  onRefresh,
  data,
  renderItem,
  keyExtractor,
  ListEmptyComponent,
}: {
  loading: boolean;
  onRefresh: () => void;
  data: T[];
  renderItem: (info: { item: T }) => React.ReactElement | null;
  keyExtractor: (item: T) => string;
  ListEmptyComponent?: React.ReactElement | null;
}) {
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      data={data}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} />}
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingTop: 8,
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
  appBar: {
    backgroundColor: B.surface,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: B.line,
    ...Platform.select({
      ios: {
        shadowColor: '#11261A',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 3 },
    }),
  },
  appBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: B.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: B.line,
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: B.ink,
    paddingVertical: 8,
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: B.bg,
    borderWidth: 1,
    borderColor: B.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: B.amber,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  filterBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    color: B.ink,
  },
  fab: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: B.green,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: B.greenDark,
        shadowOpacity: 0.35,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 4 },
    }),
  },
  fabPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scopeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: B.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: B.line,
  },
  scopeTabs: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: B.track,
    borderRadius: 12,
    padding: 3,
  },
  scopeTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: 9,
  },
  scopeTabOn: {
    backgroundColor: B.surface,
  },
  scopeTabText: {
    fontSize: 12,
    fontWeight: '800',
    color: B.muted,
  },
  scopeTabTextOn: {
    color: B.greenDark,
  },
  scopeCount: {
    fontSize: 15,
    fontWeight: '800',
    color: B.ink,
    minWidth: 36,
    textAlign: 'right',
  },
  appliedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingBottom: 6,
    backgroundColor: B.bg,
  },
  appliedList: {
    gap: 8,
    paddingRight: 8,
  },
  appliedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 160,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: B.greenSoft,
    borderWidth: 1,
    borderColor: B.line,
  },
  appliedChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: B.greenDark,
    flexShrink: 1,
  },
  appliedChipX: {
    fontSize: 14,
    fontWeight: '800',
    color: B.muted,
  },
  clearAll: {
    paddingHorizontal: 12,
    fontSize: 12,
    fontWeight: '800',
    color: B.green,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: B.track,
    borderRadius: 14,
    padding: 4,
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 11,
  },
  segmentBtnOn: {
    backgroundColor: B.surface,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '800',
    color: B.muted,
  },
  segmentTextOn: {
    color: B.greenDark,
  },
  sheetSection: {
    marginBottom: 18,
  },
  sheetSectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: B.muted,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  wrapChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: B.bg,
    borderWidth: 1,
    borderColor: B.line,
    maxWidth: '100%',
  },
  wrapChipOn: {
    backgroundColor: B.greenDark,
    borderColor: B.greenDark,
  },
  wrapChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: B.ink,
  },
  wrapChipTextOn: {
    color: B.onGreen,
  },
  cardWrap: {
    backgroundColor: B.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: B.line,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#11261A',
        shadowOpacity: 0.04,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
      },
      android: { elevation: 1 },
    }),
  },
  card: {
    padding: 14,
  },
  cardFaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: B.line,
    backgroundColor: B.greenSoft,
  },
  cardActionsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: B.line,
  },
  cardActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    backgroundColor: B.greenSoft,
  },
  cardActionBtnSplit: {
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: B.line,
  },
  cardActionBtnWarn: {
    backgroundColor: B.amberSoft,
  },
  cardActionBtnId: {
    backgroundColor: B.surface,
  },
  cardFaceBtnWarn: {
    backgroundColor: B.amberSoft,
  },
  cardFaceBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: B.greenDark,
  },
  cardFaceBtnTextWarn: {
    color: B.amber,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: 44, height: 44 },
  avatarText: {
    fontWeight: '800',
    fontSize: 15,
    color: B.greenDark,
  },
  cardName: {
    fontWeight: '800',
    fontSize: 16,
    color: B.ink,
  },
  roleCode: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
    color: B.muted,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexWrap: 'wrap',
    maxWidth: 88,
    justifyContent: 'flex-end',
  },
  pillMuted: {
    backgroundColor: B.track,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pillMutedText: {
    fontSize: 9,
    fontWeight: '800',
    color: B.muted,
  },
  pillWarn: {
    backgroundColor: B.amberSoft,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pillWarnText: {
    fontSize: 9,
    fontWeight: '800',
    color: B.amber,
  },
  pillOk: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaBlock: {
    gap: 6,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: B.line,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaLabel: {
    width: 52,
    fontSize: 11,
    fontWeight: '700',
    color: B.muted,
  },
  metaValue: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: B.ink,
  },
});
