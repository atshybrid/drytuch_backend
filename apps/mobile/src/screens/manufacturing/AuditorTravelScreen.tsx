import React, { useCallback, useState } from 'react';
import { Alert, Image, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { manufacturingApi } from '../../lib/api';
import { API_BASE_URL } from '../../config';
import { useAuditorDesk } from '../../lib/auditor-context';
import { Screen } from '../../components/ui';
import { TRADE_DESK } from '../../components/branch-trade-dashboard-ui';
import { spacing } from '../../theme/design-tokens';
import { formatInr } from '../../lib/format';

export function AuditorTravelScreen() {
  const { desk } = useAuditorDesk();
  const [ta, setTa] = useState('');
  const [da, setDa] = useState('');
  const [km, setKm] = useState('');
  const [notes, setNotes] = useState('');
  const [branchId, setBranchId] = useState('');
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);

  const load = useCallback(async () => {
    const res = await manufacturingApi.branchAuditorTravelClaims();
    setHistory((res as { claims?: Array<Record<string, unknown>> }).claims ?? []);
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const attachProof = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera', 'Allow camera to attach bill or receipt');
      return;
    }
    const shot = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (shot.canceled || !shot.assets[0]) return;
    const asset = shot.assets[0];
    setUploading(true);
    try {
      const res = await manufacturingApi.branchAuditorTravelProofUpload({
        uri: asset.uri,
        name: 'travel-proof.jpg',
        type: 'image/jpeg',
      });
      const url = (res as { proofUrl?: string }).proofUrl ?? null;
      setProofUrl(url);
    } catch (e) {
      Alert.alert('Upload failed', e instanceof Error ? e.message : 'Try again');
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    try {
      await manufacturingApi.branchAuditorSaveTravelClaim({
        retailBranchId: branchId || undefined,
        taAmount: Number(ta) || 0,
        daAmount: Number(da) || 0,
        distanceKm: km ? Number(km) : undefined,
        notes,
        proofUrl: proofUrl ?? undefined,
        submit: true,
      });
      Alert.alert('Submitted', 'TA/DA sent for accounts approval');
      setTa('');
      setDa('');
      setKm('');
      setNotes('');
      setProofUrl(null);
      await load();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Failed');
    }
  };

  const branches = desk?.branches ?? [];

  const proofUri = proofUrl
    ? proofUrl.startsWith('http')
      ? proofUrl
      : `${API_BASE_URL}${proofUrl}`
    : null;

  return (
    <Screen scroll>
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <Text style={{ fontSize: 18, fontWeight: '700' }}>TA / DA claim</Text>
        <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>Visited branch (optional)</Text>
        {branches.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => setBranchId(b.id)}
            style={{
              padding: 10,
              borderRadius: 8,
              backgroundColor: branchId === b.id ? '#d1fae5' : '#f5f5f4',
            }}
          >
            <Text>{b.name}</Text>
          </Pressable>
        ))}
        <TextInput placeholder="Travel allowance (TA) ₹" keyboardType="decimal-pad" value={ta} onChangeText={setTa} style={inputStyle} />
        <TextInput placeholder="Daily allowance (DA) ₹" keyboardType="decimal-pad" value={da} onChangeText={setDa} style={inputStyle} />
        <TextInput placeholder="Distance km" keyboardType="decimal-pad" value={km} onChangeText={setKm} style={inputStyle} />
        <TextInput placeholder="Notes" value={notes} onChangeText={setNotes} style={inputStyle} />
        <Pressable
          onPress={() => void attachProof()}
          disabled={uploading}
          style={{ paddingVertical: 10, opacity: uploading ? 0.6 : 1 }}
        >
          <Text style={{ color: '#047857', fontWeight: '600' }}>
            {proofUrl ? 'Replace receipt photo' : 'Attach receipt / bill photo'}
          </Text>
        </Pressable>
        {proofUri ? (
          <Image source={{ uri: proofUri }} style={{ width: '100%', height: 140, borderRadius: 10 }} resizeMode="cover" />
        ) : null}
        <Pressable onPress={() => void submit()} style={{ backgroundColor: '#059669', padding: 14, borderRadius: 10 }}>
          <Text style={{ color: '#fff', textAlign: 'center', fontWeight: '700' }}>Submit claim</Text>
        </Pressable>

        <Text style={{ fontWeight: '700', marginTop: spacing.md }}>Recent claims</Text>
        {history.map((c) => (
          <View key={String(c.id)} style={{ padding: spacing.sm, borderBottomWidth: 1, borderColor: TRADE_DESK.border }}>
            <Text>{String(c.claimDate)} · {String(c.status)}</Text>
            <Text style={{ color: TRADE_DESK.muted }}>
              {formatInr(Number(c.taAmount))} + {formatInr(Number(c.daAmount))}
            </Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const inputStyle = {
  borderWidth: 1,
  borderColor: TRADE_DESK.border,
  borderRadius: 10,
  padding: 12,
  backgroundColor: '#fff',
};
