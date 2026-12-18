import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, View } from 'react-native';
import { MaterialIcon, type MaterialIconName } from '../../components/material-icon';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Button,
  Card,
  Chip,
  IconButton,
  Searchbar,
  Snackbar,
  Text,
} from 'react-native-paper';
import { ApiError } from '@gumasta/mobile-api';
import { cafeApi } from '../../lib/api';
import { type CafeCartLine } from '../../lib/cafe-print';
import { formatInr } from '../../lib/format';
import { resolvePublicUrl } from '../../lib/media-url';
import { unwrapData } from '../../lib/unwrap';
import { useCafeCheckoutPrint } from '../../hooks/use-cafe-checkout-print';
import { usePrinter } from '../../lib/printer-context';
import { LoadingState } from '../../components/ui';
import { CafeStackParamList, CafeTabParamList } from '../../navigation/types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth-context';
import {
  cafeCanBilling,
  cafeCanOperateCounterCash,
} from '../../lib/cafe-permissions';
import { CafeCounterHeader } from '../../components/cafe/CafeCounterHeader';
import { CafeCounterOpenPanel } from '../../components/cafe/CafeCounterOpenPanel';
import { CafeCounterPriorShiftBlock } from '../../components/cafe/CafeCounterPriorShiftBlock';
import { fetchCafeBillingStatusForApp } from '../../lib/cafe-fetch-counter-desk';
import { useCafeCounterGate } from '../../lib/cafe-counter-gate-context';
import {
  CafeBillCheckoutBar,
  CAFE_CHECKOUT_BAR_COMPACT,
  CAFE_CHECKOUT_BAR_HEIGHT,
} from '../../components/cafe/CafeBillCheckoutBar';
import { CafeBillPaymentSheet } from '../../components/cafe/CafeBillPaymentSheet';
import { CafeCapabilityGuard } from '../../components/cafe/CafeRouteGuard';
import { cafeHasDedicatedShiftTab } from '../../lib/cafe-nav-config';
import { CafeBillShiftRedirect } from '../../components/cafe/CafeBillShiftRedirect';
import { navigateFromCafeTab } from '../../navigation/cafe-stack-nav';

type PayMode = 'CASH' | 'UPI';

type MenuItem = {
  id: string;
  name: string;
  price: number;
  isVeg: boolean;
  categoryId: string;
  imageUrl?: string;
  passEligible: boolean;
  isActive: boolean;
};

export function CafeSalesScreen() {
  return (
    <CafeCapabilityGuard capability="tab.bill">
      <CafeSalesScreenInner />
    </CafeCapabilityGuard>
  );
}

