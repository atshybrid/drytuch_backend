import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { MaterialIcon } from '../../components/material-icon';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Button, IconButton, Modal, Portal, Searchbar, Snackbar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../lib/api';
import { ApiError } from '@gumasta/mobile-api';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { CafeCounterOpenPanel } from '../../components/cafe/CafeCounterOpenPanel';
import { CafeCounterPriorShiftBlock } from '../../components/cafe/CafeCounterPriorShiftBlock';
import { CafeBillPaymentSheet } from '../../components/cafe/CafeBillPaymentSheet';
import { CafeBillShiftRedirect } from '../../components/cafe/CafeBillShiftRedirect';
import { fetchCafeBillingStatusForApp } from '../../lib/cafe-fetch-counter-desk';
import { useCafeCounterGate } from '../../lib/cafe-counter-gate-context';
import { cafeHasDedicatedShiftTab } from '../../lib/cafe-nav-config';
import { useAuth } from '../../lib/auth-context';
import { useCafeCheckoutPrint } from '../../hooks/use-cafe-checkout-print';
import type { CafeStackParamList, CafeTabParamList } from '../../navigation/types';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  useCafeVoiceBilling,
  type CafeVoiceBillingStatus,
} from '../../hooks/use-cafe-voice-billing';

const CAFE_GREEN = '#0d7a4a';
const CAFE_GREEN_LIGHT = '#e8f5ee';

function statusLabel(status: CafeVoiceBillingStatus): string {
  switch (status) {
    case 'listening':
      return 'Listening…';
    case 'processing':
      return 'Processing…';
    case 'paused':
      return 'Paused';
    case 'starting':
      return 'Starting…';
    case 'review':
    case 'stopped':
      return 'Review order';
    case 'checkout':
      return 'Creating order…';
    case 'payment':
      return 'Payment pending';
    case 'success':
      return 'Sale complete';
    default:
      return 'Tap to start billing';
  }
}

export function CafeVoiceBillingScreen() {
  return <CafeVoiceBillingScreenInner />;
}

