import React, { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Snackbar, Switch, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { canInventoryAccess } from '../../../lib/cafe-inventory-access';
import { unwrapData } from '../../../lib/unwrap';
import { CafeStackParamList } from '../../../navigation/types';
import {
  InventoryPrimaryButton,
  InventoryScreenHeader,
  InventoryScreenShell,
  InventoryUnitChips,
} from '../../../components/cafe/inventory/InventoryUi';
import { LoadingState } from '../../../components/ui';
import { parseMaterials } from './cafe-inventory-types';

type Route = RouteProp<CafeStackParamList, 'CafeInventoryMaterialForm'>;

const UNIT_OPTIONS = ['kg', 'g', 'L', 'ml', 'pcs', 'box'];

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        marginBottom: 20,
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e7e5e4',
        backgroundColor: theme.colors.surface,
      }}
    >
      <Text style={{ fontSize: 13, fontWeight: '800', marginBottom: 12, color: '#78716c' }}>{title}</Text>
      {children}
    </View>
  );
}

const inputStyle = { marginBottom: 10, backgroundColor: '#fff' };
const outline = { borderRadius: 12 };

export function CafeInventoryMaterialFormScreen() {
  const route = useRoute<Route>();
  const materialId = route.params?.materialId;
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { user } = useAuth();
  const canManage = canInventoryAccess(user, 'inventory.manage');

  const [loading, setLoading] = useState(!!materialId);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('kg');
  const [reorder, setReorder] = useState('5');
  const [opening, setOpening] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!materialId) return;
    setLoading(true);
    try {
      const res = await cafeApi.listMaterials({ includeInactive: true });
      const rows = parseMaterials(unwrapData(res.data));
      const m = rows.find((r) => r.id === materialId);
      if (m) {
        setName(m.name);
        setUnit(m.unit);
        setReorder(String(m.reorder));
        setIsActive(m.isActive);
      }
    } finally {
      setLoading(false);
    }
  }, [materialId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function save() {
    if (!canManage) {
      setSnack('You do not have permission to edit materials');
      return;
    }
    const trimmed = name.trim();
    const unitTrim = unit.trim();
    const reorderN = Number(reorder);
    if (!trimmed || !unitTrim) {
      setSnack('Name and unit are required');
      return;
    }
    if (!Number.isFinite(reorderN) || reorderN < 0) {
      setSnack('Invalid reorder level');
      return;
    }
    setSaving(true);
    try {
      if (materialId) {
        await cafeApi.updateMaterial(materialId, {
          name: trimmed,
          unit: unitTrim,
          reorderLevel: reorderN,
          isActive,
        });
      } else {
        const openN = Number(opening);
        await cafeApi.createMaterial({
          name: trimmed,
          unit: unitTrim,
          reorderLevel: reorderN,
          openingStock: Number.isFinite(openN) && openN > 0 ? openN : undefined,
        });
      }
      navigation.goBack();
    } catch {
      setSnack('Could not save material');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState message="Loading material…" />;

  const isEdit = Boolean(materialId);

  return (
    <InventoryScreenShell>
      <InventoryScreenHeader
        title={isEdit ? 'Edit material' : 'Add material'}
        subtitle="Master data only — stock changes use movements"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 100 }}
      >
        <FormSection title="Basic information">
          <TextInput
            label="Material name *"
            value={name}
            onChangeText={setName}
            mode="outlined"
            style={inputStyle}
            outlineStyle={outline}
          />
          <Text style={{ fontSize: 12, fontWeight: '700', marginBottom: 8, color: '#78716c' }}>Unit *</Text>
          <InventoryUnitChips options={UNIT_OPTIONS} value={unit} onChange={setUnit} />
          <TextInput
            label="Custom unit"
            value={unit}
            onChangeText={setUnit}
            mode="outlined"
            outlineStyle={outline}
          />
        </FormSection>

        <FormSection title="Stock settings">
          <TextInput
            label="Reorder level"
            value={reorder}
            onChangeText={setReorder}
            keyboardType="decimal-pad"
            mode="outlined"
            style={inputStyle}
            outlineStyle={outline}
          />
          {!isEdit ? (
            <TextInput
              label="Opening stock (creates OPENING movement)"
              value={opening}
              onChangeText={setOpening}
              keyboardType="decimal-pad"
              mode="outlined"
              outlineStyle={outline}
            />
          ) : (
            <Text variant="bodySmall" style={{ opacity: 0.65, lineHeight: 20 }}>
              To change quantity, use Purchase, Consumption, Wastage or Adjustment on the material detail screen.
            </Text>
          )}
        </FormSection>

        {isEdit ? (
          <FormSection title="Status">
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text variant="bodyLarge" style={{ fontWeight: '700' }}>Active</Text>
              <Switch value={isActive} onValueChange={setIsActive} />
            </View>
          </FormSection>
        ) : null}
      </ScrollView>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 12,
          paddingTop: 12,
          backgroundColor: theme.colors.background,
          borderTopWidth: 1,
          borderTopColor: '#e7e5e4',
        }}
      >
        <InventoryPrimaryButton
          label={isEdit ? 'Save changes' : 'Create material'}
          loading={saving}
          onPress={() => void save()}
        />
      </View>
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2800}>{snack}</Snackbar>
    </InventoryScreenShell>
  );
}