function CafeSalesScreenInner() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const tabNav = useNavigation<BottomTabNavigationProp<CafeTabParamList>>();
  const stackNav = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { printCustomerBill, printKitchenKots } = useCafeCheckoutPrint();
  const { config, nativeAvailable } = usePrinter();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [categoryId, setCategoryId] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const checkoutCompact = searchFocused || search.trim().length > 0;
  const [cart, setCart] = useState<CafeCartLine[]>([]);
  const [payMethod, setPayMethod] = useState<PayMode>('CASH');
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const [counterStatus, setCounterStatus] = useState('NOT_OPENED');
  const counterOpen = counterStatus === 'OPEN';
  const [runningQty, setRunningQty] = useState<Record<string, number>>({});
  const [paymentOpen, setPaymentOpen] = useState(false);

  const refreshRunning = useCallback(async () => {
    try {
      const res = await cafeApi.runningMenu();
      const data = unwrapData<{ items?: Array<{ menuItemId: string; qtyToday: number }> }>(res.data);
      const map: Record<string, number> = {};
      for (const row of data.items ?? []) {
        map[row.menuItemId] = Number(row.qtyToday ?? 0);
      }
      setRunningQty(map);
    } catch {
      setRunningQty({});
    }
  }, []);

  const canCashOps = cafeCanOperateCounterCash(user);
  const {
    refresh: refreshCounterGate,
    needsPriorSettlement,
    shiftBusinessDate,
    awaitingManagerApproval,
    primaryBlocker,
  } = useCafeCounterGate();

  const refreshCounter = useCallback(async () => {
    await refreshCounterGate();
    setCounterStatus(await fetchCafeBillingStatusForApp());
  }, [refreshCounterGate]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [menuRes, settingsRes] = await Promise.all([
        cafeApi.menuBilling(),
        cafeApi.settings(),
      ]);
      await refreshCounterGate();
      setCounterStatus(await fetchCafeBillingStatusForApp());
      const menu = unwrapData<{
        categories?: Array<{
          id: string;
          name: string;
          items?: Array<Record<string, unknown>>;
        }>;
      }>(menuRes.data);
      setCategories((menu.categories ?? []).map((c) => ({ id: c.id, name: c.name })));
      const flat: MenuItem[] = [];
      for (const c of menu.categories ?? []) {
        for (const raw of c.items ?? []) {
          flat.push({
            id: String(raw.id),
            name: String(raw.name ?? ''),
            price: Number(raw.price ?? 0),
            isVeg: Boolean(raw.isVeg ?? true),
            categoryId: c.id,
            imageUrl: resolvePublicUrl(
              raw.imageUrl != null ? String(raw.imageUrl) : undefined,
            ),
            passEligible: raw.passEligible !== false,
            isActive: raw.isActive !== false,
          });
        }
      }
      setItems(flat);
      const st = unwrapData<{ settings?: Record<string, unknown> }>(settingsRes.data);
      setSettings(st.settings ?? {});
    } catch (e) {
      Alert.alert('Menu', e instanceof Error ? e.message : 'Could not load menu');
    } finally {
      setLoading(false);
    }
  }, [refreshCounterGate]);

  React.useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void refreshCounter();
      void refreshRunning();
    }, [refreshCounter, refreshRunning]),
  );

  const dedicatedShiftTab = cafeHasDedicatedShiftTab(user);

  const goCounterShift = useCallback(() => {
    if (!canCashOps) return;
    if (dedicatedShiftTab) {
      tabNav.navigate('CafeShift');
      return;
    }
    stackNav.navigate('CafeCashHandover', { simple: true });
  }, [stackNav, tabNav, canCashOps, dedicatedShiftTab]);

  useLayoutEffect(() => {
    if (dedicatedShiftTab) {
      tabNav.setOptions({ headerLeft: undefined, headerRight: undefined });
      return;
    }
    tabNav.setOptions({
      headerLeft: () => (
        <CafeCounterHeader
          status={counterStatus}
          onOpen={goCounterShift}
          onClose={goCounterShift}
          canOperateCash={canCashOps}
        />
      ),
      headerRight: () => (
        <IconButton
          icon="microphone"
          accessibilityLabel="Voice billing"
          onPress={() => navigateFromCafeTab(tabNav, 'CafeVoiceBilling')}
        />
      ),
    });
  }, [counterStatus, tabNav, goCounterShift, canCashOps, dedicatedShiftTab]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((it) => {
      if (categoryId !== 'ALL' && it.categoryId !== categoryId) return false;
      if (!q) return true;
      return it.name.toLowerCase().includes(q);
    });
    return list.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const qa = runningQty[a.id] ?? 0;
      const qb = runningQty[b.id] ?? 0;
      if (qb !== qa) return qb - qa;
      return a.name.localeCompare(b.name);
    });
  }, [items, categoryId, search, runningQty]);

  const quickPicks = useMemo(
    () =>
      items
        .filter((it) => (runningQty[it.id] ?? 0) > 0)
        .sort((a, b) => (runningQty[b.id] ?? 0) - (runningQty[a.id] ?? 0))
        .slice(0, 8),
    [items, runningQty],
  );

  const showQuickPicks =
    !search.trim() && categoryId === 'ALL' && quickPicks.length > 0 && !checkoutCompact;

  const total = useMemo(() => cart.reduce((s, l) => s + l.price * l.quantity, 0), [cart]);
  const itemCount = useMemo(() => cart.reduce((s, l) => s + l.quantity, 0), [cart]);

  const setItemAvailability = async (it: MenuItem, available: boolean) => {
    try {
      await cafeApi.setMenuItemAvailability(it.id, available);
      setItems((prev) =>
        prev.map((row) => (row.id === it.id ? { ...row, isActive: available } : row)),
      );
      setSnack(available ? `${it.name} — available` : `${it.name} — sold out`);
    } catch (e) {
      Alert.alert(
        'Menu',
        e instanceof Error ? e.message : 'Could not update availability',
      );
    }
  };

  const onItemLongPress = (it: MenuItem) => {
    Alert.alert(it.name, 'Counter availability', [
      {
        text: 'Mark sold out',
        onPress: () => void setItemAvailability(it, false),
      },
      {
        text: 'Mark available',
        onPress: () => void setItemAvailability(it, true),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const addItem = (it: MenuItem) => {
    if (!it.isActive) {
      setSnack(`${it.name} is sold out — long press to enable`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.menuItemId === it.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { menuItemId: it.id, name: it.name, price: it.price, quantity: 1 }];
    });
  };

  const changeQty = (menuItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) =>
          l.menuItemId === menuItemId ? { ...l, quantity: l.quantity + delta } : l,
        )
        .filter((l) => l.quantity > 0),
    );
  };

  function openPassCheckout() {
    if (!cart.length) {
      setSnack('Add pass-eligible items first');
      return;
    }
    stackNav.getParent()?.navigate('CafePassCheckout', { cart: [...cart], settings });
  }

  const onPay = async () => {
    if (!cart.length) {
      setSnack('Add at least one item');
      return;
    }
    setSaving(true);
    try {
      const createRes = await cafeApi.createOrder({
        orderType: 'TOKEN',
        lines: cart.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity })),
      });
      const created = unwrapData<{
        order?: Record<string, unknown>;
        kots?: Array<Record<string, unknown>>;
        tokenNo?: string | null;
      }>(createRes.data);
      const orderId = String(created.order?.id ?? '');
      if (!orderId) throw new Error('Order not created');

      let kots = created.kots ?? [];
      if (!kots.length) {
        const kotRes = await cafeApi.sendKot(orderId);
        const kotData = unwrapData<{ kots?: Array<Record<string, unknown>> }>(kotRes.data);
        kots = kotData.kots ?? [];
      }

      const settleRes = await cafeApi.settle(orderId, { method: payMethod });
      const settled = unwrapData<{
        bill?: Record<string, unknown>;
        tokenNo?: string | null;
      }>(settleRes.data);
      if (!settled.bill) throw new Error('Bill not generated');

      const tokenNo = settled.tokenNo ?? created.tokenNo ?? null;
      const saleTotal = formatInr(Number(settled.bill.total ?? total));
      const cartSnapshot = [...cart];

      const billResult = await printCustomerBill({
        settings,
        settleBill: settled.bill,
        payMethod,
        tokenNo,
        cart: cartSnapshot,
        kots,
      });

      setCart([]);
      setPaymentOpen(false);
      void refreshRunning();

      const billLine = billResult.ok
        ? 'Customer bill printed.'
        : billResult.skipped
          ? 'Bill saved (printer disabled).'
          : `Bill not printed: ${billResult.error ?? 'unknown error'}`;

      const kotPayload = { settings, tokenNo, kots };

      Alert.alert(
        'Sale complete',
        `Token ${tokenNo ?? '—'}\n${saleTotal}\n${billLine}\n\nPrint kitchen KOT?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Print KOT',
            onPress: () => {
              void (async () => {
                const kotResult = await printKitchenKots(kotPayload);
                if (!kotResult.ok && !kotResult.skipped && kotResult.error) {
                  Alert.alert('KOT print', kotResult.error);
                }
              })();
            },
          },
        ],
      );
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? `${e.message}${e.status === 403 ? ' — missing cafe.billing permission' : ''}`
          : e instanceof Error
            ? e.message
            : 'Try again';
      Alert.alert('Checkout failed', msg);
    } finally {
      setSaving(false);
    }
  };

  const printerReady = nativeAvailable && config.deviceAddress;
  const canBill = cafeCanBilling(user);

  if (loading) return <LoadingState />;

  if (!canBill) {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: 'center' }}>
        <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>Billing not enabled</Text>
        <Text variant="bodyMedium" style={{ opacity: 0.7 }}>
          Your login needs cafe.billing or manager role. Ask admin in Team & roles, then log out and log in again.
        </Text>
      </View>
    );
  }

  if (!counterOpen) {
    if (dedicatedShiftTab) {
      return (
        <CafeBillShiftRedirect status={counterStatus} onOpenShiftTab={() => tabNav.navigate('CafeShift')} />
      );
    }
    if (needsPriorSettlement && !awaitingManagerApproval) {
      return (
        <CafeCounterPriorShiftBlock
          shiftDate={shiftBusinessDate}
          message={primaryBlocker?.message}
          onSettle={() => stackNav.navigate('CafePriorShiftSettlement')}
        />
      );
    }
    return (
      <CafeCounterOpenPanel
        status={counterStatus}
        onDone={() => {
          void refreshCounter();
          void load();
        }}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: '#f8fafc' }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={88}
    >
    <View style={{ flex: 1 }}>
      <FlatList
        data={filtered}
        keyExtractor={(it) => it.id}
        numColumns={2}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        columnWrapperStyle={{ gap: 8, paddingHorizontal: 12 }}
        contentContainerStyle={{
          paddingBottom:
            (checkoutCompact ? CAFE_CHECKOUT_BAR_COMPACT : CAFE_CHECKOUT_BAR_HEIGHT) + insets.bottom + 16,
          gap: 8,
          flexGrow: 1,
        }}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 12, paddingTop: 6, backgroundColor: '#f8fafc' }}>
            <Searchbar
              placeholder="Search menu"
              value={search}
              onChangeText={setSearch}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              style={{ marginBottom: 6, height: 44 }}
              inputStyle={{ minHeight: 0 }}
            />
            <FlatList
              horizontal
              data={[{ id: 'ALL', name: 'All' }, ...categories]}
              keyExtractor={(c) => c.id}
              showsHorizontalScrollIndicator={false}
              style={{ maxHeight: 44, marginBottom: 8 }}
              renderItem={({ item: c }) => (
                <Chip
                  selected={categoryId === c.id}
                  onPress={() => setCategoryId(c.id)}
                  style={{ marginRight: 8 }}
                  compact
                >
                  {c.name}
                </Chip>
              )}
            />
            {!printerReady ? (
              <Chip
                icon="printer-alert"
                onPress={() => stackNav.navigate('PrinterSettings')}
                style={{ alignSelf: 'flex-start', marginBottom: 8 }}
              >
                Set up printer
              </Chip>
            ) : null}
            {showQuickPicks ? (
              <View style={{ marginBottom: 10 }}>
                <Text variant="labelLarge" style={{ fontWeight: '800', marginBottom: 6, opacity: 0.7 }}>
                  Running today
                </Text>
                <FlatList
                  horizontal
                  data={quickPicks}
                  keyExtractor={(it) => `q-${it.id}`}
                  showsHorizontalScrollIndicator={false}
                  renderItem={({ item: it }) => {
                    const sold = runningQty[it.id] ?? 0;
                    return (
                      <Chip
                        mode="outlined"
                        onPress={() => addItem(it)}
                        style={{ marginRight: 8, borderColor: '#fdba74', backgroundColor: '#fff7ed' }}
                        compact
                      >
                        {it.name} ({sold})
                      </Chip>
                    );
                  }}
                />
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item: it }) => {
          const qty = cart.find((l) => l.menuItemId === it.id)?.quantity ?? 0;
          const soldToday = runningQty[it.id] ?? 0;
          return (
            <Card
              mode={qty > 0 ? 'contained' : 'outlined'}
              style={{
                flex: 1,
                overflow: 'hidden',
                opacity: it.isActive ? 1 : 0.55,
              }}
              onPress={() => addItem(it)}
              onLongPress={() => onItemLongPress(it)}
            >
              {it.imageUrl ? (
                <Card.Cover source={{ uri: it.imageUrl }} style={{ height: 96 }} />
              ) : (
                <View
                  style={{
                    height: 96,
                    backgroundColor: '#F5F5F4',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <MaterialIcon
                    name={(it.isVeg ? 'food-apple' : 'food-drumstick') as MaterialIconName}
                    size={36}
                    color="#a8a29e"
                  />
                </View>
              )}
              {!it.isActive ? (
                <View
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: 'rgba(15,23,42,0.45)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 2,
                  }}
                >
                  <Text style={{ color: '#fff', fontWeight: '900', letterSpacing: 1 }}>SOLD OUT</Text>
                </View>
              ) : null}
              {qty > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    backgroundColor: '#B45309',
                    minWidth: 26,
                    height: 26,
                    borderRadius: 13,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 6,
                  }}
                >
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{qty}</Text>
                </View>
              ) : null}
              <Card.Content style={{ paddingVertical: 10, paddingHorizontal: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text variant="labelSmall" style={{ color: it.isVeg ? '#16a34a' : '#dc2626' }}>
                    {it.isVeg ? 'VEG' : 'NON-VEG'}
                  </Text>
                  {soldToday > 0 ? (
                    <Text variant="labelSmall" style={{ color: '#c2410c', fontWeight: '800' }}>
                      {soldToday} today
                    </Text>
                  ) : null}
                </View>
                <Text variant="titleSmall" numberOfLines={2} style={{ fontWeight: '700', marginTop: 2, minHeight: 36 }}>
                  {it.name}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                  <Text variant="titleMedium" style={{ fontWeight: '800' }}>{formatInr(it.price)}</Text>
                  {qty > 0 ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: -8 }}>
                      <IconButton
                        icon="minus-circle-outline"
                        size={22}
                        onPress={() => changeQty(it.id, -1)}
                      />
                      <IconButton icon="plus-circle-outline" size={22} onPress={() => addItem(it)} />
                    </View>
                  ) : null}
                </View>
              </Card.Content>
            </Card>
          );
        }}
      />

      <CafeBillCheckoutBar
        compact={checkoutCompact}
        cart={cart}
        total={total}
        itemCount={itemCount}
        onOpenPayment={() => setPaymentOpen(true)}
      />

      <CafeBillPaymentSheet
        visible={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        cart={cart}
        total={total}
        itemCount={itemCount}
        payMethod={payMethod}
        onPayMethod={setPayMethod}
        onPass={() => {
          setPaymentOpen(false);
          openPassCheckout();
        }}
        onChangeQty={changeQty}
        onConfirmBill={() => void onPay()}
        saving={saving}
      />

      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={3000}>
        {snack}
      </Snackbar>
    </View>
    </KeyboardAvoidingView>
  );
}
