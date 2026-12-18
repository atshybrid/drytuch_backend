import React, { useCallback, useState } from 'react';
import { Image, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Card, Text, TextInput } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { resolvePublicUrl } from '../../lib/media-url';
import { unwrapData } from '../../lib/unwrap';
import { AppScreen } from '../../components/ui/AppScreen';
import { LoadingState } from '../../components/ui';

export function CafeBusinessSettingsScreen() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [form, setForm] = useState({
    cafeName: '',
    gstin: '',
    fssaiNo: '',
    phone: '',
    address: '',
    tagline: '',
    logoUrl: '',
  });
  const [pendingLogoUri, setPendingLogoUri] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [logoMsg, setLogoMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.settings();
      const data = unwrapData<{ settings?: Record<string, unknown> }>(res.data);
      const s = data.settings ?? {};
      setForm({
        cafeName: String(s.cafeName ?? ''),
        gstin: String(s.gstin ?? ''),
        fssaiNo: String(s.fssaiNo ?? ''),
        phone: String(s.phone ?? ''),
        address: String(s.address ?? ''),
        tagline: String(s.tagline ?? ''),
        logoUrl: String(s.logoUrl ?? ''),
      });
      setPendingLogoUri(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const displayLogoUri = pendingLogoUri ?? (form.logoUrl ? resolvePublicUrl(form.logoUrl) : null);

  async function pickLogo() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setLogoMsg('Allow photo access to upload logo');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.9,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setPendingLogoUri(res.assets[0].uri);
      setLogoMsg(null);
    }
  }

  async function uploadLogo() {
    if (!pendingLogoUri) {
      setLogoMsg('Choose an image first');
      return;
    }
    const name = pendingLogoUri.split('/').pop() ?? `logo-${Date.now()}.jpg`;
    const type = name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
    setUploadingLogo(true);
    setLogoMsg(null);
    try {
      const res = await cafeApi.uploadBrandingLogo({ uri: pendingLogoUri, name, type });
      const data = unwrapData<{ logoUrl?: string }>(res.data);
      const url = data.logoUrl ?? '';
      setForm((f) => ({ ...f, logoUrl: url }));
      setPendingLogoUri(null);
      setLogoMsg('Logo uploaded');
    } catch (e) {
      setLogoMsg(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploadingLogo(false);
    }
  }

  async function removeLogo() {
    setForm((f) => ({ ...f, logoUrl: '' }));
    setPendingLogoUri(null);
    setLogoMsg('Save to apply removal on bills');
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    try {
      await cafeApi.updateSettings({
        cafeName: form.cafeName,
        gstin: form.gstin,
        fssaiNo: form.fssaiNo,
        phone: form.phone,
        address: form.address,
        tagline: form.tagline,
        logoUrl: form.logoUrl || null,
      });
      setSaved(true);
      setLogoMsg(null);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;

  return (
    <AppScreen scroll>
      <Text variant="headlineSmall" style={{ fontWeight: '800' }}>Brand & compliance</Text>
      <Text variant="bodyMedium" style={{ opacity: 0.65, marginBottom: 16 }}>
        Logo, cafe name, GSTIN, FSSAI — shown on bills and desk
      </Text>

      <Card mode="elevated" style={{ marginBottom: 16, borderRadius: 14 }}>
        <Card.Content>
          <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: 12 }}>Company logo</Text>
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            {displayLogoUri ? (
              <Image
                source={{ uri: displayLogoUri }}
                style={{
                  width: 120,
                  height: 120,
                  borderRadius: 16,
                  backgroundColor: '#f1f5f9',
                }}
                resizeMode="contain"
              />
            ) : (
              <View
                style={{
                  width: 120,
                  height: 120,
                  borderRadius: 16,
                  backgroundColor: '#f1f5f9',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text variant="labelSmall" style={{ opacity: 0.45 }}>No logo</Text>
              </View>
            )}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button mode="outlined" icon="image" onPress={() => void pickLogo()} compact>
              Choose image
            </Button>
            {pendingLogoUri ? (
              <Button
                mode="contained"
                loading={uploadingLogo}
                onPress={() => void uploadLogo()}
                compact
              >
                Upload logo
              </Button>
            ) : null}
            {form.logoUrl || pendingLogoUri ? (
              <Button mode="text" onPress={() => void removeLogo()} compact>
                Remove
              </Button>
            ) : null}
          </View>
          {logoMsg ? (
            <Text variant="bodySmall" style={{ marginTop: 8, color: logoMsg.includes('failed') ? '#dc2626' : '#15803d' }}>
              {logoMsg}
            </Text>
          ) : null}
          <Text variant="bodySmall" style={{ marginTop: 8, opacity: 0.5 }}>
            Square PNG or JPG, max 5MB. Uses CDN when configured.
          </Text>
        </Card.Content>
      </Card>

      <Card mode="elevated">
        <Card.Content style={{ gap: 12 }}>
          <TextInput
            label="Cafe / brand name"
            value={form.cafeName}
            onChangeText={(v) => setForm((f) => ({ ...f, cafeName: v }))}
            mode="outlined"
          />
          <TextInput
            label="GSTIN"
            value={form.gstin}
            onChangeText={(v) => setForm((f) => ({ ...f, gstin: v.toUpperCase() }))}
            autoCapitalize="characters"
            mode="outlined"
          />
          <TextInput
            label="FSSAI / food licence no."
            value={form.fssaiNo}
            onChangeText={(v) => setForm((f) => ({ ...f, fssaiNo: v }))}
            mode="outlined"
          />
          <TextInput
            label="Phone"
            value={form.phone}
            onChangeText={(v) => setForm((f) => ({ ...f, phone: v }))}
            keyboardType="phone-pad"
            mode="outlined"
          />
          <TextInput
            label="Address"
            value={form.address}
            onChangeText={(v) => setForm((f) => ({ ...f, address: v }))}
            mode="outlined"
            multiline
          />
          <TextInput
            label="Tagline"
            value={form.tagline}
            onChangeText={(v) => setForm((f) => ({ ...f, tagline: v }))}
            mode="outlined"
          />
          <Button mode="contained" loading={saving} onPress={() => void save()}>
            Save details
          </Button>
          {saved ? <Text variant="bodySmall" style={{ color: '#15803d' }}>Saved</Text> : null}
        </Card.Content>
      </Card>
    </AppScreen>
  );
}
