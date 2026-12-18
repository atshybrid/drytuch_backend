import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MfgIcon, type MfgIconName } from '../../../components/mfg-icons';
import { B } from '../theme';

export type HrMoreMenuItem = {
  id: string;
  title: string;
  sub: string;
  icon: MfgIconName;
  iconBg?: string;
  iconColor?: string;
  keywords?: string;
  onPress?: () => void;
  disabled?: boolean;
};

export type HrMoreSection = {
  id: string;
  title: string;
  hint?: string;
  items: HrMoreMenuItem[];
};

export function filterHrMoreSections(sections: HrMoreSection[], query: string): HrMoreSection[] {
  const q = query.trim().toLowerCase();
  if (!q) return sections;
  return sections
    .map((sec) => ({
      ...sec,
      items: sec.items.filter((it) => {
        const hay = `${it.title} ${it.sub} ${it.keywords ?? ''}`.toLowerCase();
        return hay.includes(q);
      }),
    }))
    .filter((sec) => sec.items.length > 0);
}

export function countHrMoreItems(sections: HrMoreSection[]): number {
  return sections.reduce((n, s) => n + s.items.length, 0);
}

export function HrMoreScreenLayout({
  sections,
  scrollPadBottom,
  ListFooter,
}: {
  sections: HrMoreSection[];
  scrollPadBottom: number;
  ListFooter?: React.ReactNode;
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => filterHrMoreSections(sections, search), [sections, search]);
  const total = countHrMoreItems(sections);
  const showing = countHrMoreItems(filtered);

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, { paddingBottom: scrollPadBottom }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <MfgIcon name="more" size={22} color={B.greenDark} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>HR admin</Text>
          <Text style={styles.heroSub}>Workflows, masters & company settings</Text>
        </View>
      </View>

      <View style={styles.searchBox}>
        <MfgIcon name="search" size={20} color={B.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search inbox, leave, masters…"
          placeholderTextColor={B.muted}
          style={styles.searchInput}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>
      <Text style={styles.countLine}>
        {showing} of {total} tools{search.trim() ? ' · filtered' : ''}
      </Text>

      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No match</Text>
          <Text style={styles.emptyBody}>Try another keyword or clear search.</Text>
        </View>
      ) : (
        filtered.map((sec) => (
          <View key={sec.id} style={styles.section}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>{sec.title}</Text>
              {sec.hint ? <Text style={styles.sectionHint}>{sec.hint}</Text> : null}
            </View>
            <View style={styles.grid}>
              {sec.items.map((it) => (
                <HrMoreMenuTile key={it.id} item={it} />
              ))}
            </View>
          </View>
        ))
      )}

      {ListFooter}
    </ScrollView>
  );
}

function HrMoreMenuTile({ item }: { item: HrMoreMenuItem }) {
  const bg = item.iconBg ?? B.greenSoft;
  const fg = item.iconColor ?? B.greenDark;
  const pressable = !!item.onPress && !item.disabled;

  return (
    <Pressable
      disabled={!pressable}
      onPress={item.onPress}
      style={({ pressed }) => [
        styles.tile,
        !pressable && styles.tileMuted,
        pressed && pressable && { opacity: 0.92, transform: [{ scale: 0.98 }] },
      ]}
    >
      <View style={styles.tileTop}>
        <View style={[styles.tileIcon, { backgroundColor: bg }]}>
          <MfgIcon name={item.icon} size={20} color={fg} />
        </View>
        {pressable ? <MfgIcon name="chevron-right" size={18} color={B.muted} /> : null}
      </View>
      <Text style={styles.tileTitle} numberOfLines={2}>
        {item.title}
      </Text>
      <Text style={styles.tileSub} numberOfLines={2}>
        {item.sub}
      </Text>
    </Pressable>
  );
}

export function HrMoreAccountCard({
  displayName,
  mobile,
  onSignOut,
}: {
  displayName: string;
  mobile?: string;
  onSignOut: () => void;
}) {
  return (
    <View style={styles.accountCard}>
      <View style={styles.accountIcon}>
        <MfgIcon name="person" size={22} color={B.greenDark} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.accountName} numberOfLines={1}>
          {displayName}
        </Text>
        {mobile ? (
          <Text style={styles.accountSub} numberOfLines={1}>
            +91 {mobile.replace(/\D/g, '').slice(-10)}
          </Text>
        ) : (
          <Text style={styles.accountSub}>Manufacturing HR desk</Text>
        )}
      </View>
      <Pressable
        onPress={onSignOut}
        style={({ pressed }) => [styles.signOutBtn, pressed && { opacity: 0.9 }]}
        accessibilityRole="button"
        accessibilityLabel="Sign out"
      >
        <MfgIcon name="logout" size={18} color="#B83232" />
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </View>
  );
}

export function HrMoreNotesCard({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.noteCard}>
      <View style={styles.noteIcon}>
        <MfgIcon name="info" size={18} color={B.copper} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.noteTitle}>{title}</Text>
        <Text style={styles.noteBody}>{body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingTop: Platform.OS === 'ios' ? 8 : 12, gap: 4 },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: B.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: B.line,
    padding: 16,
    marginBottom: 12,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 22, fontWeight: '800', color: B.ink },
  heroSub: { fontSize: 12, color: B.muted, marginTop: 2, fontWeight: '600' },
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
  countLine: { fontSize: 12, color: B.muted, paddingHorizontal: 4, marginBottom: 8 },
  section: { marginTop: 8, marginBottom: 4 },
  sectionHead: { marginBottom: 10, gap: 2 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: B.ink },
  sectionHint: { fontSize: 12, color: B.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '47.5%',
    flexGrow: 1,
    minWidth: 148,
    backgroundColor: B.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: B.line,
    padding: 14,
    minHeight: 112,
  },
  tileMuted: { opacity: 0.85 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  tileIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { fontSize: 15, fontWeight: '800', color: B.ink, lineHeight: 19 },
  tileSub: { fontSize: 11, color: B.muted, marginTop: 4, lineHeight: 15, fontWeight: '600' },
  empty: {
    backgroundColor: B.surface,
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1,
    borderColor: B.line,
  },
  emptyTitle: { fontWeight: '800', color: B.ink, fontSize: 16 },
  emptyBody: { color: B.muted, fontSize: 13, marginTop: 6, textAlign: 'center' },
  noteCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: B.amberSoft,
    borderRadius: 16,
    padding: 14,
    marginTop: 16,
    borderWidth: 1,
    borderColor: B.line,
  },
  noteIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: B.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteTitle: { fontWeight: '800', color: B.ink, fontSize: 14 },
  noteBody: { color: B.muted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: B.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: B.line,
    padding: 14,
    marginTop: 8,
    marginBottom: 4,
  },
  accountIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountName: { fontSize: 16, fontWeight: '800', color: B.ink },
  accountSub: { fontSize: 12, color: B.muted, marginTop: 2, fontWeight: '600' },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#FDECEC',
  },
  signOutText: { color: '#B83232', fontWeight: '800', fontSize: 13 },
});
