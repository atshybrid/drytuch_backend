import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  type LeavePolicyItem,
  type LeaveTypeItem,
  roleDisplayCode,
} from '../hr-leave-policy.util';
import { B } from '../theme';
import { Btn } from './primitives';
import { BottomSheet } from './sheets';

export function HrLeavePolicyEditSheet({
  visible,
  mode,
  policy,
  types,
  onClose,
  onSave,
}: {
  visible: boolean;
  mode: 'create' | 'edit';
  policy?: LeavePolicyItem;
  types: LeaveTypeItem[];
  onClose: () => void;
  onSave: (payload: {
    code?: string;
    name: string;
    description?: string;
    isDefault: boolean;
    lines: { leaveTypeId: string; annualDays: number }[];
  }) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [lineDays, setLineDays] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErr(null);
    if (mode === 'edit' && policy) {
      setCode(policy.code);
      setName(policy.name);
      setDescription(policy.description ?? '');
      setIsDefault(policy.isDefault);
      const m: Record<string, string> = {};
      for (const t of types) {
        const line = policy.lines.find((l) => l.leaveTypeId === t.id);
        m[t.id] = line != null ? String(line.annualDays) : '';
      }
      setLineDays(m);
    } else {
      setCode('');
      setName('');
      setDescription('');
      setIsDefault(false);
      const m: Record<string, string> = {};
      for (const t of types) {
        m[t.id] = t.annualDays != null ? String(t.annualDays) : '';
      }
      setLineDays(m);
    }
  }, [visible, mode, policy, types]);

  const block = useMemo(() => {
    if (mode === 'create' && !code.trim()) return 'Enter policy code';
    if (!name.trim()) return 'Enter display name';
    return null;
  }, [mode, code, name]);

  const submit = async () => {
    if (block) return;
    setBusy(true);
    setErr(null);
    try {
      const lines = types.map((t) => ({
        leaveTypeId: t.id,
        annualDays: Number(lineDays[t.id] ?? 0) || 0,
      }));
      await onSave({
        code: mode === 'create' ? code.trim().toUpperCase() : undefined,
        name: name.trim(),
        description: description.trim() || undefined,
        isDefault,
        lines,
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save policy');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={mode === 'create' ? 'New leave policy' : 'Edit policy'}
      sub="Days per leave type · matches web HR → Leave → Policies"
    >
      {mode === 'create' ? (
        <View style={{ marginTop: 10 }}>
          <Text style={labelStyle}>Policy code</Text>
          <TextInput
            value={code}
            onChangeText={setCode}
            autoCapitalize="characters"
            placeholder="WAREHOUSE_STAFF"
            placeholderTextColor={B.muted}
            style={inputStyle}
          />
        </View>
      ) : null}
      <View style={{ marginTop: 10 }}>
        <Text style={labelStyle}>Display name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Warehouse staff"
          placeholderTextColor={B.muted}
          style={inputStyle}
        />
      </View>
      <View style={{ marginTop: 10 }}>
        <Text style={labelStyle}>Description · optional</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Who this policy applies to"
          placeholderTextColor={B.muted}
          style={[inputStyle, { minHeight: 64 }]}
          multiline
        />
      </View>
      <View style={{ marginTop: 10 }}>
        <Text style={labelStyle}>Default fallback policy</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          {(['No', 'Yes'] as const).map((opt) => {
            const on = (opt === 'Yes') === isDefault;
            return (
              <Pressable
                key={opt}
                onPress={() => setIsDefault(opt === 'Yes')}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 12,
                  backgroundColor: on ? B.greenDark : B.bg,
                }}
              >
                <Text style={{ color: on ? B.onGreen : B.ink, fontWeight: '700' }}>{opt}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Text style={[labelStyle, { marginTop: 14 }]}>Annual days by type</Text>
      {types.map((t) => (
        <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: B.ink }}>{t.code}</Text>
            <Text style={{ fontSize: 12, color: B.muted }}>{t.name}</Text>
          </View>
          <TextInput
            value={lineDays[t.id] ?? ''}
            onChangeText={(v) => setLineDays((prev) => ({ ...prev, [t.id]: v }))}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={B.muted}
            style={[inputStyle, { width: 72, textAlign: 'center', marginTop: 0 }]}
          />
        </View>
      ))}
      {err ? <Text style={{ color: B.amber, marginTop: 10 }}>{err}</Text> : null}
      <Btn kind="primary" label={busy ? 'Saving…' : block ?? 'Save policy'} disabled={!!block || busy} onPress={submit} />
    </BottomSheet>
  );
}

export function HrLeaveRolePolicySheet({
  visible,
  roleCode,
  roleName,
  policies,
  currentPolicyId,
  onClose,
  onSelect,
}: {
  visible: boolean;
  roleCode: string;
  roleName: string;
  policies: LeavePolicyItem[];
  currentPolicyId?: string;
  onClose: () => void;
  onSelect: (policyId: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (visible) setErr(null);
  }, [visible]);

  const pick = async (policyId: string) => {
    setBusy(policyId);
    setErr(null);
    try {
      await onSelect(policyId);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save mapping');
    } finally {
      setBusy(null);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={roleName}
      sub={`Map ${roleDisplayCode(roleCode)} to a leave policy`}
    >
      {policies.map((p) => {
        const on = p.id === currentPolicyId;
        return (
          <Pressable
            key={p.id}
            disabled={!!busy}
            onPress={() => void pick(p.id)}
            style={{
              marginTop: 10,
              padding: 14,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: on ? B.green : B.line,
              backgroundColor: on ? B.greenSoft : B.bg,
            }}
          >
            <Text style={{ fontWeight: '800', color: B.ink }}>{p.name}</Text>
            <Text style={{ fontSize: 12, color: B.muted, marginTop: 2 }}>{p.code}</Text>
            {busy === p.id ? <Text style={{ fontSize: 12, color: B.muted, marginTop: 4 }}>Saving…</Text> : null}
          </Pressable>
        );
      })}
      {err ? <Text style={{ color: B.amber, marginTop: 10 }}>{err}</Text> : null}
    </BottomSheet>
  );
}

const labelStyle = { color: B.muted, fontSize: 12, fontWeight: '700' } as const;
const inputStyle = {
  minHeight: 48,
  marginTop: 6,
  borderRadius: 14,
  backgroundColor: B.bg,
  paddingHorizontal: 14,
  color: B.ink,
  fontWeight: '600' as const,
};

export function HrLeavePoliciesSectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ paddingTop: 8, paddingBottom: 10, gap: 4 }}>
      <Text style={{ fontSize: 18, fontWeight: '800', color: B.ink }}>{title}</Text>
      {sub ? <Text style={{ fontSize: 12, color: B.muted }}>{sub}</Text> : null}
    </View>
  );
}