function CafeVoiceBillingScreenInner() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const tabNav = useNavigation<BottomTabNavigationProp<CafeTabParamList>>();
  const stackNav = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const { printCustomerBill, printKitchenKots } = useCafeCheckoutPrint();
  const {
    refresh: refreshCounterGate,
    needsPriorSettlement,
    shiftBusinessDate,
    awaitingManagerApproval,
    primaryBlocker,
  } = useCafeCounterGate();
  const voice = useCafeVoiceBilling();
  const [addOpen, setAddOpen] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [searchHits, setSearchHits] = useState<
    Array<{ menuItemId: string; name: string; price: number }>
  >([]);
  const [counterStatus, setCounterStatus] = useState('NOT_OPENED');
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const counterOpen = counterStatus === 'OPEN';
  const dedicatedShiftTab = cafeHasDedicatedShiftTab(user);

  const refreshCounter = useCallback(async () => {
    await refreshCounterGate();
    setCounterStatus(await fetchCafeBillingStatusForApp());
  }, [refreshCounterGate]);

  useFocusEffect(
    useCallback(() => {
      void refreshCounter();
    }, [refreshCounter]),
  );

  useEffect(() => {
    void cafeApi.settings().then((res) => {
      const st = unwrapData<{ settings?: Record<string, unknown> }>(res.data);
      setSettings(st.settings ?? {});
    });
  }, []);

  const listening = voice.status === 'listening';
  const review =
    voice.status === 'review' ||
    voice.status === 'stopped' ||
    voice.status === 'checkout';
  const paymentPhase = voice.status === 'payment';
  const successPhase = voice.status === 'success';
  const showVoiceControls = !review && !paymentPhase && !successPhase;

  const displayTotal = voice.finalizedOrder?.total ?? voice.total;
  const itemCount = voice.paymentCartLines.reduce((n, l) => n + l.quantity, 0);

  const onCheckout = useCallback(async () => {
    if (!counterOpen) {
      Alert.alert('Counter closed', 'Open the billing counter before checkout.');
      return;
    }
    if (!voice.lines.length) {
      setSnack('Add at least one item');
      return;
    }
    try {
      await voice.runCheckoutFinalize();
      setPaymentOpen(true);
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? e.message
          : e instanceof Error
            ? e.message
            : 'Could not create order';
      Alert.alert('Unable to create order', msg);
    }
  }, [counterOpen, voice]);

  const onContinuePayment = useCallback(async () => {
    if (!counterOpen) {
      Alert.alert('Counter closed', 'Open the billing counter to collect payment.');
      return;
    }
    try {
      if (!voice.finalizedOrder?.orderNo) {
        await voice.runCheckoutFinalize();
      }
      setPaymentOpen(true);
    } catch (e) {
      Alert.alert(
        'Order',
        e instanceof Error ? e.message : 'Could not load order for payment',
      );
    }
  }, [counterOpen, voice]);

  const onConfirmBill = useCallback(async () => {
    try {
      const settled = await voice.runSettlePayment();
      const bill = settled.bill;
      if (!bill) return;
      const tokenNo =
        settled.tokenNo ?? voice.finalizedOrder?.tokenNo ?? null;
      const kots = (voice.finalizedOrder?.kots ?? []) as Array<Record<string, unknown>>;
      const billResult = await printCustomerBill({
        settings,
        settleBill: bill,
        payMethod: voice.payMethod,
        tokenNo,
        cart: voice.paymentCartLines,
        kots,
      });
      setPaymentOpen(false);
      const billLine = billResult.ok
        ? 'Customer bill printed.'
        : billResult.skipped
          ? 'Bill saved (printer disabled).'
          : `Bill not printed: ${billResult.error ?? 'unknown error'}`;
      Alert.alert(
        'Sale complete',
        `Token ${tokenNo ?? '—'}\n${formatInr(Number(bill.total ?? displayTotal))}\n${billLine}\n\nPrint kitchen KOT?`,
        [
          { text: 'Done', style: 'cancel' },
          {
            text: 'Print KOT',
            onPress: () => {
              void printKitchenKots({ settings, tokenNo, kots });
            },
          },
        ],
      );
    } catch (e) {
      Alert.alert(
        'Payment failed',
        e instanceof Error ? e.message : 'Try again — order is saved, payment pending.',
      );
    }
  }, [displayTotal, printCustomerBill, printKitchenKots, settings, voice]);

  const runSearch = useCallback(async (q: string) => {
    setSearchQ(q);
    if (q.trim().length < 2) {
      setSearchHits([]);
      return;
    }
    try {
      const res = await cafeApi.voiceCatalogSearch(q.trim());
      const data = unwrapData<{
        candidates?: Array<{ menuItemId: string; name: string; price: number }>;
      }>(res.data);
      setSearchHits(
        (data.candidates ?? []).map((c) => ({
          menuItemId: c.menuItemId,
          name: c.name,
          price: c.price,
        })),
      );
    } catch {
      setSearchHits([]);
    }
  }, []);

  const headerRight = useMemo(
    () => (
      <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
        <Text style={styles.headerLink}>Touch bill</Text>
      </Pressable>
    ),
    [navigation],
  );

  if (!counterOpen && !paymentPhase && !successPhase) {
    if (dedicatedShiftTab) {
      return (
        <CafeBillShiftRedirect
          status={counterStatus}
          onOpenShiftTab={() => tabNav.navigate('CafeShift')}
        />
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
        }}
      />
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.brand}>Gumasta</Text>
          <Text style={styles.screenTitle}>Hotel billing</Text>
        </View>
        {headerRight}
      </View>

      <View style={styles.statusBar}>
        <View style={[styles.statusDot, listening && styles.statusDotOn]} />
        <Text style={styles.statusText}>{statusLabel(voice.status)}</Text>
        <Text style={styles.langHint}>తెలుగు + English</Text>
      </View>

      {voice.latestUserText ? (
        <Text style={styles.latestTranscript} numberOfLines={2}>
          “{voice.latestUserText}”
        </Text>
      ) : null}

      <ScrollView style={styles.cartScroll} contentContainerStyle={styles.cartContent}>
        {voice.lines.length === 0 ? (
          <Text style={styles.emptyCart}>Cart is empty — speak an item.</Text>
        ) : (
          voice.lines.map((line) => (
            <View key={line.menuItemId} style={styles.lineRow}>
              <View style={styles.lineMain}>
                <Text style={styles.lineName}>{line.itemName}</Text>
                {showVoiceControls ? (
                  <View style={styles.qtyRow}>
                    <IconButton
                      icon="minus"
                      size={18}
                      onPress={() => voice.adjustQuantity(line.menuItemId, line.quantity - 1)}
                    />
                    <Text style={styles.qty}>{line.quantity}</Text>
                    <IconButton
                      icon="plus"
                      size={18}
                      onPress={() => voice.adjustQuantity(line.menuItemId, line.quantity + 1)}
                    />
                  </View>
                ) : (
                  <Text style={styles.qty}>{line.quantity}</Text>
                )}
              </View>
              <Text style={styles.lineAmt}>{formatInr(line.lineTotal)}</Text>
              {showVoiceControls ? (
                <IconButton
                  icon="delete-outline"
                  size={20}
                  onPress={() => voice.removeLine(line.menuItemId)}
                />
              ) : null}
            </View>
          ))
        )}

        <View style={styles.totals}>
          <View style={styles.totalRow}>
            <Text>Subtotal</Text>
            <Text>{formatInr(voice.subtotal)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text>Tax</Text>
            <Text>{formatInr(voice.tax)}</Text>
          </View>
          <View style={styles.totalRowBold}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalLabel}>{formatInr(voice.total)}</Text>
          </View>
        </View>
      </ScrollView>

      {voice.candidates.length > 0 ? (
        <View style={styles.disambig}>
          <Text style={styles.disambigTitle}>Which one?</Text>
          {voice.candidates.map((c) => (
            <Button
              key={c.menuItemId}
              mode="outlined"
              style={styles.disambigBtn}
              onPress={() => voice.pickCandidate(c.menuItemId, c.name)}
            >
              {c.name}
            </Button>
          ))}
        </View>
      ) : null}

      <View style={styles.transcriptBox}>
        {voice.transcript.slice(-4).map((t) => (
          <Text
            key={t.id}
            style={t.role === 'user' ? styles.transcriptUser : styles.transcriptAsst}
            numberOfLines={2}
          >
            {t.role === 'user' ? `🎙 ${t.text}` : t.text}
          </Text>
        ))}
      </View>

      {voice.error ? <Text style={styles.error}>{voice.error}</Text> : null}

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 8 }]}>
        {showVoiceControls ? (
          <>
            <View style={styles.bottomRow}>
              <Button mode="text" onPress={voice.undoLast}>Undo</Button>
              <Button mode="text" onPress={() => setAddOpen(true)}>Add item</Button>
              {voice.status === 'paused' ? (
                <Button mode="text" onPress={voice.resumeBilling}>Resume</Button>
              ) : (
                <Button mode="text" onPress={voice.pauseBilling}>Pause</Button>
              )}
              <Button mode="text" onPress={voice.stopBilling}>Stop</Button>
            </View>
            <Pressable
              style={[styles.micBtn, listening && styles.micBtnOn]}
              onPress={() => {
                if (voice.status === 'idle') void voice.startBilling();
                else if (voice.status === 'paused') voice.resumeBilling();
              }}
            >
              <MaterialIcon name="microphone" size={36} color="#fff" />
              <Text style={styles.micLabel}>
                {voice.status === 'idle' ? 'Start billing' : 'Tap to speak'}
              </Text>
            </Pressable>
          </>
        ) : successPhase ? (
          <View style={styles.reviewActions}>
            <Text style={styles.reviewTitle}>Sale complete</Text>
            <Button
              mode="contained"
              buttonColor={CAFE_GREEN}
              onPress={() => navigation.goBack()}
            >
              Done
            </Button>
          </View>
        ) : paymentPhase ? (
          <View style={styles.reviewActions}>
            <Text style={styles.reviewTitle}>Order created</Text>
            <Text style={styles.reviewHint}>Payment pending — collect payment to finish.</Text>
            <Button
              mode="contained"
              buttonColor={CAFE_GREEN}
              loading={voice.checkoutBusy}
              onPress={() => void onContinuePayment()}
            >
              Continue payment
            </Button>
          </View>
        ) : (
          <View style={styles.reviewActions}>
            <Text style={styles.reviewTitle}>Review & checkout</Text>
            <Text style={styles.reviewHint}>Token order · prices confirmed at checkout</Text>
            <Button
              mode="contained"
              buttonColor={CAFE_GREEN}
              loading={voice.checkoutBusy}
              disabled={!voice.lines.length}
              onPress={() => void onCheckout()}
            >
              Checkout
            </Button>
            <Button mode="outlined" onPress={() => void voice.startBilling()}>
              Add more items
            </Button>
          </View>
        )}
      </View>

      <CafeBillPaymentSheet
        visible={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        cart={voice.paymentCartLines}
        total={displayTotal}
        itemCount={itemCount}
        payMethod={voice.payMethod}
        onPayMethod={voice.setPayMethod}
        onPass={() => setSnack('Pass checkout is not available for voice billing yet')}
        onChangeQty={() => undefined}
        onConfirmBill={() => void onConfirmBill()}
        saving={voice.checkoutBusy}
      />

      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={3000}>
        {snack}
      </Snackbar>

      <Portal>
        <Modal visible={addOpen} onDismiss={() => setAddOpen(false)} contentContainerStyle={styles.modal}>
          <Text variant="titleMedium">Add item</Text>
          <Searchbar placeholder="Search menu" value={searchQ} onChangeText={runSearch} />
          <FlatList
            data={searchHits}
            keyExtractor={(i) => i.menuItemId}
            style={{ maxHeight: 320 }}
            renderItem={({ item }) => (
              <Pressable
                style={styles.searchHit}
                onPress={() => {
                  voice.addMenuItem(item.menuItemId, 1);
                  setAddOpen(false);
                }}
              >
                <Text>{item.name}</Text>
                <Text>{formatInr(item.price)}</Text>
              </Pressable>
            )}
          />
        </Modal>
      </Portal>

      {voice.micDenied ? (
        <View style={styles.permBanner}>
          <Text>Microphone permission required</Text>
          <Button onPress={() => void voice.ensureMic()}>Allow microphone</Button>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  brand: { fontSize: 12, color: '#666', fontWeight: '600' },
  screenTitle: { fontSize: 20, fontWeight: '800' },
  headerLink: { color: CAFE_GREEN, fontWeight: '600' },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 10,
    backgroundColor: CAFE_GREEN_LIGHT,
    borderRadius: 10,
  },
  statusDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#bbb' },
  statusDotOn: { backgroundColor: CAFE_GREEN },
  statusText: { fontWeight: '700', flex: 1 },
  langHint: { fontSize: 12, color: '#555' },
  latestTranscript: { marginHorizontal: 16, marginTop: 8, fontStyle: 'italic', color: '#333' },
  cartScroll: { flex: 1, marginTop: 8 },
  cartContent: { paddingHorizontal: 16, paddingBottom: 16 },
  emptyCart: { color: '#888', marginVertical: 24, textAlign: 'center' },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#e0e0e0',
    paddingVertical: 8,
  },
  lineMain: { flex: 1 },
  lineName: { fontWeight: '600', fontSize: 16 },
  qtyRow: { flexDirection: 'row', alignItems: 'center' },
  qty: { minWidth: 24, textAlign: 'center' },
  lineAmt: { fontWeight: '600', marginRight: 4 },
  totals: { marginTop: 16, borderTopWidth: 1, borderColor: '#ddd', paddingTop: 12 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  totalRowBold: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  totalLabel: { fontWeight: '800', fontSize: 18 },
  disambig: { paddingHorizontal: 16, paddingBottom: 8 },
  disambigTitle: { fontWeight: '700', marginBottom: 6 },
  disambigBtn: { marginBottom: 6 },
  transcriptBox: { paddingHorizontal: 16, minHeight: 48 },
  transcriptUser: { fontSize: 13, color: '#333' },
  transcriptAsst: { fontSize: 13, color: CAFE_GREEN, marginBottom: 4 },
  error: { color: '#c62828', paddingHorizontal: 16 },
  bottom: { borderTopWidth: 1, borderColor: '#eee', paddingTop: 8, paddingHorizontal: 12 },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  micBtn: {
    marginTop: 8,
    backgroundColor: '#2563eb',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  micBtnOn: { backgroundColor: '#1d4ed8' },
  micLabel: { color: '#fff', fontWeight: '700', marginTop: 4 },
  reviewActions: { gap: 8, paddingVertical: 8 },
  reviewTitle: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  reviewHint: { textAlign: 'center', color: '#555', marginBottom: 4 },
  modal: { margin: 24, backgroundColor: '#fff', padding: 16, borderRadius: 12 },
  searchHit: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#eee',
  },
  permBanner: {
    position: 'absolute',
    bottom: 120,
    left: 16,
    right: 16,
    backgroundColor: '#fff3cd',
    padding: 12,
    borderRadius: 8,
  },
});
