import React, { useMemo, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { Button, Icon, IconButton, Menu, Text, useTheme } from 'react-native-paper';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { CafeStackParamList } from '../../navigation/types';
import { resolvePublicUrl } from '../../lib/media-url';
import {
  CafeEmptyState,
  CafeFilterChips,
  CafeInfoBanner,
  CafeMetricGrid,
  CafePageHeader,
  CafeSearchField,
  CafeStatusChip,
  CafeSurfaceCard,
} from './CafeDesignSystem';
import { radius, spacing } from '../../theme/design-tokens';

export type AttendanceStaffRow = {
  id: string;
  name: string;
  role: string;
  photoUrl?: string | null;
  faceDescriptorJson?: unknown;
  attendance: { checkIn?: string; checkOut?: string; notes?: string } | null;
};

type FilterKey = 'all' | 'present' | 'absent' | 'break';

type Props = {
  date: string;
  staff: AttendanceStaffRow[];
  busyId: string | null;
  canManage: boolean;
  navigation: NativeStackNavigationProp<CafeStackParamList>;
  onRefresh: () => void;
  onCheckIn: (staffId: string) => void;
  onCheckOut: (staffId: string) => void;
  onFaceEnroll: (staffId: string) => void;
};

function roleLabel(role: string): string {
  const r = role.toUpperCase();
  if (r.includes('MANAGER')) return 'Manager';
  if (r === 'CASHIER' || r.includes('COUNTER')) return 'Counter staff';
  if (r.includes('KITCHEN')) return 'Kitchen staff';
  if (r.includes('HELPER')) return 'Helper';
  if (r.includes('CLEAN')) return 'Housekeeping';
  return role.replace(/_/g, ' ');
}

function roleBadge(role: string): string {
  const r = role.toUpperCase();
  if (r.includes('MANAGER')) return 'MANAGER';
  if (r === 'CASHIER') return 'COUNTER';
  if (r.includes('KITCHEN')) return 'KITCHEN';
  return r.slice(0, 12);
}

function formatDisplayDate(isoDate: string) {
  if (!isoDate) return 'Today';
  const d = new Date(`${isoDate}T12:00:00+05:30`);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatTimeIst(iso?: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function StaffAttendanceCard({
  row,
  busy,
  canManage,
  onCheckIn,
  onCheckOut,
  onFaceEnroll,
}: {
  row: AttendanceStaffRow;
  busy: boolean;
  canManage: boolean;
  onCheckIn: () => void;
  onCheckOut: () => void;
  onFaceEnroll: () => void;
}) {
  const theme = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const faceOk = Boolean(row.photoUrl && row.faceDescriptorJson);
  const inAt = row.attendance?.checkIn;
  const outAt = row.attendance?.checkOut;
  const present = Boolean(inAt && !outAt);
  const done = Boolean(inAt && outAt);
  const absent = !inAt;
  const photo = resolvePublicUrl(row.photoUrl);

  return (
    <CafeSurfaceCard style={{ padding: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ marginRight: spacing.md }}>
          {photo ? (
            <Image source={{ uri: photo }} style={{ width: 52, height: 52, borderRadius: 26 }} />
          ) : (
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                backgroundColor: theme.colors.surfaceVariant,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontWeight: '800', color: theme.colors.onSurfaceVariant }}>{initials(row.name)}</Text>
            </View>
          )}
          <View
            style={{
              position: 'absolute',
              bottom: 0,
              right: 0,
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: present ? theme.colors.primary : theme.colors.outline,
              borderWidth: 2,
              borderColor: theme.colors.surface,
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: theme.colors.onSurface }}>{row.name}</Text>
          <Text style={{ fontSize: 13, color: theme.colors.onSurfaceVariant, marginTop: 2 }}>{roleLabel(row.role)}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm }}>
            <CafeStatusChip label={roleBadge(row.role)} tone="neutral" icon="shield-account" />
            <CafeStatusChip
              label={faceOk ? 'Face verified' : 'Face not registered'}
              tone={faceOk ? 'success' : 'warning'}
              icon={faceOk ? 'check-circle' : 'face-recognition'}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.md }}>
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: present ? '#22c55e' : theme.colors.outline,
                marginRight: 6,
              }}
            />
            <Text style={{ fontSize: 13, fontWeight: '600', color: theme.colors.onSurface }}>
              {done
                ? `Done · out ${formatTimeIst(outAt)}`
                : present
                  ? `Checked in · ${formatTimeIst(inAt)}`
                  : 'Not checked in'}
            </Text>
          </View>
        </View>
        {canManage ? (
          <Menu
            visible={menuOpen}
            onDismiss={() => setMenuOpen(false)}
            anchor={<IconButton icon="dots-vertical" size={20} onPress={() => setMenuOpen(true)} />}
          >
            <Menu.Item
              onPress={() => {
                setMenuOpen(false);
                onFaceEnroll();
              }}
              title="Upload face photo"
              leadingIcon="camera"
            />
            {!inAt ? (
              <Menu.Item
                onPress={() => {
                  setMenuOpen(false);
                  onCheckIn();
                }}
                title="Manual check in"
                leadingIcon="login"
              />
            ) : null}
            {inAt && !outAt ? (
              <Menu.Item
                onPress={() => {
                  setMenuOpen(false);
                  onCheckOut();
                }}
                title="Manual check out"
                leadingIcon="logout"
              />
            ) : null}
          </Menu>
        ) : null}
      </View>
      {canManage && !done ? (
        <Button
          mode={absent ? 'contained' : 'outlined'}
          loading={busy}
          disabled={busy}
          onPress={absent ? onCheckIn : onCheckOut}
          style={{ marginTop: spacing.md, borderRadius: radius.sm }}
          buttonColor={absent ? theme.colors.primary : undefined}
          textColor={absent ? undefined : theme.colors.error}
        >
          {absent ? 'Check in' : 'Check out'}
        </Button>
      ) : null}
    </CafeSurfaceCard>
  );
}

