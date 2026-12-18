import React, { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Card, Snackbar, Switch, Text, TextInput } from 'react-native-paper';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';
import { CafeScreenHeader } from '../../../components/cafe/CafeUiKit';
import { useAuth } from '../../../lib/auth-context';
import { cafeCanMenuCatalogAdmin } from '../../../lib/cafe-permissions';
import { spacing } from '../../../theme/design-tokens';

type Route = RouteProp<CafeStackParamList, 'CafeMenuCategoryForm'>;

export function CafeMenuCategoryFormScreen() {
  const route = useRoute<Route>();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const isOwner = cafeCanMenuCatalogAdmin(user);
  const categoryId = route.params?.categoryId;

  const [loading, setLoading] = useState(!!categoryId);
  const [name, setName] = useState('');
  const [mealSlot, setMealSlot] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!isOwner) {
        setSnack('Only owner can manage categories');
        navigation.goBack();
      }
    }, [isOwner, navigation]),
  );

  const load = useCallback(async () => {
    if (!categoryId) return;
    setLoading(true);
    try {
      const res = await cafeApi.menuManage();
      const data = unwrapData<{ categories?: Array<{ id: string; name: string; mealSlot?: string | null; isActive?: boolean }> }>(
        res.data,
      );
      const cat = (data.categories ?? []).find((c) => c.id === categoryId);
      if (cat) {
        setName(cat.name);
        setMealSlot(cat.mealSlot ?? '');
        setIsActive(cat.isActive !== false);
      }
    } finally {
      setLoading(false);
    }
  }, [categoryId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      setSnack('Name is required');
      return;
    }
    setSaving(true);
    try {
      const meal = mealSlot.trim() || undefined;
      if (categoryId) {
        await cafeApi.updateMenuCategory(categoryId, {
          name: trimmed,
          mealSlot: meal ?? null,
          isActive,
        });
      } else {
        await cafeApi.createMenuCategory({ name: trimmed, mealSlot: meal });
      }
      setSnack('Saved');
      navigation.goBack();
    } catch {
      setSnack('Could not save category');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!categoryId) return;
    Alert.alert('Delete category?', 'All items in this category will be removed from the menu.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void cafeApi.deleteMenuCategory(categoryId).then(() => navigation.goBack());
        },
      },
    ]);
  }

  if (!isOwner) return <LoadingState message="Owner only…" />;
  if (loading) return <LoadingState />;

  return (
    <AppScreen scroll padded>
      <CafeScreenHeader
        title={categoryId ? 'Edit category' : 'New category'}
        subtitle="Group dishes for billing & kitchen (owner only)"
      />
      <Card mode="elevated" style={{ borderRadius: 16, marginBottom: spacing.lg }}>
        <Card.Content style={{ paddingTop: spacing.lg }}>
          <TextInput label="Category name" value={name} onChangeText={setName} mode="outlined" style={{ marginBottom: 12 }} />
          <TextInput
            label="Meal slot (optional)"
            value={mealSlot}
            onChangeText={setMealSlot}
            mode="outlined"
            placeholder="BREAKFAST, LUNCH…"
            style={{ marginBottom: 12 }}
          />
          {categoryId ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text variant="bodyLarge">Active on menu</Text>
              <Switch value={isActive} onValueChange={setIsActive} />
            </View>
          ) : null}
        </Card.Content>
      </Card>
      <Button mode="contained" loading={saving} onPress={() => void save()}>
        {categoryId ? 'Update category' : 'Create category'}
      </Button>
      {categoryId ? (
        <Button mode="outlined" textColor="#dc2626" style={{ marginTop: 12 }} onPress={confirmDelete}>
          Delete category
        </Button>
      ) : null}
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </AppScreen>
  );
}
