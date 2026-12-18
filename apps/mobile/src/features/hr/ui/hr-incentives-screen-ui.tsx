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
import { B, tabular } from '../theme';
import {
  INCENTIVE_OUTLET_FILTERS,
  type IncentiveOutletFilter,
  type IncentiveOutletItem,
  type IncentiveOutletKind,
  outletKindLabel,
} from '../hr-incentive-outlet.util';

function kindColors(kind: IncentiveOutletKind): { bg: string; text: string } {
  switch (kind) {
    case 'partner':
      return { bg: '#F3E8FF', text: '#6B21A8' };
    case 'event':
      return { bg: B.amberSoft, text: B.amber };
    case 'hq':
      return { bg: '#E0E7FF', text: '#3730A3' };
    case 'factory':
      return { bg: '#E7E5E4', text: '#44403C' };
    default:
      return { bg: B.greenSoft, text: B.greenDark };
  }
}

export function HrIncentivesSearchBar({
  search,
  onSearchChange,
  showing,
  total,
}: {
  search: string;
  onSearchChange: (q: string) => void;
  showing: number;
  total: number;
}) {
  return (
    <View style={styles.searchWrap}>
      <View style={styles.searchBox}>
        <MfgIcon name="search" size={20} color={B.muted} />
        <TextInput
          value={search}
          onChangeText={onSearchChange}
          placeholder="Search outlet, code, company…"
          placeholderTextColor={B.muted}
          style={styles.searchInput}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>
      <Text style={styles.countLine}>
        Showing {showing} of {total}
      </Text>
    </View>
  );
}

export function HrIncentivesFilterStrip({
  value,
  onChange,
}: {
  value: IncentiveOutletFilter;
  onChange: (k: IncentiveOutletFilter) => void;
}) {
  return (
    <View style={styles.filterStrip}>
      {INCENTIVE_OUTLET_FILTERS.map((f) => {
        const on = value === f.key;
        return (
          <Pressable
            key={f.key}
            onPress={() => onChange(f.key)}
            style={[styles.filterChip, on && styles.filterChipOn]}
          >
            <Text style={[styles.filterChipText, on && styles.filterChipTextOn]}>{f.short}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function HrIncentiveOutletCard({
  item,
  onPress,
}: {
  item: IncentiveOutletItem;
  onPress: () => void;
}) {
  const badge = kindColors(item.kind);
  const location = [item.city, item.state].filter(Boolean).join(', ');

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.94 }]}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {item.displayTitle}
          </Text>
          <Text style={styles.cardSub} numberOfLines={1}>
            {item.displaySub}
          </Text>
        </View>
        <View style={[styles.kindBadge, { backgroundColor: badge.bg }]}>
          <Text style={[styles.kindBadgeText, { color: badge.text }]}>{outletKindLabel(item.kind)}</Text>
        </View>
        <MfgIcon name="chevron-right" size={20} color={B.muted} />
      </View>
      <View style={styles.metaRow}>
        {item.companyLabel ? (
          <View style={styles.metaChip}>
            <MfgIcon name="bank" size={14} color={B.green} />
            <Text style={styles.metaText} numberOfLines={1}>
              {item.companyLabel}
            </Text>
          </View>
        ) : null}
        {location ? (
          <View style={styles.metaChip}>
            <MfgIcon name="map" size={14} color={B.muted} />
            <Text style={styles.metaText} numberOfLines={1}>
              {location}
            </Text>
          </View>
        ) : null}
        {item.monthSales != null && item.monthSales > 0 ? (
          <Text style={[styles.salesHint, tabular]}>This month ₹{Math.round(item.monthSales).toLocaleString('en-IN')}</Text>
        ) : null}
      </View>
      <Text style={styles.cardFoot}>Tap to set rules · calculate · push to payroll</Text>
    </Pressable>
  );
}

export function HrIncentivesOutletList({
  loading,
  onRefresh,
  data,
  ListEmptyComponent,
  renderItem,
}: {
  loading: boolean;
  onRefresh: () => void;
  data: IncentiveOutletItem[];
  ListEmptyComponent?: React.ReactElement | null;
  renderItem: (item: IncentiveOutletItem) => React.ReactElement;
}) {
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      data={data}
      keyExtractor={(i) => i.id}
      renderItem={({ item }) => renderItem(item)}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} />}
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
  searchWrap: { paddingHorizontal: 16, paddingBottom: 8, gap: 6 },
  searchBox: {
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
  filterStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: B.line,
    backgroundColor: B.surface,
  },
  filterChipOn: { borderColor: B.green, backgroundColor: B.greenSoft },
  filterChipText: { fontSize: 13, fontWeight: '700', color: B.muted },
  filterChipTextOn: { color: B.greenDark },
  card: {
    backgroundColor: B.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: B.line,
    padding: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#11261A',
        shadowOpacity: 0.04,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 1 },
    }),
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: B.ink },
  cardSub: { fontSize: 12, color: B.muted, marginTop: 2, fontWeight: '600' },
  kindBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  kindBadgeText: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 8 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '48%' },
  metaText: { fontSize: 12, color: B.muted, fontWeight: '600', flexShrink: 1 },
  salesHint: { fontSize: 11, color: B.greenDark, fontWeight: '700' },
  cardFoot: { fontSize: 11, color: B.muted },
});