export function CafeStaffAttendanceDesk({
  date,
  staff,
  busyId,
  canManage,
  navigation,
  onCheckIn,
  onCheckOut,
  onFaceEnroll,
}: Props) {
  const theme = useTheme();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');

  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let onBreak = 0;
    for (const s of staff) {
      const inAt = s.attendance?.checkIn;
      const outAt = s.attendance?.checkOut;
      if (!inAt) absent += 1;
      else if (inAt && !outAt) present += 1;
      else if (s.attendance?.notes?.toLowerCase().includes('break')) onBreak += 1;
    }
    return { present, absent, onBreak, total: staff.length };
  }, [staff]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      const inAt = s.attendance?.checkIn;
      const outAt = s.attendance?.checkOut;
      const present = Boolean(inAt && !outAt);
      const absent = !inAt;
      if (filter === 'present' && !present) return false;
      if (filter === 'absent' && !absent) return false;
      if (filter === 'break') return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        roleLabel(s.role).toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q)
      );
    });
  }, [staff, filter, search]);

  const chipOptions = [
    { key: 'all' as FilterKey, label: `All (${stats.total})` },
    { key: 'present' as FilterKey, label: `Present (${stats.present})` },
    { key: 'absent' as FilterKey, label: `Absent (${stats.absent})` },
    { key: 'break' as FilterKey, label: `On break (${stats.onBreak})` },
  ];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxxl }} keyboardShouldPersistTaps="handled">
      <CafePageHeader
        eyebrow="People · Face self-punch"
        title="Attendance"
        showBack
        trailing={
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: theme.colors.surfaceVariant,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.sm,
            }}
          >
            <Icon source="calendar" size={18} color={theme.colors.onSurfaceVariant} />
            <Text style={{ marginLeft: 6, fontWeight: '700', fontSize: 12, color: theme.colors.onSurface }}>
              {formatDisplayDate(date)}
            </Text>
          </View>
        }
      />

      <CafeMetricGrid
        horizontal
        items={[
          { label: 'Present', value: stats.present, tone: 'success', icon: 'account-group' },
          { label: 'On break', value: stats.onBreak, tone: 'warning', icon: 'coffee' },
          { label: 'Absent', value: stats.absent, tone: 'error', icon: 'account-off' },
          { label: 'Total staff', value: stats.total, tone: 'info', icon: 'account' },
        ]}
      />

      <CafeFilterChips value={filter} options={chipOptions} onChange={setFilter} />

      <CafeSearchField value={search} onChangeText={setSearch} placeholder="Search by name or role…" />

      {filtered.length === 0 ? (
        <CafeEmptyState message="No staff match this filter" />
      ) : (
        filtered.map((s) => (
          <StaffAttendanceCard
            key={s.id}
            row={s}
            busy={busyId === s.id}
            canManage={canManage}
            onCheckIn={() => onCheckIn(s.id)}
            onCheckOut={() => onCheckOut(s.id)}
            onFaceEnroll={() => onFaceEnroll(s.id)}
          />
        ))
      )}

      {canManage ? (
        <CafeInfoBanner
          body="Face attendance: employees check in/out on their phone after you upload a face photo. Use manual check-in here when needed."
          actionLabel="Employee roster & face setup"
          onAction={() => navigation.navigate('CafeStaffEmployees')}
        />
      ) : null}
    </ScrollView>
  );
}
