import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Divider, IconButton, Menu, Snackbar, Text, TextInput } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';
import { parseOrderDetail } from './cafe-purchase-types';

type Route = RouteProp<CafeStackParamList, 'CafePurchaseOrderForm'>;

type LineDraft = { materialId: string; materialName: string; quantity: string; rate: string; gstPercent: string };

export function CafePurchaseOrderFormScreen() {
  const route = useRoute<Route>();
  const orderId = route.params?.orderId;
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; name: string }>>([]);
  const [materials, setMaterials] = useState<Array<{ id: string; name: string }>>([]);
  const [supplierId, setSupplierId] = useState('');
  const [supplierMenu, setSupplierMenu] = useState(false);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [matMenu, setMatMenu] = useState(false);
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [supRes, matRes] = await Promise.all([
        cafeApi.listSuppliers(true),
        cafeApi.listMaterials(),
      ]);
      const sup = unwrapData<{ suppliers?: Array<{ id: string; name: string }> }>(supRes.data);
      const mat = unwrapData<{ materials?: Array<{ id: string; name: string }> }>(matRes.data);
      setSuppliers(sup.suppliers ?? []);
      setMaterials(mat.materials ?? []);
      if (orderId) {
        const oRes = await cafeApi.getPurchaseOrder(orderId);
        const detail = parseOrderDetail(unwrapData(oRes.data));
        if (detail) {
          setNotes(detail.notes ?? '');
          setSupplierId(detail.supplierId ?? '');
          setLines(
            detail.lines.map((l) => ({
              materialId: l.materialId,
              materialName: l.materialName,
              quantity: String(l.quantityOrdered),
              rate: String(l.rate),
              gstPercent: '0',
            })),
          );
        }
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  function addMaterial(id: string, name: string) {
    setLines((prev) => [...prev, { materialId: id, materialName: name, quantity: '1', rate: '0', gstPercent: '0' }]);
    setMatMenu(false);
  }

  async function save() {
    if (!lines.length) {
      setSnack('Add at least one line');
      return;
    }
    const payload = {
      supplierId: supplierId || undefined,
      notes: notes.trim() || undefined,
      lines: lines.map((l) => ({
        materialId: l.materialId,
        quantity: Number(l.quantity),
        rate: Number(l.rate),
        gstPercent: Number(l.gstPercent) || 0,
      })),
    };
    setSaving(true);
    try {
      if (orderId) {
        await cafeApi.updatePurchaseOrder(orderId, payload);
        navigation.goBack();
      } else {
        const res = await cafeApi.createPurchaseOrder(payload);
        const created = parseOrderDetail(unwrapData(res.data));
        if (created?.id) navigation.replace('CafePurchaseOrderDetail', { orderId: created.id });
      }
      setSnack('Saved');
    } catch {
      setSnack('Could not save PO — check quantities and permissions');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;

  const supplierLabel = suppliers.find((s) => s.id === supplierId)?.name ?? 'Select supplier (optional)';

  return (
    <AppScreen scroll>
      <Menu
        visible={supplierMenu}
        onDismiss={() => setSupplierMenu(false)}
        anchor={<Button mode="outlined" onPress={() => setSupplierMenu(true)} style={{ marginBottom: 12 }}>{supplierLabel}</Button>}
      >
        {suppliers.map((s) => (
          <Menu.Item key={s.id} onPress={() => { setSupplierId(s.id); setSupplierMenu(false); }} title={s.name} />
        ))}
      </Menu>
      <TextInput label="Notes" value={notes} onChangeText={setNotes} mode="outlined" style={{ marginBottom: 12 }} />
      <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 8 }}>Lines</Text>
      {lines.map((l, idx) => (
        <View key={`${l.materialId}-${idx}`} style={{ marginBottom: 12, padding: 12, backgroundColor: '#f8fafc', borderRadius: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontWeight: '700' }}>{l.materialName}</Text>
            <IconButton icon="close" size={20} onPress={() => setLines((p) => p.filter((_, i) => i !== idx))} />
          </View>
          <TextInput label="Qty" value={l.quantity} onChangeText={(v) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, quantity: v } : x)))} keyboardType="decimal-pad" mode="outlined" style={{ marginBottom: 8 }} />
          <TextInput label="Rate (₹)" value={l.rate} onChangeText={(v) => setLines((p) => p.map((x, i) => (i === idx ? { ...x, rate: v } : x)))} keyboardType="decimal-pad" mode="outlined" />
        </View>
      ))}
      <Menu
        visible={matMenu}
        onDismiss={() => setMatMenu(false)}
        anchor={<Button mode="outlined" icon="plus" onPress={() => setMatMenu(true)} style={{ marginBottom: 16 }}>Add material</Button>}
      >
        {materials.map((m) => (
          <Menu.Item key={m.id} onPress={() => addMaterial(m.id, m.name)} title={m.name} />
        ))}
      </Menu>
      <Divider style={{ marginVertical: 8 }} />
      <Button mode="contained" loading={saving} onPress={() => void save()}>{orderId ? 'Update draft' : 'Create draft PO'}</Button>
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </AppScreen>
  );
}
