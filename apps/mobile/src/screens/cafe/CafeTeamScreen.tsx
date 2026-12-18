import React, { useCallback, useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Menu, Modal, Portal, Snackbar, Text, TextInput, useTheme } from 'react-native-paper';
import { cafeApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { AppScreen, RefreshControl } from '../../components/ui/AppScreen';
import { LoadingState } from '../../components/ui';
import {
  CafeFilterChips,
  CafePageHeader,
  CafeSearchField,
  CafeStatusChip,
  CafeSurfaceCard,
} from '../../components/cafe/CafeDesignSystem';
import { spacing } from '../../theme/design-tokens';

const ROLE_OPTIONS = [
  { code: 'TENANT_ADMIN', label: 'Cafe admin', hint: 'Web + team + settings' },
  { code: 'CAFE_MANAGER', label: 'Manager', hint: 'Ops, cash, purchases' },
  { code: 'CAFE_COUNTER', label: 'Counter', hint: 'Billing & passes' },
  { code: 'CAFE_KITCHEN', label: 'Kitchen', hint: 'KOT board only' },
] as const;

type TeamUser = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  roleCodes: string[];
};

function roleLabel(code: string) {
  return ROLE_OPTIONS.find((r) => r.code === code)?.label ?? code.replace(/_/g, ' ');
}

