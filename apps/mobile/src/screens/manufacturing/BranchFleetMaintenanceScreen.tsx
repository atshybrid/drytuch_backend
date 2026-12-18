import React, { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { Button, TextInput, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import type { BranchStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';

export function BranchFleetMaintenanceScreen() {
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchFleetMaintenance'>>();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { vehicleId, registrationNo } = route.params;
  const today = new Date().toISOString().slice(0, 10);

  const [odometerKm, setOdometerKm] = useState('');
  const [vendor, setVendor] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [invoiceUri, setInvoiceUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pickInvoice = async (useCamera: boolean) => {
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow camera or photos to attach the workshop bill.');
      return;
    }
    const result = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.75, allowsEditing: false })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.75, allowsEditing: false, mediaTypes: ['images'] });
    if (!result.canceled && result.assets[0]?.uri) {
      setInvoiceUri(result.assets[0].uri);
    }
  };

  const save = async () => {
    const km = Number(odometerKm);
    if (!Number.isFinite(km) || km <= 0) return;
    setBusy(true);
    try {
      let invoiceDocUrl: string | undefined;
      if (invoiceUri) {
        const up = await manufacturingApi.uploadExpenseReceipt({
          uri: invoiceUri,
          name: `maintenance-${registrationNo}.jpg`,
          type: 'image/jpeg',
        });
        const doc = unwrapData<{ url?: string }>(up.data);
        invoiceDocUrl = doc.url;
      }
      await manufacturingApi.fleetCreateMaintenance({
        vehicleId,
        serviceDate: today,
        odometerKm: km,
        vendorName: vendor.trim() || undefined,
        description: description.trim() || undefined,
        amountInr: amount ? Number(amount) : undefined,
        invoiceDocUrl,
      });
      navigation.goBack();
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : 'Try again');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 24 }}>
      <Text variant="titleMedium" style={{ fontWeight: '700', marginBottom: spacing.md }}>
        Maintenance · {registrationNo}
      </Text>
      <Text variant="bodySmall" style={{ marginBottom: spacing.lg }}>
        Record service after workshop visit. For odometer at service, prefer the odometer photo flow from Fleet home.
      </Text>
      <TextInput label="Odometer at service (km)" value={odometerKm} onChangeText={setOdometerKm} keyboardType="numeric" mode="outlined" style={{ marginBottom: 12 }} />
      <TextInput label="Workshop / vendor" value={vendor} onChangeText={setVendor} mode="outlined" style={{ marginBottom: 12 }} />
      <TextInput label="Work done" value={description} onChangeText={setDescription} mode="outlined" multiline style={{ marginBottom: 12 }} />
      <TextInput label="Amount ₹" value={amount} onChangeText={setAmount} keyboardType="numeric" mode="outlined" style={{ marginBottom: 16 }} />

      <Text variant="labelLarge" style={{ marginBottom: 8 }}>Invoice / bill (optional)</Text>
      {invoiceUri ? (
        <Image source={{ uri: invoiceUri }} style={{ width: '100%', height: 160, borderRadius: 12, marginBottom: 8 }} resizeMode="cover" />
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
        <Button mode="outlined" onPress={() => void pickInvoice(true)} style={{ flex: 1 }}>
          Camera
        </Button>
        <Button mode="outlined" onPress={() => void pickInvoice(false)} style={{ flex: 1 }}>
          Upload
        </Button>
        {invoiceUri ? (
          <Pressable onPress={() => setInvoiceUri(null)} style={{ justifyContent: 'center', paddingHorizontal: 8 }}>
            <Text style={{ color: '#C62828', fontWeight: '700' }}>Remove</Text>
          </Pressable>
        ) : null}
      </View>

      <Button mode="contained" loading={busy} onPress={() => void save()}>
        Save maintenance
      </Button>
    </ScrollView>
  );
}
