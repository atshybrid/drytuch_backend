import React, { useCallback, useState } from 'react';
import { Image, View } from 'react-native';
import { RouteProp, useFocusEffect, useRoute } from '@react-navigation/native';
import { Button, Card, Menu, Snackbar, Switch, Text, TextInput } from 'react-native-paper';
import { uploadStaffFaceEnrollment } from '../../../lib/cafe-staff-face-photo';
import { resolvePublicUrl } from '../../../lib/media-url';
import { cafeApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { AppScreen } from '../../../components/ui/AppScreen';
import { LoadingState } from '../../../components/ui';
import { CafeStackParamList } from '../../../navigation/types';

type Route = RouteProp<CafeStackParamList, 'CafeStaffEmployeeForm'>;

const ROSTER_ROLES = [
  { value: 'CASHIER', label: 'Cashier / counter' },
  { value: 'KITCHEN', label: 'Kitchen staff' },
  { value: 'MANAGER', label: 'Shift manager' },
  { value: 'CLEANER', label: 'Housekeeping' },
  { value: 'OTHER', label: 'Other' },
] as const;

export function CafeStaffEmployeeFormScreen() {
  const route = useRoute<Route>();
  const staffId = route.params?.staffId;

  const [loading, setLoading] = useState(!!staffId);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [role, setRole] = useState('CASHIER');
  const [wageType, setWageType] = useState<'MONTHLY' | 'DAILY'>('MONTHLY');
  const [baseSalary, setBaseSalary] = useState('');
  const [dailyWage, setDailyWage] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [wageMenu, setWageMenu] = useState(false);
  const [roleMenu, setRoleMenu] = useState(false);
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [faceEnrolled, setFaceEnrolled] = useState(false);
  const [uploadingFace, setUploadingFace] = useState(false);

  const roleLabel = ROSTER_ROLES.find((r) => r.value === role)?.label ?? role;

  const load = useCallback(async () => {
    if (!staffId) return;
    setLoading(true);
    try {
      const res = await cafeApi.listStaff();
      const data = unwrapData<{ staff?: Array<Record<string, unknown>> }>(res.data);
      const s = (data.staff ?? []).find((x) => String(x.id) === staffId);
      if (s) {
        setName(String(s.name ?? ''));
        setMobile(String(s.mobile ?? ''));
        setRole(String(s.role ?? 'CASHIER'));
        const wt = String(s.wageType ?? 'MONTHLY') === 'DAILY' ? 'DAILY' : 'MONTHLY';
        setWageType(wt);
        setBaseSalary(s.baseSalary != null ? String(s.baseSalary) : '');
        setDailyWage(s.dailyWage != null ? String(s.dailyWage) : '');
        setIsActive(s.isActive !== false);
        setPhotoUrl(s.photoUrl != null ? String(s.photoUrl) : null);
        setFaceEnrolled(Boolean(s.photoUrl && s.faceDescriptorJson));
      }
    } finally {
      setLoading(false);
    }
  }, [staffId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      setSnack('Name is required');
      return;
    }
    const m = mobile.replace(/\D/g, '');
    if (m && m.length !== 10) {
      setSnack('Mobile must be 10 digits (or leave empty)');
      return;
    }
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        name: trimmed,
        mobile: m || undefined,
        role,
        wageType,
      };
      if (wageType === 'MONTHLY') {
        const sal = Number(baseSalary);
        if (!Number.isFinite(sal) || sal < 0) {
          setSnack('Enter monthly salary');
          setSaving(false);
          return;
        }
        body.baseSalary = sal;
      } else {
        const d = Number(dailyWage);
        if (!Number.isFinite(d) || d < 0) {
          setSnack('Enter daily wage');
          setSaving(false);
          return;
        }
        body.dailyWage = d;
      }
      if (staffId) {
        body.isActive = isActive;
        await cafeApi.updateStaff(staffId, body);
      } else {
        await cafeApi.createStaff(body as Parameters<typeof cafeApi.createStaff>[0]);
      }
      setSnack('Saved');
    } catch {
      setSnack('Could not save employee');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState />;

  return (
    <AppScreen scroll>
      <Card mode="outlined" style={{ marginBottom: 16, backgroundColor: '#f8fafc' }}>
        <Card.Content>
          <Text variant="titleSmall" style={{ fontWeight: '800' }}>Payroll roster</Text>
          <Text variant="bodySmall" style={{ marginTop: 4, opacity: 0.75 }}>
            For attendance & salary runs. App login (MPIN) is separate — use More → Team & roles to invite counter/kitchen/manager users.
          </Text>
        </Card.Content>
      </Card>
      <TextInput label="Full name" value={name} onChangeText={setName} mode="outlined" style={{ marginBottom: 12 }} />
      <TextInput
        label="Mobile (10 digits)"
        value={mobile}
        onChangeText={(t) => setMobile(t.replace(/\D/g, '').slice(0, 10))}
        keyboardType="phone-pad"
        mode="outlined"
        style={{ marginBottom: 12 }}
      />
      <Menu
        visible={roleMenu}
        onDismiss={() => setRoleMenu(false)}
        anchor={
          <Button mode="outlined" onPress={() => setRoleMenu(true)} style={{ marginBottom: 12 }}>
            Job role: {roleLabel}
          </Button>
        }
      >
        {ROSTER_ROLES.map((r) => (
          <Menu.Item
            key={r.value}
            onPress={() => {
              setRole(r.value);
              setRoleMenu(false);
            }}
            title={r.label}
          />
        ))}
      </Menu>
      <Menu
        visible={wageMenu}
        onDismiss={() => setWageMenu(false)}
        anchor={
          <Button mode="outlined" onPress={() => setWageMenu(true)} style={{ marginBottom: 12 }}>
            Pay type: {wageType === 'MONTHLY' ? 'Monthly salary' : 'Daily wage'}
          </Button>
        }
      >
        <Menu.Item onPress={() => { setWageType('MONTHLY'); setWageMenu(false); }} title="Monthly salary" />
        <Menu.Item onPress={() => { setWageType('DAILY'); setWageMenu(false); }} title="Daily wage" />
      </Menu>
      {wageType === 'MONTHLY' ? (
        <TextInput label="Base salary (₹/month)" value={baseSalary} onChangeText={setBaseSalary} keyboardType="decimal-pad" mode="outlined" style={{ marginBottom: 12 }} />
      ) : (
        <TextInput label="Daily wage (₹)" value={dailyWage} onChangeText={setDailyWage} keyboardType="decimal-pad" mode="outlined" style={{ marginBottom: 12 }} />
      )}
      {staffId ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <Text>Active on roster</Text>
          <Switch value={isActive} onValueChange={setIsActive} />
        </View>
      ) : null}
      {staffId ? (
        <Card mode="outlined" style={{ marginBottom: 16, backgroundColor: '#f0fdf4' }}>
          <Card.Content>
            <Text variant="titleSmall" style={{ fontWeight: '800', marginBottom: 8 }}>
              Face attendance enrollment
            </Text>
            <Text variant="bodySmall" style={{ opacity: 0.75, marginBottom: 12 }}>
              Front-facing photo in good light. Employee mobile on roster must match their login. They check in/out from
              Desk → My attendance.
            </Text>
            {resolvePublicUrl(photoUrl) ? (
              <Image
                source={{ uri: resolvePublicUrl(photoUrl)! }}
                style={{ width: 120, height: 150, borderRadius: 12, marginBottom: 12, alignSelf: 'center' }}
                resizeMode="cover"
              />
            ) : null}
            <Text variant="labelMedium" style={{ marginBottom: 8, color: faceEnrolled ? '#15803d' : '#c2410c' }}>
              {faceEnrolled
                ? 'Face approved — self punch enabled'
                : 'No approved face — submit photo, admin approves'}
            </Text>
            <Button
              mode="contained-tonal"
              icon="face-recognition"
              loading={uploadingFace}
              onPress={() => {
                void (async () => {
                  setUploadingFace(true);
                  try {
                    const url = await uploadStaffFaceEnrollment(staffId);
                    if (url) {
                      setPhotoUrl(url);
                      setFaceEnrolled(true);
                      setSnack('Face photo saved');
                    }
                  } catch {
                    setSnack('Face upload failed');
                  } finally {
                    setUploadingFace(false);
                  }
                })();
              }}
            >
              {faceEnrolled ? 'Retake face photo' : 'Upload face photo'}
            </Button>
          </Card.Content>
        </Card>
      ) : (
        <Text variant="bodySmall" style={{ marginBottom: 16, opacity: 0.65 }}>
          Save the employee first, then upload their face photo for attendance.
        </Text>
      )}
      <Button mode="contained" loading={saving} onPress={() => void save()}>
        {staffId ? 'Update employee' : 'Add to roster'}
      </Button>
      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2500}>{snack}</Snackbar>
    </AppScreen>
  );
}
