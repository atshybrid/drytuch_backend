import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { loadExpoLocation } from '../../lib/expo-location-lazy';
import { useNavigation } from '@react-navigation/native';
import { HrmFieldLabel, HrmScreenHeader, HrmTextInput } from '../../components/branch-hrm-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState, PrimaryButton, Screen } from '../../components/ui';

type AttendanceProfile = {
  attendanceGeoEnabled?: boolean;
  attendanceLatitude?: number;
  attendanceLongitude?: number;
  attendanceGeofenceRadiusM?: number;
  attendanceFaceRequired?: boolean;
  attendanceQuickPunch?: boolean;
};

export function BranchAttendanceSettingsScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [geoEnabled, setGeoEnabled] = useState(false);
  const [faceRequired, setFaceRequired] = useState(false);
  const [quickPunch, setQuickPunch] = useState(true);
  const [radius, setRadius] = useState('100');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');

  useEffect(() => {
    void (async () => {
      if (!branch) return;
      setLoading(true);
      try {
        const res = await manufacturingApi.getRetailBranch(branch.id);
        const data = unwrapData<{ branch?: Record<string, unknown> }>(res.data);
        const profile = (data.branch?.branchProfile ?? {}) as AttendanceProfile;
        setGeoEnabled(profile.attendanceGeoEnabled === true);
        setFaceRequired(profile.attendanceFaceRequired === true);
        setQuickPunch(profile.attendanceQuickPunch !== false);
        setRadius(String(profile.attendanceGeofenceRadiusM ?? 100));
        if (profile.attendanceLatitude != null) setLat(String(profile.attendanceLatitude));
        if (profile.attendanceLongitude != null) setLng(String(profile.attendanceLongitude));
      } finally {
        setLoading(false);
      }
    })();
  }, [branch]);

  const useCurrentGps = async () => {
    const Location = await loadExpoLocation();
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow location to set branch attendance point.');
      return;
    }
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    setLat(String(pos.coords.latitude));
    setLng(String(pos.coords.longitude));
    setGeoEnabled(true);
  };

  const save = async () => {
    if (!branch) return;
    setSaving(true);
    try {
      await manufacturingApi.updateRetailBranchProfile(branch.id, {
        attendanceGeoEnabled: geoEnabled,
        attendanceFaceRequired: faceRequired,
        attendanceQuickPunch: quickPunch,
        attendanceGeofenceRadiusM: Number(radius) || 100,
        attendanceLatitude: lat.trim() ? Number(lat) : undefined,
        attendanceLongitude: lng.trim() ? Number(lng) : undefined,
      });
      Alert.alert('Saved', 'Attendance settings updated for this branch.');
      navigation.goBack();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState message="Loading settings…" />;

  return (
    <Screen scroll style={tradeDeskScreenStyle()}>
      <HrmScreenHeader
        title="Attendance settings"
        subtitle={branch?.name}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.row}>
        <Text style={styles.rowLabel}>Geofence (GPS radius)</Text>
        <Switch value={geoEnabled} onValueChange={setGeoEnabled} trackColor={{ true: TRADE_DESK.forest }} />
      </View>
      <Text style={styles.hint}>
        When enabled, face and mobile punches must be within the radius of the branch point.
      </Text>

      <View style={styles.row}>
        <Text style={styles.rowLabel}>Require face match</Text>
        <Switch value={faceRequired} onValueChange={setFaceRequired} trackColor={{ true: TRADE_DESK.forest }} />
      </View>
      <Text style={styles.hint}>
        When off, punch can use GPS only (manager can still use manual punch). Face enroll is still recommended for audit.
      </Text>

      <View style={styles.row}>
        <Text style={styles.rowLabel}>Quick punch (recommended)</Text>
        <Switch value={quickPunch} onValueChange={setQuickPunch} trackColor={{ true: TRADE_DESK.forest }} />
      </View>
      <Text style={styles.hint}>
        One selfie — no blink, head turn, or voice prompts. Still verifies face when enrolled.
      </Text>

      <HrmFieldLabel>Radius (meters)</HrmFieldLabel>
      <HrmTextInput value={radius} onChangeText={setRadius} keyboardType="number-pad" placeholder="100" />

      <HrmFieldLabel>Branch latitude</HrmFieldLabel>
      <HrmTextInput value={lat} onChangeText={setLat} keyboardType="decimal-pad" placeholder="12.9716" />

      <HrmFieldLabel>Branch longitude</HrmFieldLabel>
      <HrmTextInput value={lng} onChangeText={setLng} keyboardType="decimal-pad" placeholder="77.5946" />

      <Pressable onPress={() => void useCurrentGps()} style={styles.gpsBtn}>
        <Text style={{ fontWeight: '800', color: TRADE_DESK.forest }}>Use current device location</Text>
      </Pressable>

      <PrimaryButton label={saving ? 'Saving…' : 'Save settings'} onPress={save} loading={saving} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: TRADE_DESK.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 14,
    marginBottom: 8,
  },
  rowLabel: { fontWeight: '800', color: TRADE_DESK.text, flex: 1, paddingRight: 12 },
  hint: { fontSize: 12, color: TRADE_DESK.muted, marginBottom: 12 },
  gpsBtn: {
    alignItems: 'center',
    padding: 14,
    marginVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRADE_DESK.forest,
    backgroundColor: '#F0FDF4',
  },
});
