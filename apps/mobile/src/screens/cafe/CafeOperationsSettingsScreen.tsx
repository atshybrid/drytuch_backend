import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Card, Divider, List, Switch, Text, TextInput } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { AppScreen } from '../../components/ui/AppScreen';
import { LoadingState } from '../../components/ui';

type Form = {
  venueType: 'CAFE' | 'HOTEL' | 'TIFFIN_CENTER';
  venueScale: 'SMALL' | 'MEDIUM' | 'LARGE';
  billingMode: 'TOKEN' | 'TABLE' | 'BOTH';
  printStyle: 'KOT_AND_BILL' | 'TOKEN_BILL_ONLY' | 'MANUAL_KOT';
  orderWorkflow: 'STANDARD' | 'SIMPLE';
  kotPrinterUrl: string;
  billPrinterUrl: string;
  useTables: boolean;
  autoKotOnOrder: boolean;
  autoPrintKot: boolean;
  autoPrintBill: boolean;
  autoBillOnSettle: boolean;
  autoCutBill: boolean;
  passOtpRequired: boolean;
  deliveryEnabled: boolean;
};

const VENUE_LABELS: Record<Form['venueType'], string> = {
  CAFE: 'Cafe',
  HOTEL: 'Hotel',
  TIFFIN_CENTER: 'Tiffin center',
};

