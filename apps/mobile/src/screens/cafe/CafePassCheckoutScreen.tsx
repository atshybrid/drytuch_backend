import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Card, Text, TextInput } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { type CafeCartLine } from '../../lib/cafe-print';
import { formatInr } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { useCafeCheckoutPrint } from '../../hooks/use-cafe-checkout-print';
import { AppScreen } from '../../components/ui/AppScreen';
import { CafeStackParamList } from '../../navigation/types';
import { PassQrScannerModal } from '../../components/cafe/PassQrScannerModal';
import { Alert } from 'react-native';
import { cafeCanPasses } from '../../lib/cafe-permissions';
import { useAuth } from '../../lib/auth-context';

type Route = RouteProp<CafeStackParamList, 'CafePassCheckout'>;

export function CafePassCheckoutScreen() {
  const { params } = useRoute<Route>();
  const cart = params.cart;
  const settings = params.settings ?? {};
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const canSellPass = cafeCanPasses(user);
  const { printCustomerBill, printKitchenKots } = useCafeCheckoutPrint();

  const [mobile, setMobile] = useState('');
  const [passOtp, setPassOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [passInfo, setPassInfo] = useState<{
    passId: string;
    customerName: string;
    planName: string;
    redeemedToday: boolean;
  } | null>(null);
  const [noPassCustomer, setNoPassCustomer] = useState<{ name: string; mobile: string } | null>(null);

  const total = cart.reduce((s, l) => s + l.price * l.quantity, 0);
  const passOtpRequired = settings.passOtpRequired !== false;

  const lookup = useCallback(
    async (passId?: string) => {
      const m = mobile.replace(/\D/g, '').slice(0, 10);
      if (!m && !passId) return;
      setBusy(true);
      setNoPassCustomer(null);
      try {
        const res = await cafeApi.lookupPass({
          mobile: m.length === 10 ? m : undefined,
          passId,
        });
        const data = unwrapData<{
          found: boolean;
          customer?: { name: string; mobile: string };
          pass?: { id: string };
          planName?: string;
          redeemedToday?: boolean;
        }>(res.data);
        if (data.found && data.pass?.id) {
          setPassInfo({
            passId: data.pass.id,
            customerName: data.customer?.name ?? 'Pass holder',
            planName: data.planName ?? 'Pass',
            redeemedToday: Boolean(data.redeemedToday),
          });
          if (m) setMobile(m);
          return;
        }
        setPassInfo(null);
        if (m.length === 10) {
          setNoPassCustomer({
            name: data.customer?.name ?? '',
            mobile: data.customer?.mobile ?? m,
          });
        }
      } finally {
        setBusy(false);
      }
    },
    [mobile],
  );

  async function sendOtp() {
    if (!passInfo?.passId) return;
    setBusy(true);
    try {
      const res = await cafeApi.generatePassOtp(passInfo.passId);
      const data = unwrapData<{ otp?: string }>(res.data);
      if (__DEV__ && data.otp) setPassOtp(data.otp);
    } finally {
      setBusy(false);
    }
  }

  async function redeem() {
    if (!passInfo || passInfo.redeemedToday) {
      Alert.alert('Pass', 'Verify an active pass first');
      return;
    }
    if (passOtpRequired && passOtp.trim().length < 4) {
      Alert.alert('OTP', 'Enter OTP after customer approves on mobile');
      return;
    }
    setBusy(true);
    try {
      const createRes = await cafeApi.createOrder({
        orderType: 'PASS',
        lines: cart.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity })),
        passId: passInfo.passId,
        passOtp: passOtp.trim(),
        customerName: passInfo.customerName,
      });
      const created = unwrapData<{
        order?: { id?: string };
        kots?: Array<Record<string, unknown>>;
        tokenNo?: string | null;
      }>(createRes.data);
      const orderId = String(created.order?.id ?? '');
      let kots = created.kots ?? [];
      if (!kots.length && orderId) {
        const kotRes = await cafeApi.sendKot(orderId);
        kots = unwrapData<{ kots?: Array<Record<string, unknown>> }>(kotRes.data).kots ?? [];
      }
      const settleRes = await cafeApi.settle(orderId, { method: 'PASS' });
      const settled = unwrapData<{ bill?: Record<string, unknown>; tokenNo?: string | null }>(
        settleRes.data,
      );
      const tokenNo = settled.tokenNo ?? created.tokenNo ?? null;
      if (settled.bill) {
        await printCustomerBill({
          settings,
          settleBill: settled.bill,
          payMethod: 'PASS',
          tokenNo,
          cart,
          kots,
        });
      }
      Alert.alert('Pass redeemed', `Token ${tokenNo ?? '—'}`, [
        {
          text: 'Print KOT',
          onPress: () => void printKitchenKots({ settings, tokenNo, kots }),
        },
        { text: 'Done', onPress: () => navigation.navigate('CafeTabs') },
      ]);
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Try again');
    } finally {
      setBusy(false);
    }
  }

  function openNewPassSale() {
    navigation.navigate('CafePassSale', {
      presetMobile: noPassCustomer?.mobile ?? mobile.replace(/\D/g, '').slice(0, 10),
      presetName: noPassCustomer?.name ?? '',
    });
  }

  return (
    <AppScreen scroll>
      <Text variant="headlineSmall" style={{ fontWeight: '800' }}>Monthly pass</Text>
      <Text variant="bodyMedium" style={{ opacity: 0.65, marginBottom: 16 }}>
        Verify customer pass · then bill {formatInr(total)}
      </Text>

      <Card mode="outlined" style={{ marginBottom: 16 }}>
        <Card.Content>
          {cart.map((l) => (
            <Text key={l.menuItemId} variant="bodyLarge">
              {l.quantity}× {l.name}
            </Text>
          ))}
        </Card.Content>
      </Card>

      <TextInput
        label="Customer mobile (10 digits)"
        value={mobile}
        onChangeText={(t) => setMobile(t.replace(/\D/g, '').slice(0, 10))}
        keyboardType="phone-pad"
        mode="outlined"
        style={{ marginBottom: 12 }}
      />

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
        <Button mode="contained" loading={busy} onPress={() => void lookup()} style={{ flex: 1 }}>
          Verify pass
        </Button>
        <Button mode="outlined" icon="qrcode-scan" onPress={() => setScannerOpen(true)}>
          Scan QR
        </Button>
      </View>

      {passInfo ? (
        <Card mode="elevated" style={{ marginBottom: 16, backgroundColor: passInfo.redeemedToday ? '#fef2f2' : '#f0fdf4' }}>
          <Card.Content>
            <Text variant="titleMedium" style={{ fontWeight: '800' }}>{passInfo.customerName}</Text>
            <Text variant="bodyMedium">{passInfo.planName}</Text>
            <Text variant="bodySmall" style={{ marginTop: 8 }}>
              {passInfo.redeemedToday ? 'Already used today' : 'Pass OK — continue'}
            </Text>
          </Card.Content>
        </Card>
      ) : null}

      {noPassCustomer && !passInfo ? (
        <Card mode="outlined" style={{ marginBottom: 16 }}>
          <Card.Content>
            <Text variant="titleMedium">No active pass</Text>
            <Text variant="bodySmall" style={{ marginTop: 4, marginBottom: 12 }}>
              Mobile {noPassCustomer.mobile} — sell a new monthly pass first
            </Text>
            {canSellPass ? (
              <Button mode="contained-tonal" onPress={openNewPassSale}>Sell new pass</Button>
            ) : (
              <Text variant="bodySmall">Ask manager to assign pass on web / More → Sell pass</Text>
            )}
          </Card.Content>
        </Card>
      ) : null}

      {passInfo && passOtpRequired ? (
        <>
          <Button mode="outlined" onPress={() => void sendOtp()} style={{ marginBottom: 8 }}>
            Send OTP to customer
          </Button>
          <TextInput
            label="OTP"
            value={passOtp}
            onChangeText={(t) => setPassOtp(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            mode="outlined"
            style={{ marginBottom: 16 }}
          />
        </>
      ) : null}

      <Button
        mode="contained"
        icon="check"
        loading={busy}
        disabled={!passInfo || passInfo.redeemedToday}
        onPress={() => void redeem()}
      >
        Redeem & print bill
      </Button>

      <PassQrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={(id) => {
          setScannerOpen(false);
          void lookup(id);
        }}
      />
    </AppScreen>
  );
}
