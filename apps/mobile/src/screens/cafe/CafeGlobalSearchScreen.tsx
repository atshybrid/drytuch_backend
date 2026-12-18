import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { ActivityIndicator, Icon, IconButton, Text, TextInput, useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth-context';
import { CafeStackParamList } from '../../navigation/types';
import { CafeRouteGuard } from '../../components/cafe/CafeRouteGuard';
import { navigateFromCafeTab } from '../../navigation/cafe-stack-nav';
import {
  filterSearchGroups,
  runCafeGlobalSearch,
  type SearchResultGroup,
} from '../../lib/cafe-global-search';
import {
  getSearchCategories,
  getSearchSuggestions,
  type SearchCategoryId,
} from '../../lib/cafe-more-control';
import { CafeFinanceFilterChip } from '../../components/cafe/finance/CafeFinanceUi';
import { resolvePublicUrl } from '../../lib/media-url';
import { Image } from 'react-native';

export function CafeGlobalSearchScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategoryId>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [groups, setGroups] = useState<SearchResultGroup[]>([]);

  const categories = useMemo(() => getSearchCategories(user), [user]);
  const suggestions = useMemo(() => getSearchSuggestions(user), [user]);

  const search = useCallback(async () => {
    if (query.trim().length < 1) {
      setGroups([]);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const res = await runCafeGlobalSearch(user, query);
      setGroups(res);
    } catch {
      setError(true);
      setGroups([]);
    } finally {
      setLoading(false);
    }
  }, [query, user]);

  useEffect(() => {
    const t = setTimeout(() => void search(), 280);
    return () => clearTimeout(t);
  }, [search]);

  const filtered = useMemo(() => filterSearchGroups(groups, category), [groups, category]);

  function openResult(route?: keyof CafeStackParamList, params?: object) {
    if (!route) return;
    navigateFromCafeTab(navigation, route, params);
  }

  return (
    <CafeRouteGuard route="CafeGlobalSearch">
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <View style={{ paddingTop: insets.top, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center' }}>
          <IconButton icon="arrow-left" size={22} onPress={() => navigation.goBack()} />
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              height: 40,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: theme.colors.outlineVariant,
              paddingHorizontal: 8,
              marginRight: 8,
            }}
          >
            <TextInput
              placeholder="Search…"
              value={query}
              onChangeText={setQuery}
              autoFocus
              mode="flat"
              dense
              underlineColor="transparent"
              activeUnderlineColor="transparent"
              style={{ flex: 1, height: 40, backgroundColor: 'transparent', fontSize: 15 }}
            />
            {query ? <IconButton icon="close" size={18} onPress={() => setQuery('')} /> : null}
          </View>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
          {categories.map((c) => (
            <CafeFinanceFilterChip
              key={c}
              label={c === 'all' ? 'All' : c.charAt(0).toUpperCase() + c.slice(1)}
              selected={category === c}
              onPress={() => setCategory(c)}
            />
          ))}
        </View>

        {loading ? (
          <View style={{ padding: 24, alignItems: 'center' }}>
            <ActivityIndicator />
            <Text style={{ marginTop: 12, color: theme.colors.onSurfaceVariant }}>Searching…</Text>
          </View>
        ) : null}

        {error ? (
          <View style={{ padding: 24, alignItems: 'center' }}>
            <Text style={{ fontWeight: '700', marginBottom: 8 }}>Unable to search</Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, marginBottom: 16 }}>Please try again.</Text>
            <Pressable onPress={() => void search()} style={{ paddingHorizontal: 16, paddingVertical: 10, backgroundColor: theme.colors.primary, borderRadius: 8 }}>
              <Text style={{ color: theme.colors.onPrimary, fontWeight: '700' }}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        {!loading && !error && query.trim() && filtered.length === 0 ? (
          <View style={{ padding: 24, alignItems: 'center' }}>
            <Icon source="magnify" size={40} color={theme.colors.outline} />
            <Text style={{ fontWeight: '800', marginTop: 12, fontSize: 16 }}>No results found</Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: 6 }}>
              Try a different keyword or check the spelling.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16, justifyContent: 'center' }}>
              {suggestions.map((s) => (
                <CafeFinanceFilterChip key={s} label={s} selected={false} onPress={() => setQuery(s)} />
              ))}
            </View>
          </View>
        ) : null}

        {!loading && !error ? (
          <FlatList
            data={filtered}
            keyExtractor={(g) => g.id}
            contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
            renderItem={({ item: group }) => (
              <View style={{ marginTop: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.colors.onSurfaceVariant }}>{group.title.toUpperCase()}</Text>
                </View>
                <View style={{ marginHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.outlineVariant, overflow: 'hidden' }}>
                  {group.items.map((row, idx) => (
                    <Pressable
                      key={row.id}
                      onPress={() => openResult(row.route, row.params)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        padding: 10,
                        gap: 10,
                        borderBottomWidth: idx < group.items.length - 1 ? 1 : 0,
                        borderBottomColor: theme.colors.outlineVariant,
                      }}
                    >
                      {row.imageUrl ? (
                        <Image source={{ uri: resolvePublicUrl(row.imageUrl) }} style={{ width: 40, height: 40, borderRadius: 8 }} />
                      ) : row.icon ? (
                        <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' }}>
                          <Icon source={row.icon} size={20} />
                        </View>
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={{ fontWeight: '700', fontSize: 14 }}>{row.title}</Text>
                        {row.subtitle ? (
                          <Text numberOfLines={1} style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}>{row.subtitle}</Text>
                        ) : null}
                      </View>
                      {row.value ? <Text style={{ fontWeight: '800', fontSize: 14 }}>{row.value}</Text> : null}
                      {row.route ? <Icon source="chevron-right" size={18} color={theme.colors.outline} /> : null}
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          />
        ) : null}
      </View>
    </CafeRouteGuard>
  );
}
