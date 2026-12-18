import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Icon, Text, TextInput, useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { CafeStackParamList } from '../../navigation/types';
import { PassQrScannerModal } from '../../components/cafe/PassQrScannerModal';
import { PassCard } from '../../components/cafe/passes/PassCard';
import { passDaysBetween } from '../../lib/pass-card-format';
import { derivePassUiStatus } from '../../lib/cafe-pass-types';

export function CafePassVerifyScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const [mobile, setMobile] = useState('');
  const [passIdInput, setPassIdInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [verified, setVerified] = useState<{
    passId: string;
    customerName: string;
    mobile: string;
    planName: string;
    validFrom: string;
    validTo: string;
    daysLeft: number;
    status: ReturnType<typeof derivePassUiStatus>;
  } | null>(null);

  async function lookup(passId?: string) {
    const m = mobile.replace(/\D/g, '').slice(0, 10);
    if (!m && !passId && !passIdInput.trim()) return;
    setBusy(true);
    try {
      const res = await cafeApi.lookupPass({
        mobile: m.length === 10 ? m : undefined,
        passId: passId ?? passIdInput.trim() ?? undefined,
      });
      const data = unwrapData<{
        found: boolean;
        customer?: { name: string; mobile: string };
        pass?: { id: string; validFrom?: string; validTo?: string; isActive?: boolean };
        planName?: string;
      }>(res.data);
      if (!data.found || !data.pass?.id || !data.customer) {
        setVerified(null);
        return;
      }
      const vf = String(data.pass.validFrom ?? '').slice(0, 10);
      const vt = String(data.pass.validTo ?? '').slice(0, 10);
      const total = passDaysBetween(vf, vt);
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const toMs = new Date(`${vt}T00:00:00+05:30`).getTime();
      const todayMs = new Date(`${today}T00:00:00+05:30`).getTime();
      const daysLeft = Math.max(0, Math.ceil((toMs - todayMs) / 86400000));
      setVerified({
        passId: data.pass.id,
        customerName: data.customer.name,
        mobile: data.customer.mobile,
        planName: data.planName ?? 'Pass',
        validFrom: vf,
        validTo: vt,
        daysLeft,
        status: derivePassUiStatus('ACTIVE', daysLeft, Boolean(data.pass.isActive)),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
        <Pressable onPress={() => navigation.goBack()} style={{ padding: 8, marginLeft: -8 }}>
          <Icon source="arrow-left" size={22} />
        </Pressable>
        <Text style={{ fontSize: 18, fontWeight: '800' }}>Verify pass</Text>
      </View>

      <TextInput
        label="Mobile number"
        value={mobile}
        onChangeText={(t) => setMobile(t.replace(/\D/g, '').slice(0, 10))}
        keyboardType="phone-pad"
        mode="outlined"
        style={{ marginBottom: 10 }}
      />
      <TextInput
        label="Pass ID"
        value={passIdInput}
        onChangeText={setPassIdInput}
        mode="outlined"
        style={{ marginBottom: 12 }}
      />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
        <Button mode="contained" loading={busy} onPress={() => void lookup()} style={{ flex: 1 }}>
          Verify
        </Button>
        <Button mode="outlined" onPress={() => setScannerOpen(true)} icon="qrcode-scan">
          Scan
        </Button>
      </View>

      {verified ? (
        <>
          <PassCard
            customer={verified.customerName}
            mobile={verified.mobile}
            plan={verified.planName}
            startDate={verified.validFrom}
            endDate={verified.validTo}
            daysLeft={verified.daysLeft}
            daysTotal={passDaysBetween(verified.validFrom, verified.validTo)}
            daysUsed={passDaysBetween(verified.validFrom, verified.validTo) - verified.daysLeft}
            status={verified.status}
            passId={verified.passId}
            onPress={() => navigation.navigate('CafePassDetail', { passId: verified.passId })}
          />
          <Button
            mode="contained"
            style={{ marginTop: 8 }}
            onPress={() => navigation.navigate('CafePassDetail', { passId: verified.passId })}
          >
            Open pass details
          </Button>
        </>
      ) : null}

      <PassQrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={(id) => {
          setScannerOpen(false);
          void lookup(id);
        }}
      />
    </View>
  );
}
