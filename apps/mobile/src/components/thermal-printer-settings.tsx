import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  DEFAULT_INVOICE_LAYOUT_OPTIONS,
  FG_LABEL_ROLL_PRESETS,
  SAMPLE_INVOICE,
  fgLabelLayoutKey,
  invoiceLayoutOptionsForPaper,
  normalizeFgLabelLayout,
  type ThermalPrintMeta,
} from '@gumasta/thermal-print';
import {
  Banner,
  Button,
  Card,
  List,
  Switch,
  Text,
  TextInput,
} from 'react-native-paper';
import { usePrinter } from '../lib/printer-context';
import {
  connectPrinter,
  normalizeMacAddress,
  openAppSettings,
} from '../lib/printer/bluetooth-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThermalInvoicePreview } from './invoice/ThermalInvoicePreview';

function isValidMac(mac: string): boolean {
  const n = normalizeMacAddress(mac);
  return n.includes(':') && n.length >= 17;
}

export type ThermalPrinterSettingsProps = {
  title: string;
  subtitle: string;
  resolveTestMeta: () => Promise<ThermalPrintMeta>;
  /** MRP / FG 50×25 mm label roll (manufacturing branch desk). */
  showFgLabelRoll?: boolean;
  /** Cafe counter: separate Bluetooth MAC for kitchen KOT. */
  cafeDualPrinters?: boolean;
};

