import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Snackbar, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { CafeStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../lib/auth-context';
import { canInventoryAccess } from '../../../lib/cafe-inventory-access';
import { submitInventoryMovement } from '../../../lib/cafe-inventory-movements';
import {
  InventoryScreenHeader,
  InventoryScreenShell,
  MaterialStatusBadge,
  MovementRow,
} from '../../../components/cafe/inventory/InventoryUi';
import { StockMovementSheet, type MovementSheetKind } from '../../../components/cafe/inventory/StockMovementSheet';
import { RefreshControl } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import {
  CafeMaterialRow,
  CafeMovementRow,
  parseMaterials,
  parseMovements,
} from './cafe-inventory-types';

type Route = RouteProp<CafeStackParamList, 'CafeInventoryMaterialDetail'>;

export function CafeInventoryMaterialDetailScreen() {
  const route = useRoute<Route>();
  const materialId = route.params.materialId;
  const openMovementParam = route.params.openMovement;
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { user } = useAuth();
  const canManage = canInventoryAccess(user, 'inventory.manage');

  const [loading, setLoading] = useState(true);
  const [material, setMaterial] = useState<CafeMaterialRow | null>(null);
  const [recent, setRecent] = useState<CafeMovementRow[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetKind, setSheetKind] = useState<MovementSheetKind>('PURCHASE');
  const [snack, setSnack] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [matRes, movRes] = await Promise.all([
        cafeApi.listMaterials({ includeInactive: canManage }),
        cafeApi.listMovements(materialId),
      ]);
      const rows = parseMaterials(unwrapData(matRes.data));
      setMaterial(rows.find((r) => r.id === materialId) ?? null);
      setRecent(parseMovements(unwrapData(movRes.data)).slice(0, 6));
    } finally {
      setLoading(false);
    }
  }, [materialId, canManage]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  React.useEffect(() => {
    if (openMovementParam && material) {
      setSheetKind(openMovementParam);
      setSheetOpen(true);
    }
  }, [openMovementParam, material?.id]);

  function openSheet(kind: MovementSheetKind) {
    setSheetKind(kind);
    setSheetOpen(true);
  }

  if (loading && !material) return <LoadingState />;
  if (!material) {
    return (
      <View style={{ padding: 16 }}>
        <Text>Material not found.</Text>
      </View>
    );
  }

  return (
    <InventoryScreenShell>
      <InventoryScreenHeader title={material.name} subtitle="Material detail" onBack={() => navigation.goBack()} />
      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
        <View style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
          <Text style={{ fontSize: 12, color: theme.colors.onSurfaceVariant }}>Current stock</Text>
          <Text style={{ fontSize: 32, fontWeight: '800', marginTop: 4 }}>
            {material.stock} {material.unit}
          </Text>
          <Text style={{ marginTop: 8, fontSize: 13, color: theme.colors.onSurfaceVariant }}>
            Reorder at {material.reorder} {material.unit}
          </Text>
          <View style={{ marginTop: 8 }}>
            <MaterialStatusBadge material={material} />
          </View>

          {canManage ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
              <Button compact mode="contained" onPress={() => openSheet('PURCHASE')}>Purchase</Button>
              <Button compact mode="outlined" onPress={() => openSheet('CONSUMPTION')}>Consumption</Button>
              <Button compact mode="outlined" onPress={() => openSheet('WASTAGE')}>Wastage</Button>
              <Button compact mode="outlined" onPress={() => openSheet('ADJUSTMENT')}>Adjust</Button>
              <Button compact mode="text" onPress={() => navigation.navigate('CafeInventoryMaterialForm', { materialId: material.id })}>
                Edit material
              </Button>
            </View>
          ) : null}

          <Text style={{ fontSize: 13, fontWeight: '800', marginTop: 20, marginBottom: 8 }}>Recent movements</Text>
          {recent.length === 0 ? (
            <Text style={{ opacity: 0.6 }}>No movements for this material yet.</Text>
          ) : (
            recent.map((mv) => <MovementRow key={mv.id} movement={mv} />)
          )}
          <Pressable
            onPress={() =>
              navigation.navigate('CafeInventoryMovements', {
                materialId: material.id,
                materialName: material.name,
              })
            }
            style={{ marginTop: 12 }}
          >
            <Text style={{ fontWeight: '700', color: theme.colors.primary }}>View all history</Text>
          </Pressable>
        </View>
      </ScrollView>

      <StockMovementSheet
        visible={sheetOpen}
        material={material}
        initialKind={sheetKind}
        onClose={() => setSheetOpen(false)}
        allowPurchase={canInventoryAccess(user, 'inventory.movement.purchase')}
        allowWastage={canInventoryAccess(user, 'inventory.movement.wastage')}
        allowAdjustment={canInventoryAccess(user, 'inventory.movement.adjustment')}
        onSubmit={async (payload) => {
          await submitInventoryMovement(material.id, payload);
          setSnack('Movement recorded');
          await load();
        }}
      />
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </InventoryScreenShell>
  );
}
