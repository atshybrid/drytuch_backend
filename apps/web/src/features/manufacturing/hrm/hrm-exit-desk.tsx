'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MFG_EMPLOYEES_QUERY_KEY } from '@/features/manufacturing/employees/queries/use-employees';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { MfgBtn, MfgCard, MfgField, MfgInput, MfgSelect } from '@/components/manufacturing/manufacturing-ui';

type Emp = { id: string; fullName: string; isActive?: boolean };

type CheckItem = { key: string; label: string; done: boolean; notes?: string };

type Clearance = Record<string, unknown> & {
  id: string;
  status: string;
  resignedAt?: string;
  lastWorkingDate?: string;
  finalSettlement?: number | null;
  checklist?: CheckItem[];
  employee?: { fullName?: string; employeeCode?: string };
};

const STATUS_TABS = [
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'CLEARED', label: 'Cleared' },
] as const;

function toastApiError(e: unknown) {
  if (e instanceof ApiError) toast.error(e.message);
  else if (e instanceof Error) toast.error(e.message);
  else toast.error('Request failed');
}

export function HrmExitDesk({
  employees,
  prefillEmployeeId,
}: {
  employees: Emp[];
  prefillEmployeeId?: string;
}) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('IN_PROGRESS');
  const [form, setForm] = useState({
    employeeId: prefillEmployeeId ?? '',
    resignedAt: '',
    lastWorkingDate: '',
    noticeServedDays: '',
    notes: '',
  });
  const [fnfDraft, setFnfDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    if (prefillEmployeeId) {
      setForm((f) => ({ ...f, employeeId: prefillEmployeeId }));
    }
  }, [prefillEmployeeId]);

  const exitQ = useQuery({
    queryKey: ['mfg-exit', statusFilter],
    queryFn: () => manufacturingApi.hrmExitClearances(statusFilter),
  });

  const clearances = useMemo(
    () => ((exitQ.data as { clearances?: Clearance[] })?.clearances ?? []) as Clearance[],
    [exitQ.data],
  );

  const activeEmployees = employees.filter((e) => e.isActive !== false);

  const initiate = useMutation({
    mutationFn: () =>
      manufacturingApi.initiateHrmExit({
        employeeId: form.employeeId,
        resignedAt: form.resignedAt,
        lastWorkingDate: form.lastWorkingDate || form.resignedAt,
        noticeServedDays: form.noticeServedDays ? Number(form.noticeServedDays) : undefined,
        notes: form.notes,
      }),
    onSuccess: () => {
      toast.success('Resignation started — mobile login allowed until last working day');
      setForm({ employeeId: '', resignedAt: '', lastWorkingDate: '', noticeServedDays: '', notes: '' });
      qc.invalidateQueries({ queryKey: ['mfg-exit'] });
      qc.invalidateQueries({ queryKey: MFG_EMPLOYEES_QUERY_KEY() });
    },
    onError: toastApiError,
  });

  const updateExit = useMutation({
    mutationFn: (args: { id: string; checklist: CheckItem[]; finalSettlement?: number }) =>
      manufacturingApi.updateHrmExitChecklist(args.id, {
        checklist: args.checklist.map((c) => ({ key: c.key, done: c.done, notes: c.notes })),
        finalSettlement: args.finalSettlement,
      }),
    onSuccess: (_, vars) => {
      const allDone = vars.checklist.every((c) => c.done);
      toast.success(allDone ? 'Exit cleared — app login disabled' : 'Checklist saved');
      qc.invalidateQueries({ queryKey: ['mfg-exit'] });
      qc.invalidateQueries({ queryKey: MFG_EMPLOYEES_QUERY_KEY() });
    },
    onError: toastApiError,
  });

  return (
    <div className="space-y-5">
      <MfgCard className="rounded-2xl border-emerald-100 bg-gradient-to-br from-emerald-50/80 to-white p-4 text-sm text-stone-700 space-y-2">
        <p className="font-semibold text-emerald-950">Resignation → checklist → F&F → login off</p>
        <ol className="list-decimal list-inside space-y-1 text-stone-600">
          <li>Start exit with resignation date and <strong>last working day (LWD)</strong>.</li>
          <li>Staff can use the app until end of LWD (IST).</li>
          <li>Complete checklist including <strong>Full & final settlement</strong>.</li>
          <li>When all items are ticked, status becomes <strong>Cleared</strong> — employee deactivated and login blocked immediately.</li>
        </ol>
      </MfgCard>

      <MfgCard className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <MfgField label="Employee">
          <MfgSelect value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
            <option value="">Select active employee</option>
            {activeEmployees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </MfgSelect>
        </MfgField>
        <MfgField label="Resignation date">
          <MfgInput type="date" value={form.resignedAt} onChange={(e) => setForm({ ...form, resignedAt: e.target.value })} />
        </MfgField>
        <MfgField label="Last working day">
          <MfgInput
            type="date"
            value={form.lastWorkingDate}
            onChange={(e) => setForm({ ...form, lastWorkingDate: e.target.value })}
          />
        </MfgField>
        <MfgField label="Notice served (days)">
          <MfgInput type="number" value={form.noticeServedDays} onChange={(e) => setForm({ ...form, noticeServedDays: e.target.value })} />
        </MfgField>
        <MfgField label="Notes">
          <MfgInput value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </MfgField>
        <div className="flex items-end">
          <MfgBtn onClick={() => initiate.mutate()} disabled={!form.employeeId || !form.resignedAt || initiate.isPending}>
            Start resignation
          </MfgBtn>
        </div>
      </MfgCard>

      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setStatusFilter(t.value)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${
              statusFilter === t.value ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!clearances.length && !exitQ.isLoading ? (
        <MfgCard className="p-6 text-sm text-stone-500">No {statusFilter === 'CLEARED' ? 'cleared' : 'open'} exit cases.</MfgCard>
      ) : null}

      {clearances.map((c) => {
        const checklist = c.checklist ?? [];
        const allDone = checklist.length > 0 && checklist.every((i) => i.done);
        const fnfKey = c.id;
        const fnfVal = fnfDraft[fnfKey] ?? (c.finalSettlement != null ? String(c.finalSettlement) : '');

        return (
          <MfgCard key={c.id} className="space-y-3">
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <h3 className="font-semibold text-stone-900">
                  {c.employee?.fullName ?? 'Employee'}{' '}
                  {c.employee?.employeeCode ? (
                    <span className="text-stone-500 font-normal">({c.employee.employeeCode})</span>
                  ) : null}
                </h3>
                <p className="text-xs text-stone-500">
                  Resigned {String(c.resignedAt ?? '').slice(0, 10)} · LWD {String(c.lastWorkingDate ?? '').slice(0, 10)} ·{' '}
                  <span className="font-medium uppercase">{c.status}</span>
                </p>
              </div>
              {c.finalSettlement != null ? (
                <p className="text-sm font-semibold text-emerald-800 tabular-nums">F&F {formatInr(Number(c.finalSettlement))}</p>
              ) : null}
            </div>

            <ul className="space-y-2">
              {checklist.map((item) => (
                <li key={item.key} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    disabled={c.status === 'CLEARED'}
                    checked={item.done}
                    onChange={(e) => {
                      const next = checklist.map((i) => (i.key === item.key ? { ...i, done: e.target.checked } : i));
                      const fnf = fnfVal.trim() ? Number(fnfVal) : undefined;
                      updateExit.mutate({ id: c.id, checklist: next, finalSettlement: fnf });
                    }}
                  />
                  <span className={item.done ? 'text-stone-500 line-through' : 'text-stone-800'}>{item.label}</span>
                </li>
              ))}
            </ul>

            {c.status !== 'CLEARED' ? (
              <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-stone-100">
                <MfgField label="Full & final amount (₹)">
                  <MfgInput
                    type="number"
                    min={0}
                    step={0.01}
                    placeholder="Optional until payroll pays"
                    value={fnfVal}
                    onChange={(e) => setFnfDraft((prev) => ({ ...prev, [fnfKey]: e.target.value }))}
                  />
                </MfgField>
                <MfgBtn
                  size="sm"
                  onClick={() => {
                    const fnf = fnfVal.trim() ? Number(fnfVal) : undefined;
                    updateExit.mutate({ id: c.id, checklist, finalSettlement: fnf });
                  }}
                  disabled={updateExit.isPending}
                >
                  Save F&F & checklist
                </MfgBtn>
                {allDone ? (
                  <MfgBtn
                    onClick={() => {
                      const fnf = fnfVal.trim() ? Number(fnfVal) : undefined;
                      updateExit.mutate({ id: c.id, checklist, finalSettlement: fnf });
                    }}
                    disabled={updateExit.isPending}
                  >
                    Mark cleared (disable login)
                  </MfgBtn>
                ) : (
                  <p className="text-xs text-amber-800">Tick every checklist item to clear exit.</p>
                )}
              </div>
            ) : null}
          </MfgCard>
        );
      })}
    </div>
  );
}
