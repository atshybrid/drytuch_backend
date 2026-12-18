import React, { useCallback, useState } from 'react';
import { Alert, Image, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Card, Menu, Snackbar, Surface, Switch, Text, TextInput } from 'react-native-paper';
import { resolvePublicUrl } from '../../../lib/media-url';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';
import { parseMenuManage } from './cafe-menu-types';
import { CafeScreenHeader } from '../../../components/cafe/CafeUiKit';
import { useAuth } from '../../../lib/auth-context';
import { cafeCanMenuCatalogAdmin, cafeCanMenuItemCreate } from '../../../lib/cafe-permissions';
import { spacing } from '../../../theme/design-tokens';

type Route = RouteProp<CafeStackParamList, 'CafeMenuItemForm'>;

export function CafeMenuItemFormScreen() {
  const route = useRoute<Route>();
  const navigation = useNavigation<NativeStackNavigationProp<CafeStackParamList>>();
  const { user } = useAuth();
  const isOwner = cafeCanMenuCatalogAdmin(user);
  const canCreate = cafeCanMenuItemCreate(user);
  const itemId = route.params?.itemId;
  const presetCategoryId = route.params?.categoryId;
  const isEdit = Boolean(itemId);

  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [categoryId, setCategoryId] = useState(presetCategoryId ?? '');
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [isVeg, setIsVeg] = useState(true);
  const [kotStation, setKotStation] = useState('KITCHEN');
  const [passEligible, setPassEligible] = useState(true);
  const [passGroup, setPassGroup] = useState('');
  const [mealSize, setMealSize] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [autoGenerateImage, setAutoGenerateImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const readOnly = isEdit && !isOwner;
  const canSave = isEdit ? isOwner : canCreate;

  async function pickImage() {
    if (readOnly) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setSnack('Allow photo access to upload item image');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setPendingImageUri(res.assets[0].uri);
    }
  }

  async function uploadImageForItem(id: string, uri: string) {
    const fileName = uri.split('/').pop() ?? `menu-${Date.now()}.jpg`;
    const type = fileName.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
    setUploadingImage(true);
    try {
      const res = await cafeApi.uploadMenuItemImage(id, { uri, name: fileName, type });
      const data = unwrapData<{ imageUrl?: string }>(res.data);
      if (data.imageUrl) setImageUrl(data.imageUrl);
      setPendingImageUri(null);
      setSnack('Photo uploaded');
    } catch {
      setSnack('Upload failed');
    } finally {
      setUploadingImage(false);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.menuManage();
      const parsed = parseMenuManage(unwrapData(res.data));
      setCategories(parsed.categories.map((c) => ({ id: c.id, name: c.name })));
      if (itemId) {
        if (!isOwner) {
          setSnack('Only owner can edit items');
          navigation.goBack();
          return;
        }
        const item = parsed.items.find((i) => i.id === itemId);
        if (item) {
          setCategoryId(item.categoryId);
          setName(item.name);
          setPrice(String(item.price));
          setIsVeg(item.isVeg);
          setKotStation(item.kotStation);
          setPassEligible(item.passEligible);
          setPassGroup(item.passGroup ?? '');
          setMealSize(item.mealSize ?? '');
          setImageUrl(item.imageUrl ?? '');
          setIsActive(item.isActive);
        }
      } else if (presetCategoryId) {
        setCategoryId(presetCategoryId);
      } else if (parsed.categories.length && !categoryId) {
        setCategoryId(parsed.categories[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [itemId, presetCategoryId, isOwner, navigation, categoryId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const categoryLabel = categories.find((c) => c.id === categoryId)?.name ?? 'Select category';

  async function save() {
    if (!canSave) return;
    const trimmed = name.trim();
    const p = Number(price);
    if (!trimmed) {
      setSnack('Name is required');
      return;
    }
    if (!categoryId) {
      setSnack('Choose a category');
      return;
    }
    if (!Number.isFinite(p) || p < 0) {
      setSnack('Enter a valid price');
      return;
    }
    setSaving(true);
    try {
      const meal = mealSize.trim();
      let savedId = itemId;
      if (itemId) {
        await cafeApi.updateMenuItem(itemId, {
          name: trimmed,
          price: p,
          isVeg,
          kotStation: kotStation.trim() || 'KITCHEN',
          passEligible,
          passGroup: passGroup.trim() || null,
          mealSize: meal === 'MINI' || meal === 'FULL' ? meal : null,
          imageUrl: imageUrl.trim() || null,
          isActive,
        });
      } else {
        const createRes = await cafeApi.createMenuItem({
          categoryId,
          name: trimmed,
          price: p,
          isVeg,
          kotStation: kotStation.trim() || 'KITCHEN',
          passEligible,
          passGroup: passGroup.trim() || undefined,
          mealSize: meal === 'MINI' || meal === 'FULL' ? meal : undefined,
          autoGenerateImage: pendingImageUri ? false : autoGenerateImage,
        });
        const created = unwrapData<{ item?: { id: string } }>(createRes.data);
        savedId = created.item?.id;
      }
      if (savedId && pendingImageUri) {
        await uploadImageForItem(savedId, pendingImageUri);
      }
      setSnack('Saved');
      if (!itemId) navigation.goBack();
    } catch {
      setSnack('Could not save item');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!itemId || !isOwner) return;
    Alert.alert('Delete item?', 'This dish will be removed from the menu.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void cafeApi.deleteMenuItem(itemId).then(() => {
            navigation.goBack();
          });
        },
      },
    ]);
  }

  if (loading) return <LoadingState />;

  const previewUri = pendingImageUri ?? (imageUrl ? resolvePublicUrl(imageUrl) : null);

  return (
    <AppScreen scroll padded>
      <CafeScreenHeader
        title={isEdit ? 'Edit dish' : 'New dish'}
        subtitle={isOwner ? 'Price, photo, kitchen & pass settings' : 'Add a new item — owner manages edits later'}
      />

      <Surface style={{ borderRadius: 16, overflow: 'hidden', marginBottom: spacing.lg }} elevation={1}>
        <View style={{ height: 200, backgroundColor: '#f4f4f5' }}>
          {previewUri ? (
            <Image source={{ uri: previewUri }} style={{ width: '100%', height: 200 }} resizeMode="cover" />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="bodyMedium" style={{ opacity: 0.5 }}>No photo yet</Text>
            </View>
          )}
        </View>
        <View style={{ padding: spacing.md, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button mode="outlined" icon="image" onPress={() => void pickImage()} loading={uploadingImage} disabled={readOnly}>
            {previewUri ? 'Change photo' : 'Add photo'}
          </Button>
          {itemId && isOwner ? (
            <Button
              mode="outlined"
              icon="auto-fix"
              onPress={() => void cafeApi.generateMenuItemImage(itemId).then((r) => {
                const u = unwrapData<{ imageUrl?: string }>(r.data).imageUrl;
                if (u) setImageUrl(u);
                setSnack('AI image generated');
              }).catch(() => setSnack('AI image failed'))}
            >
              AI photo
            </Button>
          ) : null}
        </View>
      </Surface>

      <Card mode="elevated" style={{ marginBottom: spacing.md, borderRadius: 16 }}>
        <Card.Title title="Basics" titleVariant="titleMedium" />
        <Card.Content>
          {!itemId ? (
            <Menu
              visible={categoryMenuOpen}
              onDismiss={() => setCategoryMenuOpen(false)}
              anchor={
                <Button mode="outlined" onPress={() => setCategoryMenuOpen(true)} style={{ marginBottom: 12 }}>
                  Category: {categoryLabel}
                </Button>
              }
            >
              {categories.map((c) => (
                <Menu.Item
                  key={c.id}
                  onPress={() => {
                    setCategoryId(c.id);
                    setCategoryMenuOpen(false);
                  }}
                  title={c.name}
                />
              ))}
            </Menu>
          ) : (
            <Text variant="bodyMedium" style={{ opacity: 0.65, marginBottom: 12 }}>Category: {categoryLabel}</Text>
          )}
          <TextInput label="Item name" value={name} onChangeText={setName} mode="outlined" style={{ marginBottom: 12 }} disabled={readOnly} />
          <TextInput
            label="Price (₹)"
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            mode="outlined"
            style={{ marginBottom: 12 }}
            disabled={readOnly}
          />
        </Card.Content>
      </Card>

      <Card mode="elevated" style={{ marginBottom: spacing.md, borderRadius: 16 }}>
        <Card.Title title="Kitchen & pass" titleVariant="titleMedium" />
        <Card.Content>
          <TextInput label="KOT station" value={kotStation} onChangeText={setKotStation} mode="outlined" style={{ marginBottom: 12 }} disabled={readOnly} />
          <TextInput label="Pass group (optional)" value={passGroup} onChangeText={setPassGroup} mode="outlined" style={{ marginBottom: 12 }} disabled={readOnly} />
          <TextInput
            label="Meal size (MINI or FULL)"
            value={mealSize}
            onChangeText={setMealSize}
            autoCapitalize="characters"
            mode="outlined"
            style={{ marginBottom: 12 }}
            disabled={readOnly}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <Text>Veg</Text>
            <Switch value={isVeg} onValueChange={setIsVeg} disabled={readOnly} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <Text>Pass eligible</Text>
            <Switch value={passEligible} onValueChange={setPassEligible} disabled={readOnly} />
          </View>
          {itemId && isOwner ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text>Available on menu</Text>
              <Switch value={isActive} onValueChange={setIsActive} />
            </View>
          ) : !itemId ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text>Auto-generate image (server)</Text>
              <Switch value={autoGenerateImage} onValueChange={setAutoGenerateImage} />
            </View>
          ) : null}
        </Card.Content>
      </Card>

      {canSave ? (
        <Button mode="contained" loading={saving} onPress={() => void save()} contentStyle={{ paddingVertical: 6 }}>
          {itemId ? 'Update item' : 'Create item'}
        </Button>
      ) : null}
      {itemId && isOwner ? (
        <Button mode="outlined" textColor="#dc2626" style={{ marginTop: 12 }} onPress={confirmDelete}>
          Delete item
        </Button>
      ) : null}
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </AppScreen>
  );
}
