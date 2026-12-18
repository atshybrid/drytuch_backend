import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { HrmEmployeeCard, HrmFieldLabel, HrmScreenHeader, HrmTextInput } from '../../components/branch-hrm-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { todayIso } from '../../lib/format';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState, PrimaryButton, Screen } from '../../components/ui';
import { BranchStackParamList } from '../../navigation/types';

export function BranchManualPunchScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<BranchStackParamList, 'BranchManualPunch'>>();
  const [employees, setEmployees] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [employeeId, setEmployeeId] = useState(route.params?.employeeId ?? '');
  const [punchType, setPunchType] = useState<'CHECK_IN' | 'CHECK_OUT'>('CHECK_IN');
  const [punchDate, setPunchDate] = useState(todayIso());
  const [punchTime, setPunchTime] = useState('09:00');
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      if (!branch) return;
      setLoading(true);
      try {
        const res = await manufacturingApi.getRetailBranch(branch.id);
        const data = unwrapData<{ branch?: Record<string, unknown> }>(res.data);
        const staff = (data.branch?.staff as Array<Record<string, unknown>>) ?? [];
        const list = staff.map((s) => {
          const emp = (s.employee ?? {}) as Record<string, unknown>;
          return {
            id: String(emp.id ?? ''),
            name: String(emp.fullName ?? 'Employee'),
            code: String(emp.employeeCode ?? ''),
          };
        }).filter((e) => e.id);
        setEmployees(list);
        if (!employeeId && list[0]) setEmployeeId(list[0].id);
      } finally {
        setLoading(false);
      }
    })();
  }, [branch, employeeId]);

  const selected = employees.find((e) => e.id === employeeId);

  const submit = async () => {
    if (!employeeId) return;
    setSaving(true);
    try {
      const punchedAt = `${punchDate}T${punchTime}:00+05:30`;
      await manufacturingApi.hrmAttendancePunch({
        employeeId,
        punchType,
        punchSource: 'ADMIN',
        punchedAt,
        visitNote: remarks.trim() || undefined,
        retailBranchId: branch?.id,
      });
      Alert.alert('Recorded', 'Manual punch saved.', [{ text: 'OK', onPress: () => navigation.goBack() }]);
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not save punch');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState message="Loading team…" />;

  return (
    <Screen scroll style={tradeDeskScreenStyle()}>
      <HrmScreenHeader
        title="Manual punch"
        subtitle={branch?.name ?? 'Branch'}
        onBack={() => navigation.goBack()}
      />

      {selected ? <HrmEmployeeCard name={selected.name} code={selected.code} /> : null}

      {!route.params?.employeeId && employees.length > 1 ? (
        <>
          <Text style={styles.label}>Employee</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            {employees.map((e) => (
              <Pressable key={e.id} onPress={() => setEmployeeId(e.id)} style={[styles.chip, employeeId === e.id && styles.chipOn]}>
                <Text style={[styles.chipText, employeeId === e.id && styles.chipTextOn]} numberOfLines={1}>{e.name}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      <HrmFieldLabel>Punch type</HrmFieldLabel>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
        {(['CHECK_IN', 'CHECK_OUT'] as const).map((t) => (
          <Pressable key={t} onPress={() => setPunchType(t)} style={[styles.typeBtn, punchType === t && styles.typeOn]}>
            <Text style={[styles.typeText, punchType === t && styles.typeTextOn]}>{t === 'CHECK_IN' ? 'Check in' : 'Check out'}</Text>
          </Pressable>
        ))}
      </View>

      <HrmFieldLabel>Date (YYYY-MM-DD)</HrmFieldLabel>
      <HrmTextInput value={punchDate} onChangeText={setPunchDate} />

      <HrmFieldLabel>Time (HH:mm)</HrmFieldLabel>
      <HrmTextInput value={punchTime} onChangeText={setPunchTime} placeholder="09:00" />

      <HrmFieldLabel>Remarks</HrmFieldLabel>
      <HrmTextInput
        value={remarks}
        onChangeText={(v) => setRemarks(v.slice(0, 200))}
        multiline
        style={{ minHeight: 72 }}
        placeholder="Optional note for audit"
      />

      <PrimaryButton label={saving ? 'Saving…' : 'Submit punch'} onPress={submit} loading={saving} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  empCard: {
    backgroundColor: TRADE_DESK.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    padding: 14,
    marginBottom: 12,
  },
  label: { fontSize: 12, fontWeight: '700', color: TRADE_DESK.muted, marginBottom: 6, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 12,
    color: TRADE_DESK.text,
    backgroundColor: TRADE_DESK.card,
    marginBottom: 8,
  },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: TRADE_DESK.border },
  chipOn: { backgroundColor: TRADE_DESK.primary, borderColor: TRADE_DESK.primary },
  chipText: { fontWeight: '700', color: TRADE_DESK.text, fontSize: 11, maxWidth: 120 },
  chipTextOn: { color: '#fff' },
  typeBtn: { flex: 1, padding: 14, borderRadius: 12, borderWidth: 2, borderColor: TRADE_DESK.border, alignItems: 'center' },
  typeOn: { borderColor: '#15803d', backgroundColor: '#dcfce7' },
  typeText: { fontWeight: '800', color: TRADE_DESK.text },
  typeTextOn: { color: '#15803d' },
});
