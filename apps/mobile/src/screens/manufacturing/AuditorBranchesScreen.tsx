import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { manufacturingApi } from '../../lib/api';
import { useAuditorDesk } from '../../lib/auditor-context';
import { LoadingState, Screen } from '../../components/ui';
import { TRADE_DESK } from '../../components/branch-trade-dashboard-ui';
import { spacing } from '../../theme/design-tokens';
import type { AuditorStackParamList } from '../../navigation/types';

export function AuditorBranchesScreen() {
  const { desk, loading, refresh } = useAuditorDesk();
  const nav = useNavigation<NativeStackNavigationProp<AuditorStackParamList>>();
  const [busy, setBusy] = useState<string | null>(null);

  const start = async (branchId: string, name: string) => {
    setBusy(branchId);
    try {
      let latitude: number | undefined;
      let longitude: number | undefined;
      const locPerm = await Location.requestForegroundPermissionsAsync();
      if (locPerm.granted) {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        latitude = pos.coords.latitude;
        longitude = pos.coords.longitude;
      }
      const res = await manufacturingApi.branchAuditorStartAudit(branchId, {
        latitude,
        longitude,
        notes: 'Visit punch',
      });
      const auditId = (res as { audit?: { id?: string } })?.audit?.id;
      await refresh();
      if (auditId) {
        nav.navigate('AuditorAuditDetail', { branchId, auditId, branchName: name });
      } else {
        Alert.alert('Started', 'Audit created — open from My audits');
      }
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not start audit');
    } finally {
      setBusy(null);
    }
  };

  if (loading && !desk) return <LoadingState message="Loading branches…" />;

  return (
    <Screen scroll>
      <View style={{ padding: spacing.lg, gap: spacing.sm }}>
        <Text style={{ fontSize: 18, fontWeight: '700', color: TRADE_DESK.text }}>Branches to audit</Text>
        {(desk?.branches ?? []).map((b) => (
          <Pressable
            key={b.id}
            disabled={busy === b.id}
            onPress={() => void start(b.id, b.name)}
            style={{
              backgroundColor: TRADE_DESK.card,
              borderRadius: 12,
              padding: spacing.md,
              borderWidth: 1,
              borderColor: TRADE_DESK.border,
              opacity: busy === b.id ? 0.6 : 1,
            }}
          >
            <Text style={{ fontWeight: '600', color: TRADE_DESK.text }}>{b.name}</Text>
            <Text style={{ color: TRADE_DESK.muted, fontSize: 12 }}>{b.code} · Tap to punch visit & open count</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