export function ThermalPrinterSettings({
  title,
  subtitle,
  resolveTestMeta,
  showFgLabelRoll = false,
  cafeDualPrinters = false,
}: ThermalPrinterSettingsProps) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const {
    config,
    nativeAvailable,
    devices,
    scanning,
    printing,
    lastError,
    refreshDevices,
    updateConfig,
    testPrint,
    printFgLabel,
    printKitchenPlainText,
  } = usePrinter();
  const [manualMac, setManualMac] = useState(config.deviceAddress ?? '');
  const [manualKotMac, setManualKotMac] = useState(config.kotDeviceAddress ?? '');
  const [connecting, setConnecting] = useState(false);
  const [connectingKot, setConnectingKot] = useState(false);
  const [previewPaper, setPreviewPaper] = useState<'58' | '80' | 'both'>('58');

  const previewSizes = previewPaper === 'both' ? ([58, 80] as const) : previewPaper === '80' ? ([80] as const) : ([58] as const);
  const previewOptions58 = useMemo(
    () => invoiceLayoutOptionsForPaper('58mm', { ...DEFAULT_INVOICE_LAYOUT_OPTIONS, showQr: true }),
    [],
  );
  const previewOptions80 = useMemo(
    () => invoiceLayoutOptionsForPaper('80mm', { ...DEFAULT_INVOICE_LAYOUT_OPTIONS, showQr: true }),
    [],
  );

  useEffect(() => {
    setPreviewPaper(config.paperWidth === '80mm' ? '80' : '58');
  }, [config.paperWidth]);

  useEffect(() => {
    setManualMac(config.deviceAddress ?? '');
  }, [config.deviceAddress]);

  useEffect(() => {
    setManualKotMac(config.kotDeviceAddress ?? '');
  }, [config.kotDeviceAddress]);

  const saveMac = async () => {
    const raw = manualMac.trim();
    if (!raw) {
      Alert.alert('MAC address', 'Enter printer MAC');
      return;
    }
    if (!isValidMac(raw)) {
      Alert.alert('Invalid MAC', 'Example: AA:BB:CC:DD:EE:FF');
      return;
    }
    await updateConfig({
      deviceAddress: normalizeMacAddress(raw),
      deviceName: config.deviceName ?? 'Counter printer',
      enabled: true,
    });
    Alert.alert('Saved', 'Counter/bill MAC saved. Tap Test connection.');
  };

  const saveKotMac = async () => {
    const raw = manualKotMac.trim();
    if (!raw) {
      Alert.alert('Kitchen MAC', 'Enter kitchen printer MAC');
      return;
    }
    if (!isValidMac(raw)) {
      Alert.alert('Invalid MAC', 'Example: AA:BB:CC:DD:EE:FF');
      return;
    }
    await updateConfig({
      kotDeviceAddress: normalizeMacAddress(raw),
      kotDeviceName: config.kotDeviceName ?? 'Kitchen printer',
      dualBluetoothPrinters: true,
      enabled: true,
    });
    Alert.alert('Saved', 'Kitchen KOT MAC saved.');
  };

  const testConnection = async () => {
    if (!config.deviceAddress) {
      Alert.alert('Printer', 'Enter or select MAC first.');
      return;
    }
    setConnecting(true);
    try {
      await connectPrinter(config.deviceAddress);
      Alert.alert('Connected', config.deviceAddress);
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not connect');
    } finally {
      setConnecting(false);
    }
  };

  const testKotConnection = async () => {
    if (!config.kotDeviceAddress) {
      Alert.alert('Kitchen printer', 'Enter or select kitchen MAC first.');
      return;
    }
    setConnectingKot(true);
    try {
      await connectPrinter(config.kotDeviceAddress);
      Alert.alert('Connected', config.kotDeviceAddress);
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not connect');
    } finally {
      setConnectingKot(false);
    }
  };

  const runKotTest = async () => {
    try {
      await printKitchenPlainText(
        '=== KITCHEN TEST ===\nToken T-001\n2x Dosa\n1x Coffee\n---\nGumasta KOT test slip',
      );
      Alert.alert('Printed', 'Test KOT sent to kitchen printer.');
    } catch (e) {
      Alert.alert('Print failed', e instanceof Error ? e.message : 'Could not print KOT');
    }
  };

  const runTest = async () => {
    try {
      const meta = await resolveTestMeta();
      await testPrint(meta);
      Alert.alert('Printed', 'Test receipt sent.');
    } catch (e) {
      Alert.alert('Print failed', e instanceof Error ? e.message : 'Could not print');
    }
  };

  const runTestLabel = async () => {
    try {
      await printFgLabel(
        {
          productName: 'Sample Honey 1KG',
          batchNo: 'TEST-001',
          mrp: 1499,
          mfgDate: '01/01/26',
          expiryDate: '01/01/28',
          variantId: 'label-test-variant',
          productionBatchId: 'label-test-batch',
        },
        1,
      );
      Alert.alert('Printed', 'Test MRP label sent.');
    } catch (e) {
      Alert.alert('Label failed', e instanceof Error ? e.message : 'Could not print label');
    }
  };

  const labelLayout = normalizeFgLabelLayout(config.fgLabelLayout);
  const labelKey = fgLabelLayoutKey(labelLayout);

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text variant="headlineSmall" style={{ fontWeight: '800' }}>{title}</Text>
      <Text variant="bodyMedium" style={{ opacity: 0.65, marginBottom: 16 }}>{subtitle}</Text>

      {!nativeAvailable ? (
        <Banner visible icon="alert" style={{ marginBottom: 16 }}>
          Bluetooth printing needs a dev build (expo run:android), not Expo Go.
        </Banner>
      ) : null}

      <Card mode="elevated" style={{ marginBottom: 16 }}>
        <Card.Content>
          <List.Item
            title="Enable printer"
            right={() => (
              <Switch value={config.enabled} onValueChange={(v) => void updateConfig({ enabled: v })} />
            )}
          />
          <List.Item
            title="Enable printer on sale"
            description="Customer bill on Pay; KOT only when you tap Print KOT"
            right={() => (
              <Switch
                value={config.autoPrintOnBill}
                onValueChange={(v) => void updateConfig({ autoPrintOnBill: v })}
              />
            )}
          />
          {cafeDualPrinters ? (
            <List.Item
              title="2 Bluetooth printers"
              description="Counter bill on one printer · kitchen KOT on another (same model OK)"
              right={() => (
                <Switch
                  value={Boolean(config.dualBluetoothPrinters)}
                  onValueChange={(v) => void updateConfig({ dualBluetoothPrinters: v })}
                />
              )}
            />
          ) : null}
          <Text variant="labelLarge" style={{ marginTop: 4, marginBottom: 6, fontWeight: '700' }}>
            Receipt paper
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['58mm', '80mm'] as const).map((w) => (
              <Button
                key={w}
                mode={config.paperWidth === w ? 'contained' : 'outlined'}
                onPress={() => void updateConfig({ paperWidth: w })}
                style={{ flex: 1 }}
              >
                {w}
              </Button>
            ))}
          </View>
          <Text variant="labelLarge" style={{ marginTop: 16, marginBottom: 6, fontWeight: '700' }}>
            Receipt preview
          </Text>
          <Text variant="bodySmall" style={{ opacity: 0.65, marginBottom: 8 }}>
            Same layout engine as Bluetooth print · side safe margins · Rs not ₹ on paper
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            {(
              [
                ['58', '2″ · 58 mm'],
                ['80', '3″ · 80 mm'],
                ['both', 'Both'],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                compact
                mode={previewPaper === key ? 'contained' : 'outlined'}
                onPress={() => setPreviewPaper(key)}
              >
                {label}
              </Button>
            ))}
          </View>
          <View style={{ flexDirection: previewPaper === 'both' ? 'row' : 'column', gap: 16, flexWrap: 'wrap', justifyContent: 'center' }}>
            {previewSizes.map((p) => (
              <View key={p} style={{ flex: previewPaper === 'both' ? 1 : undefined, minWidth: previewPaper === 'both' ? '45%' : undefined }}>
                <Text variant="labelMedium" style={{ textAlign: 'center', marginBottom: 6, fontWeight: '700' }}>
                  {p === 58 ? '2 inch' : '3 inch'}
                </Text>
                <ThermalInvoicePreview
                  data={SAMPLE_INVOICE}
                  options={p === 58 ? previewOptions58 : previewOptions80}
                />
              </View>
            ))}
          </View>
          {showFgLabelRoll ? (
            <>
              <Text variant="labelLarge" style={{ marginTop: 16, marginBottom: 6, fontWeight: '700' }}>
                MRP label roll
              </Text>
              <Text variant="bodySmall" style={{ opacity: 0.65, marginBottom: 8 }}>
                Seznik / Nivama · item name + MRP · Plant → FG MRP labels
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {FG_LABEL_ROLL_PRESETS.map((preset) => (
                  <Button
                    key={preset.key}
                    mode={labelKey === preset.key ? 'contained' : 'outlined'}
                    onPress={() => void updateConfig({ fgLabelLayout: preset.layout })}
                    style={{ flexGrow: 1, minWidth: '45%' }}
                  >
                    {preset.title}
                  </Button>
                ))}
              </View>
              <Text variant="bodySmall" style={{ opacity: 0.55, marginTop: 8 }}>
                {labelLayout.widthMm}×{labelLayout.heightMm} mm + {labelLayout.gapMm ?? 3} mm gap @{' '}
                {labelLayout.dpi} dpi
              </Text>
            </>
          ) : null}
        </Card.Content>
      </Card>

      <Card mode="outlined" style={{ marginBottom: 16 }}>
        <Card.Title
          title={cafeDualPrinters && config.dualBluetoothPrinters ? 'Counter / bill printer' : 'MAC address'}
          subtitle="Phone Settings → Bluetooth → (i) → copy MAC · pair both printers first"
        />
        <Card.Content>
          <TextInput
            label={cafeDualPrinters && config.dualBluetoothPrinters ? 'Bill printer MAC' : 'Printer MAC'}
            value={manualMac}
            onChangeText={setManualMac}
            placeholder="AA:BB:CC:DD:EE:FF"
            autoCapitalize="characters"
            mode="outlined"
            style={{ marginBottom: 12, fontFamily: 'monospace' }}
          />
          <Button mode="contained" onPress={() => void saveMac()}>Save MAC</Button>
          <View style={{ height: 8 }} />
          <Button mode="outlined" loading={connecting} onPress={() => void testConnection()}>
            Test connection
          </Button>
        </Card.Content>
      </Card>

      {cafeDualPrinters && config.dualBluetoothPrinters ? (
        <Card mode="outlined" style={{ marginBottom: 16, borderColor: '#fdba74' }}>
          <Card.Title title="Kitchen KOT printer" subtitle="Second paired Bluetooth printer" />
          <Card.Content>
            <TextInput
              label="KOT printer MAC"
              value={manualKotMac}
              onChangeText={setManualKotMac}
              placeholder="AA:BB:CC:DD:EE:FF"
              autoCapitalize="characters"
              mode="outlined"
              style={{ marginBottom: 12, fontFamily: 'monospace' }}
            />
            <Button mode="contained" onPress={() => void saveKotMac()}>
              Save kitchen MAC
            </Button>
            <View style={{ height: 8 }} />
            <Button mode="outlined" loading={connectingKot} onPress={() => void testKotConnection()}>
              Test kitchen connection
            </Button>
            <View style={{ height: 8 }} />
            <Button
              mode="outlined"
              icon="chef-hat"
              loading={printing}
              disabled={!config.kotDeviceAddress}
              onPress={() => void runKotTest()}
            >
              Print test KOT
            </Button>
          </Card.Content>
        </Card>
      ) : null}

      <Button
        mode="outlined"
        icon="bluetooth"
        loading={scanning}
        onPress={() => void refreshDevices()}
        style={{ marginBottom: 12 }}
      >
        Refresh paired devices
      </Button>

      {lastError ? (
        <Banner
          visible
          actions={
            lastError.toLowerCase().includes('permission')
              ? [{ label: 'Settings', onPress: () => void openAppSettings() }]
              : []
          }
          style={{ marginBottom: 12 }}
        >
          {lastError}
        </Banner>
      ) : null}

      {devices.map((d) => {
        const billSelected = config.deviceAddress === d.address;
        const kotSelected = config.kotDeviceAddress === d.address;
        const dual = cafeDualPrinters && config.dualBluetoothPrinters;
        return (
          <View
            key={d.address}
            style={{
              backgroundColor: billSelected || kotSelected ? '#ecfdf5' : undefined,
              borderRadius: 12,
              marginBottom: 6,
              borderWidth: 1,
              borderColor: billSelected || kotSelected ? '#86efac' : '#e5e7eb',
            }}
          >
            <List.Item
              title={d.name}
              description={d.address}
              left={(props) => (
                <List.Icon {...props} icon={billSelected || kotSelected ? 'printer-check' : 'printer'} />
              )}
            />
            {dual ? (
              <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
                <Button
                  compact
                  mode={billSelected ? 'contained' : 'outlined'}
                  onPress={() =>
                    void updateConfig({
                      deviceAddress: d.address,
                      deviceName: d.name,
                      enabled: true,
                    })
                  }
                  style={{ flex: 1 }}
                >
                  Bill
                </Button>
                <Button
                  compact
                  mode={kotSelected ? 'contained' : 'outlined'}
                  onPress={() =>
                    void updateConfig({
                      kotDeviceAddress: d.address,
                      kotDeviceName: d.name,
                      dualBluetoothPrinters: true,
                      enabled: true,
                    })
                  }
                  style={{ flex: 1 }}
                >
                  KOT
                </Button>
              </View>
            ) : (
              <Button
                mode="text"
                compact
                onPress={() =>
                  void updateConfig({
                    deviceAddress: d.address,
                    deviceName: d.name,
                    enabled: true,
                  })
                }
              >
                Use for printing
              </Button>
            )}
          </View>
        );
      })}

      {config.deviceAddress ? (
        <Card style={{ marginTop: 8, marginBottom: 8, backgroundColor: '#ecfdf5' }}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: '700', color: '#047857' }}>
              {config.dualBluetoothPrinters ? 'Counter / bill' : 'Active'}
            </Text>
            <Text variant="bodySmall" style={{ fontFamily: 'monospace', marginTop: 4 }}>
              {config.deviceName} · {config.deviceAddress}
            </Text>
          </Card.Content>
        </Card>
      ) : null}
      {config.dualBluetoothPrinters && config.kotDeviceAddress ? (
        <Card style={{ marginBottom: 16, backgroundColor: '#fff7ed' }}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: '700', color: '#c2410c' }}>Kitchen KOT</Text>
            <Text variant="bodySmall" style={{ fontFamily: 'monospace', marginTop: 4 }}>
              {config.kotDeviceName} · {config.kotDeviceAddress}
            </Text>
          </Card.Content>
        </Card>
      ) : null}

      <Button
        mode="contained"
        icon="printer"
        loading={printing}
        onPress={() => void runTest()}
        disabled={!nativeAvailable || !config.deviceAddress}
      >
        Print test receipt
      </Button>
      {showFgLabelRoll ? (
        <Button
          mode="outlined"
          icon="label"
          loading={printing}
          onPress={() => void runTestLabel()}
          disabled={!nativeAvailable || !config.deviceAddress}
          style={{ marginTop: 8 }}
        >
          Print test MRP label ({labelLayout.widthMm}×{labelLayout.heightMm})
        </Button>
      ) : null}
      <Button mode="text" onPress={() => navigation.goBack()} style={{ marginTop: 8 }}>
        Done
      </Button>
    </ScrollView>
  );
}
