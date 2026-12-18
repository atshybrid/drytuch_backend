import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Icon, Menu, Searchbar, Snackbar, Text, useTheme } from 'react-native-paper';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { RefreshControl } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../lib/auth-context';
import {
  canManagePassPlans,
  canPassVerifyAtCounter,
  canSellPass,
} from '../../../lib/cafe-pass-access';
import {
  filterPassesByTab,
  parsePassRow,
  searchPasses,
  type CafePassRow,
  type PassFilterTab,
} from '../../../lib/cafe-pass-types';
import { PassCardFromRow } from '../../../components/cafe/passes/PassCard';
import {
  PassEmptyState,
  PassFilterSegments,
  PassPrimaryButton,
  PassSummaryStrip,
} from '../../../components/cafe/passes/PassesUi';

export function CafePassesListScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const sellAllowed = canSellPass(user);
  const plansAllowed = canManagePassPlans(user);
  const verifyAllowed = canPassVerifyAtCounter(user);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<PassFilterTab>('all');
  const [q, setQ] = useState('');
  const [passes, setPasses] = useState<CafePassRow[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await cafeApi.customerPasses(true);
      const data = unwrapData<{ passes?: Array<Record<string, unknown>> }>(res.data);
      setPasses((data.passes ?? []).map(parsePassRow));
    } catch {
      setError('Unable to load passes');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const summary = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    for (const p of passes) {
      if (p.status === 'EXPIRING') expiring += 1;
      else if (p.status === 'EXPIRED' || p.status === 'INACTIVE') expired += 1;
      else if (p.status === 'ACTIVE' || p.status === 'UPCOMING') active += 1;
    }
    return { active, expiring, expired };
  }, [passes]);

  const filtered = useMemo(() => {
    const byTab = filterPassesByTab(passes, filter);
    return searchPasses(byTab, q);
  }, [passes, filter, q]);

  if (loading && !passes.length && !error) return <LoadingState message="Loading passes…" />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top }}>
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
          {navigation.canGoBack() ? (
            <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={{ padding: 4, marginRight: 8 }}>
              <Icon source="arrow-left" size={22} color={theme.colors.onSurface} />
            </Pressable>
          ) : (
            <View style={{ width: 8 }} />
          )}
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20, fontWeight: '800' }}>Passes</Text>
            <Text style={{ fontSize: 12, marginTop: 2, color: theme.colors.onSurfaceVariant }}>
              Monthly meal memberships
            </Text>
          </View>
          <Pressable onPress={() => navigation.navigate('CafePassSearch')} hitSlop={12} style={{ padding: 8 }}>
            <Icon source="magnify" size={22} color={theme.colors.onSurface} />
          </Pressable>
          <Menu
            visible={menuOpen}
            onDismiss={() => setMenuOpen(false)}
            anchor={
              <Pressable onPress={() => setMenuOpen(true)} hitSlop={12} style={{ padding: 8 }}>
                <Icon source="dots-vertical" size={22} color={theme.colors.onSurface} />
              </Pressable>
            }
          >
        {sellAllowed ? (
          <Menu.Item
            onPress={() => {
              setMenuOpen(false);
              navigation.navigate('CafePassSale', undefined);
            }}
            title="Sell pass"
          />
        ) : null}
        {plansAllowed ? (
          <Menu.Item
            onPress={() => {
              setMenuOpen(false);
              navigation.navigate('CafePassPlans');
            }}
            title="Pass plans"
          />
        ) : null}
        {verifyAllowed ? (
          <Menu.Item
            onPress={() => {
              setMenuOpen(false);
              navigation.navigate('CafePassVerify');
            }}
            title="Verify / scan pass"
          />
        ) : null}
          </Menu>
        </View>
      </View>

      <PassSummaryStrip active={summary.active} expiring={summary.expiring} expired={summary.expired} />

      {sellAllowed ? (
        <PassPrimaryButton label="+ Sell pass" onPress={() => navigation.navigate('CafePassSale', undefined)} />
      ) : null}

      <PassFilterSegments value={filter} onChange={setFilter} />

      <Searchbar
        placeholder="Search customer, mobile or pass ID…"
        value={q}
        onChangeText={setQ}
        elevation={0}
        style={{
          marginHorizontal: 16,
          marginBottom: 8,
          backgroundColor: theme.colors.surfaceVariant,
          borderRadius: 12,
          height: 44,
        }}
        inputStyle={{ fontSize: 14, minHeight: 0 }}
      />

      <FlatList
        data={filtered}
        keyExtractor={(p) => p.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24, flexGrow: filtered.length ? 0 : 1 }}
        ListEmptyComponent={
          <PassEmptyState
            title={error ? 'Could not load passes' : 'No passes yet'}
            message={
              error
                ? 'Check your connection and try again.'
                : 'Create a monthly meal pass for your regular customers.'
            }
            actionLabel={error ? 'Retry' : sellAllowed ? '+ Sell pass' : undefined}
            onAction={error ? () => void load() : sellAllowed ? () => navigation.navigate('CafePassSale', undefined) : undefined}
          />
        }
        renderItem={({ item }) => (
          <PassCardFromRow
            row={item}
            onPress={() => navigation.navigate('CafePassDetail', { passId: item.id })}
          />
        )}
      />
      <Snackbar visible={!!error && passes.length > 0} onDismiss={() => setError(null)} duration={3000}>
        {error}
      </Snackbar>
    </View>
  );
}