export function CafeTeamScreen() {
  const theme = useTheme();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string | null>(null);

  const [roleMenu, setRoleMenu] = useState(false);
  const [roleCode, setRoleCode] = useState<(typeof ROLE_OPTIONS)[number]['code']>('CAFE_COUNTER');
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
    mpin: '1357',
  });
  const [saving, setSaving] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);

  const [editUser, setEditUser] = useState<TeamUser | null>(null);
  const [editRoleMenu, setEditRoleMenu] = useState(false);
  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    mobile: '',
    mpin: '',
    roleCode: 'CAFE_COUNTER' as string,
  });
  const [updating, setUpdating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await cafeApi.listTeamUsers();
      const data = unwrapData<{
        users?: Array<{
          id: string;
          email: string;
          firstName: string;
          lastName?: string;
          mobile: string;
          roles: Array<{ code: string }>;
        }>;
      }>(res.data);
      setUsers(
        (data.users ?? []).map((u) => ({
          id: u.id,
          name: `${u.firstName} ${u.lastName ?? ''}`.trim(),
          email: u.email,
          mobile: u.mobile,
          roleCodes: (u.roles ?? []).map((r) => r.code),
        })),
      );
    } catch {
      setUsers([]);
      setSnack('Could not load team');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && !u.roleCodes.includes(roleFilter)) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.mobile.includes(q) ||
        u.roleCodes.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [users, query, roleFilter]);

  async function invite() {
    if (!form.firstName.trim() || !form.email.trim() || form.mobile.length < 10) {
      setSnack('Name, email, and 10-digit mobile required');
      return;
    }
    setSaving(true);
    try {
      await cafeApi.inviteTeamMember({
        ...form,
        roleCode,
        password: 'Staff@12345',
      });
      setSnack('Login created — mobile + MPIN');
      setForm({ firstName: '', lastName: '', email: '', mobile: '', mpin: '1357' });
      await load();
    } catch (e) {
      setSnack(e instanceof Error ? e.message : 'Invite failed');
    } finally {
      setSaving(false);
    }
  }

  function openEdit(u: TeamUser) {
    const parts = u.name.split(/\s+/);
    setEditUser(u);
    setEditForm({
      firstName: parts[0] ?? '',
      lastName: parts.slice(1).join(' '),
      email: u.email,
      mobile: u.mobile,
      mpin: '',
      roleCode: u.roleCodes[0] ?? 'CAFE_COUNTER',
    });
  }

  async function saveEdit() {
    if (!editUser) return;
    setUpdating(true);
    try {
      await cafeApi.updateTeamMember(editUser.id, {
        firstName: editForm.firstName,
        lastName: editForm.lastName,
        email: editForm.email,
        mobile: editForm.mobile,
        roleCode: editForm.roleCode,
        ...(editForm.mpin ? { mpin: editForm.mpin } : {}),
      });
      setSnack('User updated');
      setEditUser(null);
      await load();
    } catch (e) {
      setSnack(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setUpdating(false);
    }
  }

  function confirmRemove(u: TeamUser) {
    Alert.alert('Remove login?', `${u.name} (${u.mobile}) will lose app access.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await cafeApi.removeTeamMember(u.id);
              setSnack('Access removed');
              await load();
            } catch (e) {
              setSnack(e instanceof Error ? e.message : 'Remove failed');
            }
          })();
        },
      },
    ]);
  }

  const roleHint = ROLE_OPTIONS.find((r) => r.code === roleCode);

  if (loading && users.length === 0) return <LoadingState />;

  return (
    <AppScreen scroll refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} />}>
      <CafePageHeader
        large
        title="Team & roles"
        subtitle="Add Manager, Counter, Kitchen, or admin logins — same as web cafe admin"
      />

      <CafeSurfaceCard style={{ marginBottom: spacing.lg, padding: spacing.lg }}>
        <Text style={{ fontWeight: '800', fontSize: 16, marginBottom: spacing.sm }}>New login</Text>
        <View style={{ gap: spacing.sm }}>
          <TextInput
            label="First name"
            value={form.firstName}
            onChangeText={(v) => setForm((f) => ({ ...f, firstName: v }))}
            mode="outlined"
            dense
          />
          <TextInput
            label="Last name"
            value={form.lastName}
            onChangeText={(v) => setForm((f) => ({ ...f, lastName: v }))}
            mode="outlined"
            dense
          />
          <TextInput
            label="Mobile"
            value={form.mobile}
            onChangeText={(v) => setForm((f) => ({ ...f, mobile: v.replace(/\D/g, '').slice(0, 10) }))}
            keyboardType="phone-pad"
            mode="outlined"
            dense
          />
          <TextInput
            label="Email"
            value={form.email}
            onChangeText={(v) => setForm((f) => ({ ...f, email: v }))}
            keyboardType="email-address"
            autoCapitalize="none"
            mode="outlined"
            dense
          />
          <TextInput
            label="MPIN (4 digits)"
            value={form.mpin}
            onChangeText={(v) => setForm((f) => ({ ...f, mpin: v.replace(/\D/g, '').slice(0, 4) }))}
            keyboardType="number-pad"
            mode="outlined"
            dense
          />
          <Menu
            visible={roleMenu}
            onDismiss={() => setRoleMenu(false)}
            anchor={
              <Button mode="outlined" onPress={() => setRoleMenu(true)} style={{ alignSelf: 'flex-start' }}>
                Role: {roleHint?.label ?? roleCode}
              </Button>
            }
          >
            {ROLE_OPTIONS.map((r) => (
              <Menu.Item
                key={r.code}
                onPress={() => {
                  setRoleCode(r.code);
                  setRoleMenu(false);
                }}
                title={`${r.label} — ${r.hint}`}
              />
            ))}
          </Menu>
          {roleHint ? (
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {roleHint.hint}
            </Text>
          ) : null}
          <Button mode="contained" loading={saving} onPress={() => void invite()}>
            Add employee
          </Button>
        </View>
      </CafeSurfaceCard>

      <CafeSearchField value={query} onChangeText={setQuery} placeholder="Search name or mobile" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        <CafeFilterChips
          options={[
            { key: 'all', label: 'All' },
            ...ROLE_OPTIONS.map((r) => ({ key: r.code, label: r.label })),
          ]}
          value={roleFilter ?? 'all'}
          onChange={(k) => setRoleFilter(k === 'all' ? null : k)}
        />
      </ScrollView>

      <Text style={{ fontWeight: '800', marginBottom: spacing.sm }}>Active logins ({filtered.length})</Text>
      <View style={{ gap: spacing.sm, paddingBottom: spacing.xl }}>
        {filtered.map((u) => (
          <CafeSurfaceCard key={u.id} style={{ padding: spacing.lg }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1, paddingRight: spacing.sm }}>
                <Text style={{ fontSize: 17, fontWeight: '800' }}>{u.name}</Text>
                <Text style={{ fontFamily: 'monospace', opacity: 0.75, marginTop: 2 }}>{u.mobile}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm }}>
                  {u.roleCodes.map((c) => (
                    <CafeStatusChip key={c} label={roleLabel(c)} tone="neutral" />
                  ))}
                </View>
              </View>
              <View style={{ gap: 6 }}>
                <Button mode="outlined" compact onPress={() => openEdit(u)}>
                  Edit
                </Button>
                <Button mode="text" compact textColor={theme.colors.error} onPress={() => confirmRemove(u)}>
                  Remove
                </Button>
              </View>
            </View>
          </CafeSurfaceCard>
        ))}
      </View>

      <Portal>
        <Modal visible={!!editUser} onDismiss={() => setEditUser(null)} contentContainerStyle={{
          margin: spacing.lg,
          padding: spacing.lg,
          borderRadius: 16,
          backgroundColor: theme.colors.surface,
        }}>
          <Text style={{ fontWeight: '800', fontSize: 18, marginBottom: spacing.md }}>Edit login</Text>
          <View style={{ gap: spacing.sm }}>
            <Menu
              visible={editRoleMenu}
              onDismiss={() => setEditRoleMenu(false)}
              anchor={
                <Button mode="outlined" onPress={() => setEditRoleMenu(true)}>
                  Role: {roleLabel(editForm.roleCode)}
                </Button>
              }
            >
              {ROLE_OPTIONS.map((r) => (
                <Menu.Item
                  key={r.code}
                  title={`${r.label} — ${r.hint}`}
                  onPress={() => {
                    setEditForm((f) => ({ ...f, roleCode: r.code }));
                    setEditRoleMenu(false);
                  }}
                />
              ))}
            </Menu>
            <TextInput
              label="First name"
              value={editForm.firstName}
              onChangeText={(v) => setEditForm((f) => ({ ...f, firstName: v }))}
              mode="outlined"
              dense
            />
            <TextInput
              label="Last name"
              value={editForm.lastName}
              onChangeText={(v) => setEditForm((f) => ({ ...f, lastName: v }))}
              mode="outlined"
              dense
            />
            <TextInput
              label="Email"
              value={editForm.email}
              onChangeText={(v) => setEditForm((f) => ({ ...f, email: v }))}
              mode="outlined"
              dense
            />
            <TextInput
              label="Mobile"
              value={editForm.mobile}
              onChangeText={(v) => setEditForm((f) => ({ ...f, mobile: v.replace(/\D/g, '').slice(0, 10) }))}
              mode="outlined"
              dense
            />
            <TextInput
              label="New MPIN (optional)"
              value={editForm.mpin}
              onChangeText={(v) => setEditForm((f) => ({ ...f, mpin: v.replace(/\D/g, '').slice(0, 6) }))}
              mode="outlined"
              dense
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              <Button mode="contained" loading={updating} onPress={() => void saveEdit()} style={{ flex: 1 }}>
                Save
              </Button>
              <Button mode="outlined" onPress={() => setEditUser(null)} style={{ flex: 1 }}>
                Cancel
              </Button>
            </View>
          </View>
        </Modal>
      </Portal>

      <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={2800}>
        {snack}
      </Snackbar>
    </AppScreen>
  );
}
