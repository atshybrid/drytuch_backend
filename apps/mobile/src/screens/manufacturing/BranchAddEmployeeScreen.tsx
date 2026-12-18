import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  HrmChipRow,
  HrmFieldLabel,
  HrmScreenHeader,
  HrmTextInput,
} from '../../components/branch-hrm-ui';
import { TRADE_DESK, tradeDeskScreenStyle } from '../../components/branch-trade-dashboard-ui';
import { manufacturingApi } from '../../lib/api';
import { useBranch } from '../../lib/branch-context';
import { unwrapData } from '../../lib/unwrap';
import { LoadingState, PrimaryButton, Screen } from '../../components/ui';
import { BranchStackParamList } from '../../navigation/types';

const ROLES = ['SALES', 'ASSISTANT', 'MANAGER'] as const;

type Designation = { id: string; name: string; departmentName?: string };

export function BranchAddEmployeeScreen() {
  const { branch } = useBranch();
  const navigation = useNavigation<NativeStackNavigationProp<BranchStackParamList>>();
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [department, setDepartment] = useState('');
  const [staffRole, setStaffRole] = useState<(typeof ROLES)[number]>('SALES');
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [designationId, setDesignationId] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loadingDesig, setLoadingDesig] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      setLoadingDesig(true);
      try {
        const res = await manufacturingApi.hrmDesignations(true);
        const rows = unwrapData<{ designations?: Array<Record<string, unknown>> }>(res.data).designations ?? [];
        const mapped = rows
          .map((d) => {
            const dept = d.department as { name?: string } | undefined;
            return {
              id: String(d.id ?? ''),
              name: String(d.name ?? ''),
              departmentName: dept?.name ? String(dept.name) : d.departmentName ? String(d.departmentName) : undefined,
            };
          })
          .filter((d) => d.id && d.name);
        setDesignations(mapped);
        if (mapped[0]) setDesignationId(mapped[0].id);
      } catch {
        setDesignations([]);
      } finally {
        setLoadingDesig(false);
      }
    })();
  }, []);

  const selectedDesig = designations.find((d) => d.id === designationId);

  const submit = async () => {
    if (!branch || !fullName.trim()) return;
    if (!designationId) {
      Alert.alert('Designation required', 'Pick a designation configured by admin/HR.');
      return;
    }
    setSaving(true);
    try {
      const created = await manufacturingApi.createEmployee({
        fullName: fullName.trim(),
        mobile: mobile.trim() || undefined,
        designationId,
        department: department.trim() || selectedDesig?.departmentName || undefined,
        employeeType: 'PERMANENT',
        workPlacement: 'TRADE_BRANCH',
        enableLoginAccess: Boolean(mobile.trim()),
        roleCode: mobile.trim()
          ? staffRole === 'MANAGER'
            ? 'MFG_BRANCH_MANAGER'
            : 'MFG_EMPLOYEE'
          : undefined,
      });
      const emp = unwrapData<{ employee?: Record<string, unknown> }>(created.data).employee;
      const employeeId = String(emp?.id ?? '');
      if (!employeeId) throw new Error('Employee was not created');

      await manufacturingApi.assignBranchStaff(branch.id, {
        employeeId,
        staffRole,
        isPrimary: staffRole === 'MANAGER',
      });

      const branchRes = await manufacturingApi.getRetailBranch(branch.id);
      const branchData = unwrapData<{ branch?: Record<string, unknown> }>(branchRes.data).branch;
      const staffRow = ((branchData?.staff as Array<Record<string, unknown>>) ?? []).find(
        (s) => String((s.employee as { id?: string })?.id ?? '') === employeeId,
      );
      const approval = String(staffRow?.approvalStatus ?? 'ACTIVE');
      const pending = approval === 'PENDING_APPROVAL';

      Alert.alert(
        pending ? 'Sent for approval' : 'Employee added',
        pending
          ? `${fullName} is assigned to ${branch.name}. Owner or HR must approve before they can work shifts.`
          : `${fullName} is active on ${branch.name}.`,
        [
          {
            text: 'Face photo',
            onPress: () =>
              navigation.replace('BranchEmployeeFace', {
                employeeId,
                employeeName: fullName.trim(),
                employeeCode: String(emp?.employeeCode ?? ''),
              }),
          },
          { text: 'Done', onPress: () => navigation.goBack() },
        ],
      );
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not add employee');
    } finally {
      setSaving(false);
    }
  };

  if (!branch) return <LoadingState message="No branch" />;
  if (loadingDesig) return <LoadingState message="Loading designations…" />;

  return (
    <Screen scroll style={tradeDeskScreenStyle()}>
      <HrmScreenHeader
        title="Add employee"
        subtitle={`Create HRM record · ${branch.name}`}
        onBack={() => navigation.goBack()}
      />

      <HrmFieldLabel required>Full name</HrmFieldLabel>
      <HrmTextInput value={fullName} onChangeText={setFullName} placeholder="Employee name" />

      <HrmFieldLabel>Mobile</HrmFieldLabel>
      <HrmTextInput
        value={mobile}
        onChangeText={setMobile}
        keyboardType="phone-pad"
        placeholder="10-digit mobile"
      />

      <HrmFieldLabel required>Designation</HrmFieldLabel>
      <Pressable onPress={() => setPickerOpen(true)} style={styles.picker}>
        <Text style={{ fontWeight: '700', color: selectedDesig ? TRADE_DESK.text : TRADE_DESK.muted }}>
          {selectedDesig?.name ?? (designations.length ? 'Select designation' : 'No designations — ask admin')}
        </Text>
      </Pressable>

      <HrmFieldLabel>Department</HrmFieldLabel>
      <HrmTextInput
        value={department}
        onChangeText={setDepartment}
        placeholder={selectedDesig?.departmentName ?? 'e.g. Sales'}
      />

      <HrmFieldLabel required>Branch role</HrmFieldLabel>
      <HrmChipRow options={ROLES} value={staffRole} onChange={setStaffRole} />

      <PrimaryButton
        label={saving ? 'Saving…' : 'Save employee'}
        onPress={submit}
        loading={saving}
        disabled={!fullName.trim() || !designationId}
      />

      <Modal visible={pickerOpen} animationType="slide" transparent>
        <Pressable style={styles.modalBg} onPress={() => setPickerOpen(false)}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Designation</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {designations.map((d) => (
                <Pressable
                  key={d.id}
                  onPress={() => {
                    setDesignationId(d.id);
                    if (!department && d.departmentName) setDepartment(d.departmentName);
                    setPickerOpen(false);
                  }}
                  style={styles.modalRow}
                >
                  <Text style={{ fontWeight: '800', color: TRADE_DESK.text }}>{d.name}</Text>
                  {d.departmentName ? (
                    <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>{d.departmentName}</Text>
                  ) : null}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  picker: {
    borderWidth: 1,
    borderColor: TRADE_DESK.border,
    borderRadius: 12,
    padding: 14,
    backgroundColor: TRADE_DESK.card,
    marginBottom: 4,
  },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: TRADE_DESK.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 12, color: TRADE_DESK.text },
  modalRow: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: TRADE_DESK.border },
});
