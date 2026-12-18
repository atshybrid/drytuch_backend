import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MfgIcon } from '../../../components/mfg-icons';
import { inr, exitCanClear } from '../hrRules';
import { B } from '../theme';
import { Btn, Card, Hint, Pill } from './primitives';

export type ExitCheckItem = { key: string; label?: string; done: boolean; notes?: string | null };

export function HrExitFlowGuide() {
  const steps = [
    'Start exit with resignation date and last working day (LWD).',
    'Staff can use the app until end of LWD (IST).',
    'Tick checklist items including Full & final settlement.',
    'When every item is done, status becomes Cleared — login blocked immediately.',
  ];
  return (
    <Card style={styles.guide}>
      <View style={styles.guideHead}>
        <View style={styles.guideIcon}>
          <MfgIcon name="info" size={20} color={B.greenDark} />
        </View>
        <Text style={styles.guideTitle}>Resignation → checklist → F&F → login off</Text>
      </View>
      {steps.map((s, i) => (
        <View key={i} style={styles.stepRow}>
          <View style={styles.stepNum}>
            <Text style={styles.stepNumText}>{i + 1}</Text>
          </View>
          <Text style={styles.stepText}>{s}</Text>
        </View>
      ))}
    </Card>
  );
}

export function ExitClearanceCard({
  employeeName,
  employeeCode,
  resignedAt,
  lastWorkingDate,
  status,
  finalSettlement,
  checklist,
  canEdit,
  fnfDraft,
  onFnfChange,
  onToggleItem,
  onSave,
  onMarkCleared,
  saving,
}: {
  employeeName: string;
  employeeCode?: string;
  resignedAt?: string;
  lastWorkingDate?: string;
  status: string;
  finalSettlement?: number | null;
  checklist: ExitCheckItem[];
  canEdit: boolean;
  fnfDraft: string;
  onFnfChange: (v: string) => void;
  onToggleItem: (key: string, done: boolean) => void;
  onSave: () => void;
  onMarkCleared: () => void;
  saving?: boolean;
}) {
  const cleared = status === 'CLEARED';
  const allDone = exitCanClear(checklist);
  const resDay = resignedAt ? String(resignedAt).slice(0, 10) : '—';
  const lwd = lastWorkingDate ? String(lastWorkingDate).slice(0, 10) : '—';
  const fnfShown =
    finalSettlement != null
      ? inr(Number(finalSettlement))
      : fnfDraft.trim()
        ? inr(Number(fnfDraft))
        : null;

  return (
    <Card style={{ gap: 10 }}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{employeeName}</Text>
          {employeeCode ? <Text style={styles.code}>{employeeCode}</Text> : null}
          <Text style={styles.meta}>
            Resigned {resDay} · LWD {lwd}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Pill tone={cleared ? 'ok' : 'warn'}>{cleared ? 'Cleared' : 'In progress'}</Pill>
          {fnfShown ? <Text style={styles.fnfBadge}>F&F {fnfShown}</Text> : null}
        </View>
      </View>

      <View style={styles.checklist}>
        {checklist.map((item) => {
          const label = item.label ?? item.key;
          const disabled = cleared || !canEdit;
          return (
            <Pressable
              key={item.key}
              disabled={disabled}
              onPress={() => onToggleItem(item.key, !item.done)}
              style={[styles.checkRow, item.done && styles.checkRowDone]}
            >
              <View style={[styles.box, item.done && styles.boxOn, disabled && !item.done && styles.boxOff]}>
                {item.done ? <MfgIcon name="check" size={14} color={B.onGreen} /> : null}
              </View>
              <Text style={[styles.checkLabel, item.done && styles.checkLabelDone]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {!cleared && canEdit ? (
        <View style={styles.actions}>
          <Text style={styles.fieldLabel}>Full & final amount (₹) · optional until payroll pays</Text>
          <TextInput
            value={fnfDraft}
            onChangeText={onFnfChange}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={B.muted}
            style={styles.fnfInput}
          />
          <View style={styles.btnRow}>
            <Btn kind="secondary" label={saving ? 'Saving…' : 'Save F&F & checklist'} disabled={saving} onPress={onSave} />
          </View>
          {allDone ? (
            <Btn kind="primary" label="Mark cleared (disable login)" disabled={saving} onPress={onMarkCleared} />
          ) : (
            <Hint>Tick every checklist item to clear exit and block app login.</Hint>
          )}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  guide: { backgroundColor: B.greenSoft, borderColor: B.line, marginBottom: 12 },
  guideHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  guideIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: B.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideTitle: { flex: 1, fontWeight: '800', color: B.ink, fontSize: 14 },
  stepRow: { flexDirection: 'row', gap: 10, marginTop: 6, alignItems: 'flex-start' },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: B.greenDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { color: B.onGreen, fontSize: 12, fontWeight: '800' },
  stepText: { flex: 1, color: B.muted, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  head: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  name: { fontSize: 17, fontWeight: '800', color: B.ink },
  code: { fontSize: 12, color: B.muted, fontWeight: '600', marginTop: 2 },
  meta: { fontSize: 12, color: B.muted, marginTop: 4, fontWeight: '600' },
  fnfBadge: { fontSize: 13, fontWeight: '800', color: B.greenDark },
  checklist: { gap: 6, marginTop: 4 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  checkRowDone: { opacity: 0.85 },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: B.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: B.bg,
  },
  boxOn: { backgroundColor: B.greenDark, borderColor: B.greenDark },
  boxOff: { opacity: 0.6 },
  checkLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: B.ink },
  checkLabelDone: { color: B.muted, textDecorationLine: 'line-through' },
  actions: { marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: B.line, gap: 8 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: B.muted },
  fnfInput: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: B.bg,
    paddingHorizontal: 14,
    color: B.ink,
    fontWeight: '700',
    fontSize: 16,
  },
  btnRow: { flexDirection: 'row' },
});
