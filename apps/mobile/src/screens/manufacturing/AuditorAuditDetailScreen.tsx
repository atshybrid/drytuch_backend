import React, { useCallback, useState } from 'react';
import { Alert, Image, Pressable, Text, TextInput, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { manufacturingApi } from '../../lib/api';
import { API_BASE_URL } from '../../config';
import { LoadingState, Screen } from '../../components/ui';
import { TRADE_DESK } from '../../components/branch-trade-dashboard-ui';
import { spacing } from '../../theme/design-tokens';
import type { AuditorStackParamList } from '../../navigation/types';
import { auditorAuditStatusLabel } from '../../lib/auditor-audit-status';
import { formatInr } from '../../lib/format';

const VARIANCE_TYPES = ['SHORTAGE', 'DAMAGE', 'OVERAGE', 'OTHER'] as const;

type StaffOpt = { id: string; fullName: string; employeeCode: string; staffRole: string };

type Line = {
  id: string;
  productName: string;
  systemQty: number;
  physicalQty: number;
  varianceQty: number;
  varianceType: string;
  unitCost: number;
  varianceValue: number;
  deductionTarget: string;
  deductionEmployeeId: string;
  deductionAmount: number;
  notes: string;
  photoUrl: string;
};

export function AuditorAuditDetailScreen() {
  const route = useRoute<RouteProp<AuditorStackParamList, 'AuditorAuditDetail'>>();
  const { auditId, branchId, branchName } = route.params;
  const [status, setStatus] = useState('DRAFT');
  const [lines, setLines] = useState<Line[]>([]);
  const [staff, setStaff] = useState<StaffOpt[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, staffRes] = await Promise.all([
        manufacturingApi.getBranchStockAudit(auditId),
        manufacturingApi.branchAuditorBranchStaff(branchId),
      ]);
      const audit = (res as { audit?: Record<string, unknown> }).audit;
      setStatus(String(audit?.status ?? 'DRAFT'));
      const raw = (audit?.lines ?? []) as Array<Record<string, unknown>>;
      setLines(
        raw.map((l) => {
          const physicalQty = Number(l.physicalQty);
          const systemQty = Number(l.systemQty);
          const varianceQty = physicalQty - systemQty;
          const unitCost = Number(l.unitCost ?? 0);
          return {
            id: String(l.id),
            productName: String(l.productName),
            systemQty,
            physicalQty,
            varianceQty,
            varianceType: String(l.varianceType ?? (varianceQty < 0 ? 'SHORTAGE' : varianceQty > 0 ? 'OVERAGE' : '')),
            unitCost,
            varianceValue: Math.abs(varianceQty) * unitCost,
            deductionTarget: String(l.deductionTarget ?? 'BRANCH_POOL'),
            deductionEmployeeId: String(l.deductionEmployeeId ?? ''),
            deductionAmount: Number(l.deductionAmount ?? 0),
            notes: String(l.notes ?? ''),
            photoUrl: String(l.photoUrl ?? ''),
          };
        }),
      );
      setStaff((staffRes as { employees?: StaffOpt[] }).employees ?? []);
    } finally {
      setLoading(false);
    }
  }, [auditId, branchId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const updateLine = (id: string, patch: Partial<Line>) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        const next = { ...l, ...patch };
        next.varianceQty = next.physicalQty - next.systemQty;
        next.varianceValue = Math.abs(next.varianceQty) * next.unitCost;
        if (next.varianceQty < 0 && next.deductionAmount === 0) {
          next.deductionAmount = Math.round(next.varianceValue);
        }
        return next;
      }),
    );
  };

  const save = async () => {
    await manufacturingApi.updateBranchStockAuditLines(
      auditId,
      lines.map((l) => ({
        id: l.id,
        physicalQty: l.physicalQty,
        varianceType: l.varianceType || undefined,
        unitCost: l.unitCost,
        deductionTarget: l.deductionTarget,
        deductionEmployeeId: l.deductionEmployeeId || null,
        deductionAmount: l.deductionAmount,
        notes: l.notes || undefined,
      })),
    );
    Alert.alert('Saved', 'Audit updated');
    await load();
  };

  const submit = async () => {
    await save();
    await manufacturingApi.submitBranchStockAudit(auditId);
    Alert.alert('Submitted', 'Sent to accounts');
    await load();
  };

  const attachPhoto = async (lineId: string) => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera', 'Allow camera to attach proof');
      return;
    }
    const shot = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (shot.canceled || !shot.assets[0]) return;
    const asset = shot.assets[0];
    await manufacturingApi.uploadBranchAuditLinePhoto(auditId, lineId, {
      uri: asset.uri,
      name: 'audit-proof.jpg',
      type: 'image/jpeg',
    });
    await load();
  };

  if (loading) return <LoadingState message="Loading audit…" />;

  const editable = status === 'DRAFT';

  return (
    <Screen scroll>
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <Text style={{ fontSize: 18, fontWeight: '700' }}>{branchName}</Text>
        <View
          style={{
            backgroundColor: status === 'DRAFT' ? '#ecfdf5' : '#f5f5f4',
            borderRadius: 10,
            padding: spacing.sm,
            borderWidth: 1,
            borderColor: TRADE_DESK.border,
          }}
        >
          <Text style={{ fontWeight: '600', color: TRADE_DESK.text }}>{auditorAuditStatusLabel(status)}</Text>
          {!editable && status !== 'DRAFT' ? (
            <Text style={{ fontSize: 12, color: TRADE_DESK.muted, marginTop: 4 }}>
              You can view counts here. Accounts and owner approve on web ERP.
            </Text>
          ) : null}
        </View>
        {lines.map((l) => (
          <View key={l.id} style={{ borderWidth: 1, borderColor: TRADE_DESK.border, borderRadius: 10, padding: spacing.sm, gap: 6 }}>
            <Text style={{ fontWeight: '600' }}>{l.productName}</Text>
            <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>
              System {l.systemQty} · Variance {l.varianceQty}
            </Text>
            {editable ? (
              <TextInput
                keyboardType="decimal-pad"
                placeholder="Physical qty"
                value={String(l.physicalQty)}
                onChangeText={(t) => updateLine(l.id, { physicalQty: Number(t) || 0 })}
                style={inputStyle}
              />
            ) : (
              <Text style={{ fontSize: 13, color: TRADE_DESK.text }}>Physical qty: {l.physicalQty}</Text>
            )}
            {l.varianceQty !== 0 ? (
              <>
                {editable ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {VARIANCE_TYPES.map((vt) => (
                      <Pressable
                        key={vt}
                        onPress={() => updateLine(l.id, { varianceType: vt })}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 8,
                          backgroundColor: l.varianceType === vt ? '#d1fae5' : '#f5f5f4',
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '600' }}>{vt}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>
                    {l.varianceType} · variance {formatInr(l.varianceValue)}
                  </Text>
                )}
                {editable ? (
                  <>
                    <TextInput
                      placeholder="Unit cost"
                      keyboardType="decimal-pad"
                      value={String(l.unitCost)}
                      onChangeText={(t) => updateLine(l.id, { unitCost: Number(t) || 0 })}
                      style={inputStyle}
                    />
                    <TextInput
                      placeholder="Deduction ₹"
                      keyboardType="decimal-pad"
                      value={String(l.deductionAmount)}
                      onChangeText={(t) => updateLine(l.id, { deductionAmount: Number(t) || 0 })}
                      style={inputStyle}
                    />
                    <TextInput
                      placeholder="Note (missing/damage)"
                      value={l.notes}
                      onChangeText={(t) => updateLine(l.id, { notes: t })}
                      style={inputStyle}
                    />
                    {staff.length ? (
                      <View style={{ gap: 4 }}>
                        <Text style={{ fontSize: 12, color: TRADE_DESK.muted }}>Charge employee (optional)</Text>
                        {staff.map((s) => (
                          <Pressable
                            key={s.id}
                            onPress={() =>
                              updateLine(l.id, {
                                deductionTarget: 'EMPLOYEE',
                                deductionEmployeeId: s.id,
                              })
                            }
                            style={{
                              padding: 8,
                              borderRadius: 8,
                              backgroundColor: l.deductionEmployeeId === s.id ? '#d1fae5' : '#f5f5f4',
                            }}
                          >
                            <Text>{s.fullName} · {s.staffRole}</Text>
                          </Pressable>
                        ))}
                        <Pressable
                          onPress={() => updateLine(l.id, { deductionTarget: 'BRANCH_POOL', deductionEmployeeId: '' })}
                        >
                          <Text style={{ color: '#047857', fontSize: 12 }}>Charge whole branch pool instead</Text>
                        </Pressable>
                      </View>
                    ) : null}
                    <Pressable onPress={() => void attachPhoto(l.id)} style={{ paddingVertical: 8 }}>
                      <Text style={{ color: '#047857', fontWeight: '600' }}>
                        {l.photoUrl ? 'Replace photo' : 'Attach photo proof'}
                      </Text>
                    </Pressable>
                  </>
                ) : null}
                {l.photoUrl ? (
                  <Image
                    source={{ uri: l.photoUrl.startsWith('http') ? l.photoUrl : `${API_BASE_URL}${l.photoUrl}` }}
                    style={{ width: '100%', height: 120, borderRadius: 8 }}
                    resizeMode="cover"
                  />
                ) : null}
              </>
            ) : null}
          </View>
        ))}
        {editable ? (
          <>
            <Pressable onPress={() => void save()} style={btnPrimary}>
              <Text style={btnPrimaryText}>Save</Text>
            </Pressable>
            <Pressable onPress={() => void submit()} style={btnSecondary}>
              <Text style={btnSecondaryText}>Submit for approval</Text>
            </Pressable>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

const inputStyle = {
  borderWidth: 1,
  borderColor: '#d6d3d1',
  borderRadius: 8,
  padding: 8,
  backgroundColor: '#fff',
};

const btnPrimary = { backgroundColor: '#047857', padding: 14, borderRadius: 10 };
const btnPrimaryText = { color: '#fff', textAlign: 'center' as const, fontWeight: '700' as const };
const btnSecondary = { backgroundColor: '#fff', padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#d6d3d1' };
const btnSecondaryText = { textAlign: 'center' as const, fontWeight: '700' as const };
