import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Banner, ConfirmSheet, EmptyState, toast } from '../ui';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { getHrAdminShellMode } from '../permissions';
import { useAuth } from '../../../lib/auth-context';
import { HrShell } from '../HrShell';
import {
  type HrmRoleItem,
  type LeavePolicyItem,
  type LeaveTypeItem,
  parseLeavePolicies,
  policySearchHaystack,
} from '../hr-leave-policy.util';
import {
  HrLeavePoliciesActionRow,
  HrLeavePoliciesList,
  HrLeavePoliciesTopBar,
  HrLeavePolicyCard,
  HrLeaveRoleMappingRow,
} from '../ui/hr-leave-policies-screen-ui';
import {
  HrLeavePoliciesSectionTitle,
  HrLeavePolicyEditSheet,
  HrLeaveRolePolicySheet,
} from '../ui/hr-leave-policy-sheets';
import { B } from '../theme';

export function HrLeavePoliciesScreen() {
  const navigation = useNavigation();
  const { user } = useAuth();
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [policies, setPolicies] = useState<LeavePolicyItem[]>([]);
  const [types, setTypes] = useState<LeaveTypeItem[]>([]);
  const [roles, setRoles] = useState<HrmRoleItem[]>([]);
  const [search, setSearch] = useState('');
  const [initOpen, setInitOpen] = useState(false);
  const [editMode, setEditMode] = useState<'create' | 'edit' | null>(null);
  const [editPolicy, setEditPolicy] = useState<LeavePolicyItem | undefined>();
  const [rolePick, setRolePick] = useState<HrmRoleItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [pRes, tRes, rRes] = await Promise.all([
        manufacturingApi.hrmLeavePolicies(),
        manufacturingApi.hrmLeaveTypes(),
        manufacturingApi.hrmRoles(),
      ]);
      setPolicies(
        parseLeavePolicies(unwrapData<{ policies?: Array<Record<string, unknown>> }>(pRes.data)?.policies),
      );
      const t = unwrapData<{ types?: Array<Record<string, unknown>> }>(tRes.data)?.types ?? [];
      setTypes(
        t.map((x) => ({
          id: String(x.id),
          code: String(x.code ?? ''),
          name: String(x.name ?? x.code ?? ''),
          annualDays: x.annualDays != null ? Number(x.annualDays) : undefined,
        })),
      );
      const r = unwrapData<{ roles?: Array<Record<string, unknown>> }>(rRes.data)?.roles ?? [];
      setRoles(
        r
          .map((x) => ({ code: String(x.code), name: String(x.name ?? x.code) }))
          .filter((x) => x.code.startsWith('MFG_')),
      );
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load leave policies');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const policyByRole = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of policies) {
      for (const r of p.roleRules) m.set(r.roleCode, p.id);
    }
    return m;
  }, [policies]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return policies;
    return policies.filter((p) => policySearchHaystack(p).includes(q));
  }, [policies, search]);

  const openCreate = () => {
    setEditPolicy(undefined);
    setEditMode('create');
  };

  const openEdit = (p: LeavePolicyItem) => {
    setEditPolicy(p);
    setEditMode('edit');
  };

  const savePolicy = async (payload: {
    code?: string;
    name: string;
    description?: string;
    isDefault: boolean;
    lines: { leaveTypeId: string; annualDays: number }[];
  }) => {
    if (editMode === 'create') {
      await manufacturingApi.hrmSaveLeavePolicy({
        code: payload.code,
        name: payload.name,
        description: payload.description,
        isDefault: payload.isDefault,
        lines: payload.lines,
      });
      toast('Policy created');
    } else if (editPolicy) {
      await manufacturingApi.hrmSaveLeavePolicy(
        {
          name: payload.name,
          description: payload.description,
          isDefault: payload.isDefault,
          lines: payload.lines,
        },
        editPolicy.id,
      );
      toast('Policy updated');
    }
    await load();
  };

  const assignRole = async (policyId: string) => {
    if (!rolePick) return;
    await manufacturingApi.hrmSetLeavePolicyRoleRule({
      roleCode: rolePick.code,
      policyId,
    });
    toast('Role mapping saved');
    await load();
  };

  const listHeader = (
    <>
      <HrLeavePoliciesActionRow canEdit={canEdit} onAdd={openCreate} onInit={() => setInitOpen(true)} />
      {loadError ? (
        <View style={{ paddingBottom: 8 }}>
          <Banner kind="warn" title="Could not load" body={loadError} onPress={() => void load()} />
        </View>
      ) : null}
      <HrLeavePoliciesSectionTitle
        title="Current policies"
        sub="Each policy sets annual days per leave type. Map roles below so staff inherit the right bucket."
      />
    </>
  );

  const listFooter =
    canEdit && roles.length ? (
      <View style={{ paddingTop: 16 }}>
        <HrLeavePoliciesSectionTitle title="Role mapping" sub="One policy per app role (same as web HR)." />
        {roles.map((r) => {
          const pid = policyByRole.get(r.code);
          const p = policies.find((x) => x.id === pid);
          return (
            <HrLeaveRoleMappingRow
              key={r.code}
              roleCode={r.code}
              roleName={r.name}
              policyName={p?.name ?? 'Not assigned'}
              onPress={() => setRolePick(r)}
            />
          );
        })}
      </View>
    ) : null;

  return (
    <HrShell>
      <View style={{ flex: 1, backgroundColor: B.bg }}>
        <HrLeavePoliciesTopBar
          onBack={() => navigation.goBack()}
          search={search}
          onSearchChange={setSearch}
          showing={filtered.length}
          total={policies.length}
        />
        <HrLeavePoliciesList
          loading={loading}
          onRefresh={load}
          header={listHeader}
          footer={listFooter}
          policies={filtered}
          ListEmptyComponent={
            !loading ? (
              <EmptyState
                title={search.trim() ? 'No match' : 'No policies yet'}
                body={
                  search.trim()
                    ? 'Try another search or clear the bar.'
                    : canEdit
                      ? 'Tap Add policy to create your first role-wise leave bucket.'
                      : 'Policies are configured on web HR → Leave.'
                }
              />
            ) : undefined
          }
          renderPolicy={(p) => (
            <HrLeavePolicyCard policy={p} canEdit={canEdit} onPress={() => openEdit(p)} />
          )}
        />
      </View>

      {editMode ? (
        <HrLeavePolicyEditSheet
          visible
          mode={editMode}
          policy={editPolicy}
          types={types}
          onClose={() => setEditMode(null)}
          onSave={savePolicy}
        />
      ) : null}

      {rolePick ? (
        <HrLeaveRolePolicySheet
          visible
          roleCode={rolePick.code}
          roleName={rolePick.name}
          policies={policies}
          currentPolicyId={policyByRole.get(rolePick.code)}
          onClose={() => setRolePick(null)}
          onSelect={assignRole}
        />
      ) : null}

      {initOpen ? (
        <ConfirmSheet
          visible
          title="Sync leave balances?"
          sub="Pulls allotted days from each employee's role policy for the current year."
          warning="Safe to re-run after you change policies or role mapping."
          label="Slide to sync balances"
          onClose={() => setInitOpen(false)}
          onConfirm={async () => {
            await manufacturingApi.hrmInitLeaveBalances({
              year: new Date().getFullYear(),
              syncFromPolicy: true,
            });
            toast('Balances synced');
          }}
        />
      ) : null}
    </HrShell>
  );
}
