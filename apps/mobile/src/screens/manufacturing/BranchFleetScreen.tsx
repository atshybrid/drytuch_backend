import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Share, View } from 'react-native';
import { Snackbar } from 'react-native-paper';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useBranch } from '../../lib/branch-context';
import { todayIso } from '../../lib/format';
import {
  fleetOdometerRunOcr,
  fleetOdometerTakePhoto,
} from '../../lib/fleet-odometer-capture-service';
import { LoadingState } from '../../components/ui';
import { FleetScreen } from '../../features/fleet-odometer/FleetScreen';
import { monthTotal } from '../../features/fleet-odometer/fleetStats';
import { EMPTY_FLEET_DATA, useFleetAdapter } from '../../features/fleet-odometer/useFleetAdapter';
import type { SaveReading } from '../../features/fleet-odometer/types';
import { B } from '../../features/fleet-odometer/theme';
import type { BranchStackParamList } from '../../navigation/types';

export function BranchFleetScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchFleet'>>();
  const [entryDate, setEntryDate] = useState(todayIso());
  const [snack, setSnack] = useState<string | null>(null);
  const capturePhotoRef = useRef<string | null>(null);
  const captureOcrRef = useRef('');

  const { data, loading, reload, save } = useFleetAdapter(branch?.id, branch?.code, entryDate);

  useFocusEffect(
    useCallback(() => {
      const saved = route.params?.odometerSaved;
      if (saved) {
        setSnack(`${saved.registrationNo} · ${saved.km.toLocaleString('en-IN')} km saved`);
        navigation.setParams({ odometerSaved: undefined });
      }
      void reload();
    }, [navigation, reload, route.params?.odometerSaved]),
  );

  const monthLabel = new Date(`${data.todayISO}T12:00:00`).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const onCapture = useCallback(async (anchorKm: number) => {
    const uri = await fleetOdometerTakePhoto();
    if (!uri) return [];
    capturePhotoRef.current = uri;
    const { candidates, text } = await fleetOdometerRunOcr(uri, anchorKm);
    captureOcrRef.current = text ?? '';
    return candidates;
  }, []);

  const onSave = useCallback(
    async (r: SaveReading) => {
      let photoUri = capturePhotoRef.current;
      if (!photoUri) {
        photoUri = await fleetOdometerTakePhoto();
        if (!photoUri) {
          throw new Error('Take a dashboard photo before saving');
        }
        capturePhotoRef.current = photoUri;
      }
      await save({ ...r, photoUri, ocrText: captureOcrRef.current });
      capturePhotoRef.current = null;
      captureOcrRef.current = '';
      setSnack('Odometer reading saved');
    },
    [save],
  );

  const onShare = useCallback(async () => {
    const total = monthTotal(data.readings, 'all');
    const todayKm = data.readings
      .filter((x) => x.date === data.todayISO)
      .reduce((a, r) => a + (r.endKm != null ? r.endKm - r.startKm : 0), 0);
    await Share.share({
      message: `Fleet report — ${monthLabel}\n${data.branchCode}\nMonth total: ${total.toLocaleString('en-IN')} km\nToday: ${todayKm.toLocaleString('en-IN')} km`,
    });
  }, [data, monthLabel]);

  if (!branch) return <LoadingState message="Select a branch" />;

  const display = data ?? EMPTY_FLEET_DATA;

  return (
    <View style={{ flex: 1, backgroundColor: B.bg }}>
      {loading && !display.vehicles.length ? (
        <View style={{ position: 'absolute', top: 56, right: 16, zIndex: 2 }}>
          <ActivityIndicator color={B.green} />
        </View>
      ) : null}
      <FleetScreen
        data={display}
        monthLabel={monthLabel}
        onBack={() => navigation.goBack()}
        onShare={() => void onShare()}
        onEntryDateChange={setEntryDate}
        onMaintenance={(v) =>
          navigation.navigate('BranchFleetMaintenance', {
            vehicleId: v.id,
            registrationNo: v.plate,
          })
        }
        onCapture={onCapture}
        onSave={onSave}
      />
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={3500}>
        {snack}
      </Snackbar>
    </View>
  );
}
