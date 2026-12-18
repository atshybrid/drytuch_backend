import React, { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ActivityIndicator,
  Button,
  IconButton,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { RefreshControl } from '../../../components/ui/AppScreen';
import { EmptyState, LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';
import { CafeMenuCategoryRow, CafeMenuItemRow, parseMenuManage } from './cafe-menu-types';
import { CafeMenuCatalogRow } from '../../../components/cafe/CafeMenuCatalogRow';
import { CafeMenuCategoryListRow } from '../../../components/cafe/CafeMenuCategoryListRow';
import { CafeMenuCatalogFilterSheet } from '../../../components/cafe/CafeMenuCatalogFilterSheet';
import { useAuth } from '../../../lib/auth-context';
import { cafeCanMenuCatalogAdmin, cafeCanMenuItemCreate } from '../../../lib/cafe-permissions';

type ScreenMode = 'items' | 'categories';
type StatusFilter = 'all' | 'active' | 'inactive';

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 8,
        backgroundColor: selected ? theme.colors.primaryContainer : 'transparent',
        borderWidth: selected ? 0 : 1,
        borderColor: theme.colors.outlineVariant,
      }}
    >
      <Text
        style={{
          fontSize: 13,
          fontWeight: selected ? '700' : '600',
          color: selected ? theme.colors.onPrimaryContainer : theme.colors.onSurfaceVariant,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function CafeMenuAdminScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const isOwner = cafeCanMenuCatalogAdmin(user);
  const canCreateItem = cafeCanMenuItemCreate(user);
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ScreenMode>('items');
  const [categories, setCategories] = useState<CafeMenuCategoryRow[]>([]);
  const [items, setItems] = useState<CafeMenuItemRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [vegOnly, setVegOnly] = useState(false);
  const [categoryFilterId, setCategoryFilterId] = useState<string | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await cafeApi.menuManage();
      const parsed = parseMenuManage(unwrapData(res.data));
      setCategories(parsed.categories);
      setItems(parsed.items);
    } catch {
      setError('Could not load menu. Check connection and permissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (categoryFilterId && it.categoryId !== categoryFilterId) return false;
      if (statusFilter === 'active' && !it.isActive) return false;
      if (statusFilter === 'inactive' && it.isActive) return false;
      if (vegOnly && !it.isVeg) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.categoryName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, search, statusFilter, vegOnly, categoryFilterId]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, search]);

  const catalogStats = useMemo(() => {
    const hidden = items.filter((i) => !i.isActive).length;
    const active = items.length - hidden;
    return { total: items.length, active, hidden };
  }, [items]);

  async function toggleItemActive(row: CafeMenuItemRow) {
    if (!isOwner) return;
    await cafeApi.updateMenuItem(row.id, { isActive: !row.isActive });
    await load();
  }

  async function moveCategory(row: CafeMenuCategoryRow, direction: 'up' | 'down') {
    if (!isOwner) return;
    const idx = categories.findIndex((c) => c.id === row.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= categories.length) return;
    const other = categories[swapIdx];
    await Promise.all([
      cafeApi.updateMenuCategory(row.id, { sortOrder: other.sortOrder }),
      cafeApi.updateMenuCategory(other.id, { sortOrder: row.sortOrder }),
    ]);
    await load();
  }

  function confirmDeleteCategory(row: CafeMenuCategoryRow) {
    if (!isOwner) return;
    Alert.alert(
      'Delete category?',
      `"${row.name}" and its items will be removed from the menu.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void cafeApi.deleteMenuCategory(row.id).then(() => load());
          },
        },
      ],
    );
  }

  const showItems = mode === 'items' || !isOwner;
  const filtersActive = vegOnly;

  function onBack() {
    if (mode === 'categories' && isOwner) {
      setMode('items');
      return;
    }
    navigation.goBack();
  }

  function onAddPrimary() {
    if (mode === 'categories' && isOwner) {
      navigation.navigate('CafeMenuCategoryForm', {});
      return;
    }
    if (canCreateItem) {
      navigation.navigate('CafeMenuItemForm', { categoryId: categoryFilterId ?? undefined });
    }
  }

  const showAdd =
    (showItems && canCreateItem) || (mode === 'categories' && isOwner);

  const headerTitle = mode === 'categories' ? 'Categories' : 'Menu catalog';
  const headerMeta =
    mode === 'categories'
      ? `${filteredCategories.length} categories`
      : isOwner
        ? `${catalogStats.total} dishes · ${catalogStats.active} live`
        : `View only · ${catalogStats.total} dishes · ${catalogStats.active} live`;

  const stickyControls = showItems ? (
    <View style={{ backgroundColor: theme.colors.background, paddingBottom: 8 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          marginHorizontal: 16,
          marginTop: 8,
          marginBottom: 10,
          gap: 8,
        }}
      >
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            height: 40,
            borderRadius: 10,
            backgroundColor: theme.colors.surface,
            borderWidth: 1,
            borderColor: theme.colors.outlineVariant,
            paddingHorizontal: 10,
          }}
        >
          <TextInput
            placeholder="Search dishes…"
            value={search}
            onChangeText={setSearch}
            mode="flat"
            dense
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={{
              flex: 1,
              height: 40,
              fontSize: 15,
              backgroundColor: 'transparent',
              paddingHorizontal: 0,
            }}
            placeholderTextColor={theme.colors.onSurfaceVariant}
          />
        </View>
        <Pressable
          onPress={() => setFilterSheetOpen(true)}
          style={{
            height: 40,
            paddingHorizontal: 14,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: filtersActive ? theme.colors.primary : theme.colors.outlineVariant,
            backgroundColor: filtersActive ? theme.colors.primaryContainer : theme.colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            style={{
              fontSize: 13,
              fontWeight: '700',
              color: filtersActive ? theme.colors.onPrimaryContainer : theme.colors.onSurface,
            }}
          >
            Filter{filtersActive ? ' ·' : ''}
          </Text>
        </Pressable>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          gap: 8,
          marginBottom: 10,
        }}
      >
        <FilterChip label="All" selected={statusFilter === 'all'} onPress={() => setStatusFilter('all')} />
        <FilterChip label="Live" selected={statusFilter === 'active'} onPress={() => setStatusFilter('active')} />
        <FilterChip label="Hidden" selected={statusFilter === 'inactive'} onPress={() => setStatusFilter('inactive')} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 20 }}>
        {[{ id: null, name: 'All' }, ...categories.map((c) => ({ id: c.id, name: c.name }))].map((c) => {
          const selected = categoryFilterId === c.id;
          return (
            <Pressable key={c.id ?? 'all'} onPress={() => setCategoryFilterId(c.id)} hitSlop={4}>
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: selected ? '800' : '500',
                  color: selected ? theme.colors.onSurface : theme.colors.onSurfaceVariant,
                  paddingBottom: 6,
                  borderBottomWidth: selected ? 2 : 0,
                  borderBottomColor: theme.colors.primary,
                }}
              >
                {c.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  ) : (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          height: 40,
          borderRadius: 10,
          backgroundColor: theme.colors.surface,
          borderWidth: 1,
          borderColor: theme.colors.outlineVariant,
          paddingHorizontal: 10,
        }}
      >
        <TextInput
          placeholder="Search categories…"
          value={search}
          onChangeText={setSearch}
          mode="flat"
          dense
          underlineColor="transparent"
          activeUnderlineColor="transparent"
          style={{ flex: 1, height: 40, fontSize: 15, backgroundColor: 'transparent' }}
        />
      </View>
    </View>
  );

  const listSeparator = () => (
    <View style={{ height: 1, backgroundColor: theme.colors.outlineVariant, marginLeft: 16 + 48 + 12 }} />
  );

  if (loading && !categories.length && !items.length && !error) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <View style={{ paddingTop: insets.top, backgroundColor: theme.colors.background }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingRight: 8 }}>
            <IconButton icon="arrow-left" onPress={() => navigation.goBack()} size={22} />
            <Text style={{ fontSize: 17, fontWeight: '800' }}>Menu catalog</Text>
          </View>
        </View>
        <LoadingState message="Loading catalog…" />
      </View>
    );
  }

  const listEmpty = showItems ? (
    <View style={{ paddingVertical: 48, paddingHorizontal: 24 }}>
      <EmptyState message="No dishes match these filters." />
    </View>
  ) : (
    <EmptyState message="No categories yet." />
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View
        style={{
          paddingTop: insets.top,
          paddingBottom: 6,
          paddingHorizontal: 4,
          backgroundColor: theme.colors.background,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.outlineVariant,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
          <IconButton icon="arrow-left" onPress={onBack} size={22} />
          <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
            <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: '800', letterSpacing: -0.3 }}>
              {headerTitle}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '500', color: theme.colors.onSurfaceVariant, marginTop: 1 }}>
              {headerMeta}
            </Text>
          </View>
          {loading ? <ActivityIndicator size={20} style={{ marginRight: 12 }} /> : null}
          {showAdd ? (
            <Pressable
              onPress={onAddPrimary}
              style={{
                marginRight: 12,
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: theme.colors.primary,
              }}
            >
              <Text style={{ color: theme.colors.onPrimary, fontSize: 13, fontWeight: '800' }}>
                {mode === 'categories' ? 'Add' : 'Add dish'}
              </Text>
            </Pressable>
          ) : (
            <View style={{ width: 12 }} />
          )}
        </View>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
          <Text style={{ color: theme.colors.error, marginBottom: 8 }}>{error}</Text>
          <Button mode="contained-tonal" compact onPress={() => void load()}>Retry</Button>
        </View>
      ) : null}

      {stickyControls}

      {showItems ? (
        <FlatList
          data={filteredItems}
          keyExtractor={(r) => r.id}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
          ListEmptyComponent={listEmpty}
          contentContainerStyle={{
            paddingBottom: insets.bottom + 16,
            flexGrow: filteredItems.length ? undefined : 1,
          }}
          ItemSeparatorComponent={listSeparator}
          renderItem={({ item }) => (
            <CafeMenuCatalogRow
              item={item}
              showActions={isOwner}
              onToggleActive={() => void toggleItemActive(item)}
              onPress={isOwner ? () => navigation.navigate('CafeMenuItemForm', { itemId: item.id }) : undefined}
            />
          )}
        />
      ) : (
        <FlatList
          data={filteredCategories}
          keyExtractor={(r) => r.id}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
          ListEmptyComponent={listEmpty}
          contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: theme.colors.outlineVariant, marginLeft: 16 }} />}
          renderItem={({ item, index }) => (
            <CafeMenuCategoryListRow
              category={item}
              canMoveUp={index > 0}
              canMoveDown={index < filteredCategories.length - 1}
              onPress={
                isOwner ? () => navigation.navigate('CafeMenuCategoryForm', { categoryId: item.id }) : undefined
              }
              onMoveUp={isOwner ? () => void moveCategory(item, 'up') : undefined}
              onMoveDown={isOwner ? () => void moveCategory(item, 'down') : undefined}
              onDelete={isOwner ? () => confirmDeleteCategory(item) : undefined}
            />
          )}
        />
      )}

      <CafeMenuCatalogFilterSheet
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        vegOnly={vegOnly}
        onVegOnlyChange={setVegOnly}
        showCategoryAdmin={isOwner}
        onOpenCategoryAdmin={() => {
          setFilterSheetOpen(false);
          setMode('categories');
        }}
      />
    </View>
  );
}
