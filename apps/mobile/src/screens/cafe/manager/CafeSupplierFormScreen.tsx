import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import { Button, Snackbar, Switch, Text, TextInput } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';

type Route = RouteProp<CafeStackParamList, 'CafeSupplierForm'>;

export function CafeSupplierFormScreen() {
  const route = useRoute<Route>();
  const supplierId = route.params?.supplierId;
  const [loading, setLoading] = useState(!!supplierId);
  const [name, setName] = useState('');
  const [gstin, setGstin] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supplierId) return;
    setLoading(true);
    try {
      const res = await cafeApi.listSuppliers(true);
      const data = unwrapData<{ suppliers?: Array<Record<string, unknown>> }>(res.data);
      const s = (data.suppliers ?? []).find((x) => String(x.id) === supplierId);
      if (s) {
        setName(String(s.name ?? ''));
        setGstin(String(s.gstin ?? ''));
        setPhone(String(s.phone ?? ''));
        setEmail(String(s.email ?? ''));
        setAddress(String(s.address ?? ''));
        setPaymentTerms(String(s.paymentTerms ?? ''));
        setIsActive(s.isActive !== false);
      }
    } finally {
      setLoading(false);
    }
  }, [supplierId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function save() {
    if (!name.trim()) {
      setSnack('Name is required');
      return;
    }
    setSaving(true);
    try {
      const body = {
        name: name.trim(),
        gstin: gstin.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        paymentTerms: paymentTerms.trim() || undefined,
        ...(supplierId ? { isActive } : {}),
      };
      if (supplierId) await cafeApi.updateSupplier(supplierId, body);
      else await cafeApi.createSupplier(body);
      setSnack('Saved');
    } catch {
      setSnack('Could not save supplier');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;

  return (
    <AppScreen scroll>
      <TextInput label="Name" value={name} onChangeText={setName} mode="outlined" style={{ marginBottom: 12 }} />
      <TextInput label="GSTIN" value={gstin} onChangeText={setGstin} mode="outlined" style={{ marginBottom: 12 }} />
      <TextInput label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" mode="outlined" style={{ marginBottom: 12 }} />
      <TextInput label="Email" value={email} onChangeText={setEmail} mode="outlined" style={{ marginBottom: 12 }} />
      <TextInput label="Address" value={address} onChangeText={setAddress} mode="outlined" multiline style={{ marginBottom: 12 }} />
      <TextInput label="Payment terms" value={paymentTerms} onChangeText={setPaymentTerms} mode="outlined" style={{ marginBottom: 12 }} />
      {supplierId ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <Text>Active</Text>
          <Switch value={isActive} onValueChange={setIsActive} />
        </View>
      ) : null}
      <Button mode="contained" loading={saving} onPress={() => void save()}>Save supplier</Button>
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </AppScreen>
  );
}
