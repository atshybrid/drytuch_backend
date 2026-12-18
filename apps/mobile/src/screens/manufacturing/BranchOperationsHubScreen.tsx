import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Share, View } from 'react-native';
import { Snackbar } from 'react-native-paper';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { useBranch } from '../../lib/branch-context';
import { fleetOdometerPersistPhotoUri } from '../../lib/fleet-odometer-capture-service';
import { LoadingState } from '../../components/ui';
import { OpsScreen } from '../../features/branch-ops/OpsScreen';
import { monthLogs, taskStats } from '../../features/branch-ops/opsStats';
import { B } from '../../features/branch-ops/theme';
import { EMPTY_OPS_DATA, useOpsAdapter } from '../../features/branch-ops/useOpsAdapter';
import type { SaveLog } from '../../features/branch-ops/types';

export function BranchOperationsHubScreen() {
  const { branch } = useBranch();
  const [snack, setSnack] = useState<string | null>(null);
  const { data, loading, reload, save } = useOpsAdapter(branch?.id, branch?.code ?? branch?.name);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const onPickPhoto = useCallback(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow camera to attach proof photos.');
      return null;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.75, allowsEditing: false });
    if (result.canceled || !result.assets[0]?.uri) return null;
    return fleetOdometerPersistPhotoUri(result.assets[0].uri);
  }, []);

  const onSave = useCallback(
    async (p: SaveLog, taskName: string) => {
      try {
        await save(p);
        setSnack(`Entry saved — ${taskName}`);
      } catch (e) {
        Alert.alert('Could not save', e instanceof Error ? e.message : 'Try again');
        throw e;
      }
    },
    [save],
  );

  const onShare = useCallback(async () => {
    const display = data ?? EMPTY_OPS_DATA;
    const tasks = display.tasks;
    const ss = tasks.map((t) => ({ t, ...taskStats(display, t) }));
    const expected = ss.reduce((a, x) => a + x.expected, 0);
    const done = ss.reduce((a, x) => a + x.done, 0);
    const pct = expected ? Math.round((done / expected) * 100) : 0;
    const logs = monthLogs(display, tasks);
    const photos = logs.reduce((a, x) => a + x.photoCount, 0);
    await Share.share({
      message: `Branch operations — ${display.monthLabel}\n${display.branchCode}\nCompliance: ${pct}% (${done}/${expected} on time)\nLogged this month: ${logs.length} · Photos: ${photos}`,
    });
  }, [data]);

  if (!branch) return <LoadingState message="Select a branch" />;

  const display = data ?? EMPTY_OPS_DATA;

  return (
    <View style={{ flex: 1, backgroundColor: B.bg }}>
      {loading && !display.tasks.length ? (
        <View style={{ position: 'absolute', top: 56, right: 16, zIndex: 2 }}>
          <ActivityIndicator color={B.green} />
        </View>
      ) : null}
      <OpsScreen data={display} onShare={() => void onShare()} onPickPhoto={onPickPhoto} onSave={onSave} />
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={3500}>
        {snack}
      </Snackbar>
    </View>
  );
}
