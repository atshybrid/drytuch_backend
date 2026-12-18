import React, { useCallback, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { Button, Text, TextInput } from 'react-native-paper';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { useBranch } from '../../lib/branch-context';
import type { BranchStackParamList } from '../../navigation/types';
import { spacing } from '../../theme/design-tokens';
import { todayIso } from '../../lib/format';

export function BranchOpsLogScreen() {
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchOpsLog'>>();
  const navigation = useNavigation();
  const { branch } = useBranch();
  const insets = useSafeAreaInsets();
  const { catalogItemId, name, requiresAmount, requiresPhoto } = route.params;

  const [eventDate] = useState(todayIso());
  const [vendor, setVendor] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const pickPhoto = async (useCamera: boolean) => {
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow camera or photos to attach proof.');
      return;
    }
    const result = useCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.75, allowsEditing: false })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.75, allowsEditing: false, mediaTypes: ['images'] });
    if (!result.canceled && result.assets[0]?.uri) {
      setPhotoUris((prev) => [...prev, result.assets[0].uri]);
    }
  };

  const uploadPhotos = useCallback(async () => {
    const urls: string[] = [];
    for (let i = 0; i < photoUris.length; i++) {
      const uri = photoUris[i];
      const up = await manufacturingApi.branchOpsUploadLogPhoto({
        uri,
        name: `branch-ops-${catalogItemId}-${i}.jpg`,
        type: 'image/jpeg',
      });
      const doc = unwrapData<{ url?: string }>(up.data);
      if (doc.url) urls.push(doc.url);
    }
    return urls;
  }, [catalogItemId, photoUris]);

  const save = async () => {
    if (!branch?.id) return;
    if (requiresPhoto && photoUris.length === 0) {
      Alert.alert('Photo required', 'Add at least one photo for this task.');
      return;
    }
    if (requiresAmount && (!amount.trim() || Number(amount) < 0)) {
      Alert.alert('Amount required', 'Enter the service amount in ₹.');
      return;
    }
    setBusy(true);
    try {
      const photoUrls = photoUris.length ? await uploadPhotos() : [];
      const invoiceDocUrl = photoUrls[0];
      await manufacturingApi.branchOpsCreateLog({
        retailBranchId: branch.id,
        catalogItemId,
        eventDate,
        vendorName: vendor.trim() || undefined,
        description: description.trim() || undefined,
        amountInr: amount.trim() ? Number(amount) : undefined,
        invoiceDocUrl,
        photoUrls,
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
      <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 4 }}>{name}</Text>
      <Text variant="bodySmall" style={{ marginBottom: spacing.lg, opacity: 0.7 }}>
        Date: {eventDate} · {branch?.name}
      </Text>
      <TextInput
        label="Maintainer / vendor (optional)"
        value={vendor}
        onChangeText={setVendor}
        mode="outlined"
        style={{ marginBottom: 12 }}
      />
      <TextInput
        label="Work done / notes"
        value={description}
        onChangeText={setDescription}
        mode="outlined"
        multiline
        style={{ marginBottom: 12 }}
      />
      <TextInput
        label={requiresAmount ? 'Amount ₹ *' : 'Amount ₹ (optional)'}
        value={amount}
        onChangeText={setAmount}
        keyboardType="numeric"
        mode="outlined"
        style={{ marginBottom: 16 }}
      />

      <Text variant="labelLarge" style={{ marginBottom: 8 }}>
        {requiresPhoto ? 'Photos *' : 'Photos (optional)'}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {photoUris.map((uri, idx) => (
          <Pressable key={uri} onPress={() => setPhotoUris((p) => p.filter((_, i) => i !== idx))}>
            <Image source={{ uri }} style={{ width: 96, height: 96, borderRadius: 12 }} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
        <Button mode="outlined" onPress={() => void pickPhoto(true)} style={{ flex: 1 }}>Camera</Button>
        <Button mode="outlined" onPress={() => void pickPhoto(false)} style={{ flex: 1 }}>Gallery</Button>
      </View>

      <Button mode="contained" loading={busy} onPress={() => void save()}>
        Save record
      </Button>
    </ScrollView>
  );
}