export function CafeOperationsSettingsScreen() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState<Form>({
    venueType: 'CAFE',
    venueScale: 'SMALL',
    billingMode: 'TOKEN',
    printStyle: 'TOKEN_BILL_ONLY',
    orderWorkflow: 'SIMPLE',
    kotPrinterUrl: '',
    billPrinterUrl: '',
    useTables: false,
    autoKotOnOrder: true,
    autoPrintKot: true,
    autoPrintBill: true,
    autoBillOnSettle: true,
    autoCutBill: false,
    passOtpRequired: true,
    deliveryEnabled: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.settings();
      const s = unwrapData<{ settings?: Record<string, unknown> }>(res.data).settings ?? {};
      setForm({
        venueType: (String(s.venueType ?? 'CAFE') as Form['venueType']) || 'CAFE',
        venueScale: (String(s.venueScale ?? 'SMALL') as Form['venueScale']) || 'SMALL',
        billingMode: (String(s.billingMode ?? 'TOKEN') as Form['billingMode']) || 'TOKEN',
        printStyle: (String(s.printStyle ?? 'TOKEN_BILL_ONLY') as Form['printStyle']) || 'TOKEN_BILL_ONLY',
        orderWorkflow: String(s.orderWorkflow ?? 'STANDARD') === 'SIMPLE' ? 'SIMPLE' : 'STANDARD',
        kotPrinterUrl: String(s.kotPrinterUrl ?? ''),
        billPrinterUrl: String(s.billPrinterUrl ?? ''),
        useTables: Boolean(s.useTables),
        autoKotOnOrder: s.autoKotOnOrder !== false,
        autoPrintKot: Boolean(s.autoPrintKot),
        autoPrintBill: Boolean(s.autoPrintBill),
        autoBillOnSettle: s.autoBillOnSettle !== false,
        autoCutBill: Boolean(s.autoCutBill),
        passOtpRequired: s.passOtpRequired !== false,
        deliveryEnabled: Boolean(s.deliveryEnabled),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function save() {
    setSaving(true);
    setSaved(false);
    try {
      await cafeApi.updateSettings(form);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;

  return (
    <AppScreen scroll>
      <Text variant="headlineSmall" style={{ fontWeight: '800' }}>Cafe setup</Text>
      <Text variant="bodyMedium" style={{ opacity: 0.65, marginBottom: 16 }}>
        Same as web Settings — billing, KOT print, order flow, Wi‑Fi printers
      </Text>

      <Card mode="elevated" style={{ marginBottom: 16 }}>
        <Card.Title title="Venue" />
        <Card.Content style={{ gap: 8 }}>
          <Text variant="labelLarge">Type</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(VENUE_LABELS) as Form['venueType'][]).map((k) => (
              <Button
                key={k}
                compact
                mode={form.venueType === k ? 'contained' : 'outlined'}
                onPress={() => setForm((f) => ({ ...f, venueType: k }))}
              >
                {VENUE_LABELS[k]}
              </Button>
            ))}
          </View>
          <Text variant="labelLarge" style={{ marginTop: 8 }}>Size</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['SMALL', 'MEDIUM', 'LARGE'] as const).map((k) => (
              <Button
                key={k}
                compact
                mode={form.venueScale === k ? 'contained' : 'outlined'}
                onPress={() => setForm((f) => ({ ...f, venueScale: k }))}
                style={{ flex: 1 }}
              >
                {k.charAt(0) + k.slice(1).toLowerCase()}
              </Button>
            ))}
          </View>
        </Card.Content>
      </Card>

      <Card mode="elevated" style={{ marginBottom: 16 }}>
        <Card.Title title="Billing & print" />
        <Card.Content style={{ gap: 10 }}>
          <Text variant="labelLarge">Billing mode</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(
              [
                ['TOKEN', 'Token'],
                ['TABLE', 'Table'],
                ['BOTH', 'Both'],
              ] as const
            ).map(([k, label]) => (
              <Button
                key={k}
                compact
                mode={form.billingMode === k ? 'contained' : 'outlined'}
                onPress={() => setForm((f) => ({ ...f, billingMode: k }))}
              >
                {label}
              </Button>
            ))}
          </View>
          <Text variant="labelLarge" style={{ marginTop: 4 }}>Print routing</Text>
          <View style={{ gap: 6 }}>
            {(
              [
                ['TOKEN_BILL_ONLY', 'Token counter + KOT kitchen (2 printers)'],
                ['KOT_AND_BILL', 'KOT + bill same flow'],
                ['MANUAL_KOT', 'Token auto · KOT manual'],
              ] as const
            ).map(([k, label]) => (
              <Button
                key={k}
                compact
                mode={form.printStyle === k ? 'contained' : 'outlined'}
                onPress={() => setForm((f) => ({ ...f, printStyle: k }))}
                style={{ alignSelf: 'stretch' }}
              >
                {label}
              </Button>
            ))}
          </View>
          <Text variant="labelLarge" style={{ marginTop: 4 }}>Order workflow</Text>
          <View style={{ gap: 6 }}>
            <Button
              compact
              mode={form.orderWorkflow === 'SIMPLE' ? 'contained' : 'outlined'}
              onPress={() => setForm((f) => ({ ...f, orderWorkflow: 'SIMPLE' }))}
            >
              Simple — KOT → ready → complete
            </Button>
            <Button
              compact
              mode={form.orderWorkflow === 'STANDARD' ? 'contained' : 'outlined'}
              onPress={() => setForm((f) => ({ ...f, orderWorkflow: 'STANDARD' }))}
            >
              Standard — full token phases
            </Button>
          </View>
          <TextInput
            label="Kitchen printer (Wi‑Fi IP:9100)"
            value={form.kotPrinterUrl}
            onChangeText={(v) => setForm((f) => ({ ...f, kotPrinterUrl: v }))}
            mode="outlined"
            autoCapitalize="none"
            placeholder="192.168.1.101:9100"
          />
          <TextInput
            label="Counter / bill printer (Wi‑Fi IP:9100)"
            value={form.billPrinterUrl}
            onChangeText={(v) => setForm((f) => ({ ...f, billPrinterUrl: v }))}
            mode="outlined"
            autoCapitalize="none"
            placeholder="192.168.1.102:9100"
          />
          <Text variant="bodySmall" style={{ opacity: 0.55 }}>
            Bluetooth bill/KOT: More → Printer. Wi‑Fi: enter IPs here (server sends print).
          </Text>
        </Card.Content>
      </Card>

      <Card mode="outlined" style={{ marginBottom: 16 }}>
        <Card.Title title="Operations" />
        <Card.Content>
          {(
            [
              ['useTables', 'Table billing'],
              ['autoKotOnOrder', 'KOT on kitchen screen when order placed'],
              ['autoPrintBill', 'Auto-print bill/token on settle'],
              ['autoBillOnSettle', 'Auto-create bill on settle'],
              ['autoCutBill', 'Auto-cut after print (if printer supports)'],
              ['autoPrintKot', 'Auto-print KOT (KOT+BILL mode)'],
              ['passOtpRequired', 'Daily OTP for meal pass'],
              ['deliveryEnabled', 'Delivery orders'],
            ] as const
          ).map(([key, label]) => (
            <View key={key}>
              <List.Item
                title={label}
                right={() => (
                  <Switch
                    value={form[key]}
                    onValueChange={(v) => setForm((f) => ({ ...f, [key]: v }))}
                  />
                )}
              />
              <Divider />
            </View>
          ))}
        </Card.Content>
      </Card>

      <Button mode="contained" loading={saving} onPress={() => void save()}>
        Save cafe setup
      </Button>
      {saved ? (
        <Text variant="bodySmall" style={{ marginTop: 8, color: '#15803d' }}>
          Saved — counter app may need reload
        </Text>
      ) : null}
    </AppScreen>
  );
}
