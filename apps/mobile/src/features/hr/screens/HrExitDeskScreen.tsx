import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Btn, ChipRow, ConfirmSheet, EmptyState, FormSheet, PageHeader, toast } from '../ui';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { getHrAdminShellMode } from '../permissions';
import { useAuth } from '../../../lib/auth-context';
import { HrShell, useHrStackScrollPadding } from '../HrShell';
import { todayIso } from '../../../lib/format';
import {
  ExitClearanceCard,
  HrExitFlowGuide,
  type ExitCheckItem,
} from '../ui/hr-exit-desk-ui';
import { exitCanClear } from '../hrRules';

type Tab = 'IN_PROGRESS' | 'CLEARED';

type ClearanceRow = Record<string, unknown> & {
  id: string;
  status?: string;
  resignedAt?: string;
  lastWorkingDate?: string;
  finalSettlement?: number | null;
  checklist?: ExitCheckItem[];
  employee?: { fullName?: string; employeeCode?: string };
};

export function HrExitDeskScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const { user } = useAuth();
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const [tab, setTab] = useState<Tab>('IN_PROGRESS');
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ClearanceRow[]>([]);
  const [checklistDraft, setChecklistDraft] = useState<Record<string, ExitCheckItem[]>>({});
  const [fnfDraft, setFnfDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [employeeOptions, setEmployeeOptions] = useState<{ value: string; label: string }[]>([]);
  const [clearSlide, setClearSlide] = useState<{ id: string; checklist: ExitCheckItem[]; finalSettlement?: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.hrmExitList(tab);
      const list =
        (unwrapData<{ clearances?: ClearanceRow[] }>(res.data)?.clearances ?? []) as ClearanceRow[];
      setRows(list);
      setChecklistDraft((prev) => {
        const next = { ...prev };
        for (const r of list) {
          const id = String(r.id);
          if (!next[id]) next[id] = [...((r.checklist as ExitCheckItem[] | undefined) ?? [])];
        }
        return next;
      });
      setFnfDraft((prev) => {
        const next = { ...prev };
        for (const r of list) {
          const id = String(r.id);
          if (next[id] == null && r.finalSettlement != null) next[id] = String(r.finalSettlement);
          if (next[id] == null) next[id] = '';
        }
        return next;
      });
    } finally {
      setLoading(false);
    }
  }, [tab]);

  const loadEmployees = useCallback(async () => {
    const res = await manufacturingApi.hrmEmployees({ activeOnly: true, workforceScope: 'company' });
    const emps =
      unwrapData<{ employees?: Array<{ id: string; fullName?: string; employeeCode?: string }> }>(res.data)
        ?.employees ?? [];
    setEmployeeOptions(
      emps.map((e) => ({
        value: e.id,
        label: `${e.fullName ?? 'Employee'}${e.employeeCode ? ` · ${e.employeeCode}` : ''}`,
      })),
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const patchExit = async (
    id: string,
    checklist: ExitCheckItem[],
    finalSettlement?: number,
  ) => {
    setBusyId(id);
    try {
      await manufacturingApi.hrmUpdateExit(id, {
        checklist: checklist.map((c) => ({ key: c.key, done: c.done, notes: c.notes ?? undefined })),
        ...(finalSettlement != null && !Number.isNaN(finalSettlement) ? { finalSettlement } : {}),
      });
      const allDone = exitCanClear(checklist);
      toast(allDone ? 'Exit cleared — app login disabled' : 'Checklist saved');
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const toggleItem = (id: string, key: string, done: boolean) => {
    setChecklistDraft((prev) => {
      const list = prev[id] ?? [];
      return {
        ...prev,
        [id]: list.map((c) => (c.key === key ? { ...c, done } : c)),
      };
    });
  };

  const parseFnf = (id: string) => {
    const raw = (fnfDraft[id] ?? '').trim();
    return raw ? Number(raw) : undefined;
  };

  return (
    <HrShell>
      <ScrollView
        contentContainerStyle={{ padding: 16, ...scrollPad }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
      >
        <PageHeader
          title="Resignation & F&F"
          sub="Exit clearance · settlement · login cutoff"
          onBack={() => navigation.goBack()}
          action={
            canEdit ? (
              <Btn
                kind="primary"
                label="Start exit"
                onPress={() => {
                  void loadEmployees();
                  setStartOpen(true);
                }}
              />
            ) : undefined
          }
        />

        <HrExitFlowGuide />

        <ChipRow
          items={[
            { key: 'IN_PROGRESS', label: 'In progress' },
            { key: 'CLEARED', label: 'Cleared' },
          ]}
          value={tab}
          onChange={(k) => setTab(k as Tab)}
        />

        {!rows.length && !loading ? (
          <EmptyState
            title="No exit cases"
            body={canEdit ? 'Tap Start exit or open an employee profile → Exit clearance.' : 'No cases in this tab.'}
          />
        ) : null}

        <View style={{ gap: 12, marginTop: 8 }}>
          {rows.map((r) => {
            const id = String(r.id);
            const emp = r.employee;
            const checklist = checklistDraft[id] ?? (r.checklist as ExitCheckItem[] | undefined) ?? [];
            return (
              <ExitClearanceCard
                key={id}
                employeeName={emp?.fullName ?? 'Employee'}
                employeeCode={emp?.employeeCode}
                resignedAt={r.resignedAt}
                lastWorkingDate={r.lastWorkingDate}
                status={String(r.status ?? 'IN_PROGRESS')}
                finalSettlement={r.finalSettlement}
                checklist={checklist}
                canEdit={canEdit && tab === 'IN_PROGRESS'}
                fnfDraft={fnfDraft[id] ?? ''}
                onFnfChange={(v) => setFnfDraft((prev) => ({ ...prev, [id]: v }))}
                onToggleItem={(key, done) => toggleItem(id, key, done)}
                onSave={() => void patchExit(id, checklist, parseFnf(id))}
                onMarkCleared={() =>
                  setClearSlide({ id, checklist, finalSettlement: parseFnf(id) })
                }
                saving={busyId === id}
              />
            );
          })}
        </View>
      </ScrollView>

      {startOpen ? (
        <FormSheet
          visible
          title="Start resignation"
          sub="Employee can use the app until last working day (LWD), then HR clears exit."
          fields={[
            {
              key: 'employeeId',
              label: 'Employee',
              type: 'select',
              required: true,
              selectItems: employeeOptions.length
                ? employeeOptions
                : [{ value: '', label: 'No active employees' }],
            },
            { key: 'resignedAt', label: 'Resignation date', type: 'date', required: true, initial: todayIso() },
            { key: 'lastWorkingDate', label: 'Last working day', type: 'date', required: true, initial: todayIso() },
            { key: 'noticeServedDays', label: 'Notice served (days)', type: 'number' },
            { key: 'notes', label: 'Notes', type: 'area' },
          ]}
          cta="Start resignation"
          onClose={() => setStartOpen(false)}
          onSubmit={async (v) => {
            if (!v.employeeId) return 'Pick an employee';
            await manufacturingApi.hrmStartExit({
              employeeId: v.employeeId,
              resignedAt: v.resignedAt,
              lastWorkingDate: v.lastWorkingDate,
              noticeServedDays: v.noticeServedDays.trim() ? Number(v.noticeServedDays) : undefined,
              notes: v.notes,
            });
            setStartOpen(false);
            toast('Resignation started — app works until last working day');
            setTab('IN_PROGRESS');
            await load();
          }}
        />
      ) : null}

      {clearSlide ? (
        <ConfirmSheet
          visible
          title="Mark exit cleared?"
          sub="Every checklist item will be saved as done."
          warning="App login disabled immediately (even before LWD if you clear early)."
          label="Slide to mark cleared"
          onClose={() => setClearSlide(null)}
          onConfirm={async () => {
            const checklist = clearSlide.checklist.map((c) => ({ ...c, done: true }));
            await patchExit(clearSlide.id, checklist, clearSlide.finalSettlement);
            setClearSlide(null);
          }}
        />
      ) : null}
    </HrShell>
  );
}
