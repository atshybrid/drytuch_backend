'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, RotateCcw, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { MfgBtn, MfgCard, MfgField, MfgInput, MfgSelect } from '@/components/manufacturing/manufacturing-ui';

type Emp = { id: string; fullName: string; employeeCode?: string };

type LeaveType = { id: string; name: string; code: string; isPaid?: boolean; annualDays?: number };

type LeavePolicy = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isDefault: boolean;
  isActive: boolean;
  lines: { leaveTypeId: string; leaveTypeCode: string; leaveTypeName: string; annualDays: number }[];
  roleRules: { roleCode: string }[];
};

function toastApiError(e: unknown, fallback = 'Request failed') {
  if (e instanceof ApiError) toast.error(e.message);
  else if (e instanceof Error) toast.error(e.message);
  else toast.error(fallback);
}

function LeaveAllottedEditor({
  allotted,
  onSave,
  saving,
}: {
  allotted: number;
  onSave: (allotted: number) => void;
  saving: boolean;
}) {
  const [val, setVal] = useState(String(allotted));
  useEffect(() => setVal(String(allotted)), [allotted]);
  return (
    <div className="flex items-center gap-1">
      <MfgInput type="number" step="0.5" className="w-20" value={val} onChange={(e) => setVal(e.target.value)} />
      <MfgBtn size="sm" disabled={saving} onClick={() => onSave(Number(val))}>Save</MfgBtn>
    </div>
  );
}

const LEAVE_SECTIONS = [
  { id: 'policies', label: 'Policies & roles' },
  { id: 'requests', label: 'Apply & approve' },
  { id: 'balances', label: 'Balances' },
] as const;

export function HrmLeaveTab({ employees }: { employees: Emp[] }) {
  const qc = useQueryClient();
  const [section, setSection] = useState<(typeof LEAVE_SECTIONS)[number]['id']>('policies');

  const typesQ = useQuery({ queryKey: ['mfg-leave-types'], queryFn: () => manufacturingApi.hrmLeaveTypes() });
  const policiesQ = useQuery({
    queryKey: ['mfg-leave-policies'],
    queryFn: () => manufacturingApi.hrmLeavePolicies(),
  });
  const rolesQ = useQuery({ queryKey: ['mfg-hrm-roles'], queryFn: () => manufacturingApi.hrmRoles() });
  const reqQ = useQuery({ queryKey: ['mfg-leave-requests'], queryFn: () => manufacturingApi.hrmLeaveRequests() });
  const balQ = useQuery({ queryKey: ['mfg-leave-balances'], queryFn: () => manufacturingApi.hrmLeaveBalances() });

  const types = (typesQ.data as { types?: LeaveType[] })?.types ?? [];
  const policies = (policiesQ.data as { policies?: LeavePolicy[] })?.policies ?? [];
  const roles =
    (rolesQ.data as { roles?: { code: string; name: string }[] })?.roles?.filter((r) =>
      r.code.startsWith('MFG_'),
    ) ?? [];

  const policyByRole = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of policies) {
      for (const r of p.roleRules) m.set(r.roleCode, p.id);
    }
    return m;
  }, [policies]);

  const [typeForm, setTypeForm] = useState({ code: '', name: '', annualDays: '12', isPaid: true });
  const [policyForm, setPolicyForm] = useState({
    code: '',
    name: '',
    lineDays: {} as Record<string, string>,
    assignRoles: [] as string[],
  });
  const [policyEdits, setPolicyEdits] = useState<Record<string, Record<string, string>>>({});

  const [applyForm, setApplyForm] = useState({
    employeeId: '',
    leaveTypeId: '',
    fromDate: '',
    toDate: '',
    days: '1',
    reason: '',
  });
  const [initEmployeeId, setInitEmployeeId] = useState('');
  const [syncFromPolicy, setSyncFromPolicy] = useState(true);

  const addLeaveType = useMutation({
    mutationFn: () =>
      manufacturingApi.createHrmLeaveType({
        code: typeForm.code.trim().toUpperCase(),
        name: typeForm.name.trim(),
        annualDays: Number(typeForm.annualDays) || 0,
        isPaid: typeForm.isPaid,
      }),
    onSuccess: () => {
      toast.success('Leave type created');
      setTypeForm({ code: '', name: '', annualDays: '12', isPaid: true });
      qc.invalidateQueries({ queryKey: ['mfg-leave-types'] });
      qc.invalidateQueries({ queryKey: ['mfg-leave-policies'] });
    },
    onError: (e) => toastApiError(e),
  });

  const createPolicy = useMutation({
    mutationFn: async () => {
      const lines = types
        .map((t) => ({
          leaveTypeId: t.id,
          annualDays: Number(policyForm.lineDays[t.id] ?? t.annualDays ?? 0),
        }))
        .filter((l) => l.annualDays > 0 || types.length <= 4);
      const res = await manufacturingApi.createHrmLeavePolicy({
        code: policyForm.code.trim().toUpperCase(),
        name: policyForm.name.trim(),
        lines,
      });
      const created = (res as { policies?: LeavePolicy[] })?.policies?.find(
        (p) => p.code === policyForm.code.trim().toUpperCase(),
      );
      const policyId = created?.id;
      if (policyId && policyForm.assignRoles.length) {
        for (const roleCode of policyForm.assignRoles) {
          await manufacturingApi.setHrmLeavePolicyRoleRule({ roleCode, policyId });
        }
      }
      return res;
    },
    onSuccess: () => {
      toast.success('Leave policy created');
      setPolicyForm({ code: '', name: '', lineDays: {}, assignRoles: [] });
      qc.invalidateQueries({ queryKey: ['mfg-leave-policies'] });
    },
    onError: (e) => toastApiError(e),
  });

  const savePolicyLines = useMutation({
    mutationFn: ({ id, lines }: { id: string; lines: { leaveTypeId: string; annualDays: number }[] }) =>
      manufacturingApi.updateHrmLeavePolicy(id, { lines }),
    onSuccess: () => {
      toast.success('Policy updated');
      qc.invalidateQueries({ queryKey: ['mfg-leave-policies'] });
    },
    onError: (e) => toastApiError(e),
  });

  const setRolePolicy = useMutation({
    mutationFn: (body: { roleCode: string; policyId: string }) =>
      manufacturingApi.setHrmLeavePolicyRoleRule(body),
    onSuccess: () => {
      toast.success('Role mapping saved');
      qc.invalidateQueries({ queryKey: ['mfg-leave-policies'] });
    },
    onError: (e) => toastApiError(e),
  });

  const initBalances = useMutation({
    mutationFn: () =>
      manufacturingApi.initHrmLeaveBalances({
        employeeId: initEmployeeId.trim() || undefined,
        syncFromPolicy,
      }),
    onSuccess: (data) => {
      const n = (data as { employeesInitialized?: number })?.employeesInitialized ?? 0;
      toast.success(`Balances synced for ${n} employee(s)`);
      qc.invalidateQueries({ queryKey: ['mfg-leave-balances'] });
    },
    onError: (e) => toastApiError(e),
  });

  const apply = useMutation({
    mutationFn: () =>
      manufacturingApi.applyHrmLeave({ ...applyForm, days: Number(applyForm.days) }),
    onSuccess: () => {
      toast.success('Leave applied');
      qc.invalidateQueries({ queryKey: ['mfg-leave-requests'] });
      qc.invalidateQueries({ queryKey: ['mfg-leave-balances'] });
    },
    onError: (e) => toastApiError(e),
  });

  const review = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      manufacturingApi.reviewHrmLeave(id, { status }),
    onSuccess: () => {
      toast.success('Leave updated');
      qc.invalidateQueries({ queryKey: ['mfg-leave-requests'] });
      qc.invalidateQueries({ queryKey: ['mfg-leave-balances'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-att'] });
    },
  });

  const revoke = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      manufacturingApi.revokeHrmLeave(id, reason ? { reason } : undefined),
    onSuccess: () => {
      toast.success('Leave revoked');
      qc.invalidateQueries({ queryKey: ['mfg-leave-requests'] });
      qc.invalidateQueries({ queryKey: ['mfg-leave-balances'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-att'] });
    },
    onError: (e) => toastApiError(e, 'Could not revoke leave'),
  });

  const updateBal = useMutation({
    mutationFn: ({ id, allotted }: { id: string; allotted: number }) =>
      manufacturingApi.updateHrmLeaveBalance(id, { allotted }),
    onSuccess: () => {
      toast.success('Balance updated');
      qc.invalidateQueries({ queryKey: ['mfg-leave-balances'] });
    },
    onError: (e) => toastApiError(e),
  });

  const requests = (reqQ.data as { requests?: Record<string, unknown>[] })?.requests ?? [];
  const balances = (balQ.data as { balances?: Record<string, unknown>[] })?.balances ?? [];

  function leaveStatusLabel(r: Record<string, unknown>) {
    const status = String(r.status ?? '');
    if (status === 'CANCELLED' && r.approvedAt) return 'Revoked';
    return status;
  }

  function getPolicyLineEdit(policy: LeavePolicy, typeId: string) {
    const edits = policyEdits[policy.id];
    if (edits?.[typeId] !== undefined) return edits[typeId];
    const line = policy.lines.find((l) => l.leaveTypeId === typeId);
    return line != null ? String(line.annualDays) : '';
  }

  function setPolicyLineEdit(policyId: string, typeId: string, value: string) {
    setPolicyEdits((prev) => ({
      ...prev,
      [policyId]: { ...prev[policyId], [typeId]: value },
    }));
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-emerald-100 bg-gradient-to-r from-emerald-50/90 to-teal-50/50 px-4 py-3 text-sm text-stone-800">
        <strong>How leave works:</strong>{' '}
        <span className="text-stone-600">
          1) Define leave types → 2) Create a <em>policy</em> (days per type) and map it to app{' '}
          <strong>roles</strong> → 3) Run <strong>Sync balances</strong> so each employee gets days from their role
          (designation override wins if set on HR → Designations).
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {LEAVE_SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={cn(
              'rounded-full px-4 py-2 text-sm font-semibold transition',
              section === s.id
                ? 'bg-emerald-800 text-white shadow-sm'
                : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50',
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === 'policies' && (
        <>
          <MfgCard className="space-y-3">
            <h3 className="font-bold text-stone-900">Leave types</h3>
            <p className="text-xs text-stone-500">Master list (CL, SL, EL, LOP). Policies pick days from these types.</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
              <MfgField label="Code">
                <MfgInput value={typeForm.code} onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value })} placeholder="CL" />
              </MfgField>
              <MfgField label="Name">
                <MfgInput value={typeForm.name} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} placeholder="Casual leave" />
              </MfgField>
              <MfgField label="Default days">
                <MfgInput type="number" step="0.5" value={typeForm.annualDays} onChange={(e) => setTypeForm({ ...typeForm, annualDays: e.target.value })} />
              </MfgField>
              <label className="flex items-center gap-2 text-sm pb-2">
                <input type="checkbox" checked={typeForm.isPaid} onChange={(e) => setTypeForm({ ...typeForm, isPaid: e.target.checked })} />
                Paid
              </label>
              <MfgBtn onClick={() => addLeaveType.mutate()} disabled={!typeForm.code.trim() || !typeForm.name.trim()}>
                Add type
              </MfgBtn>
            </div>
            <ul className="flex flex-wrap gap-2 text-xs">
              {types.map((t) => (
                <li key={t.id} className="rounded-full bg-stone-100 px-3 py-1 font-medium">
                  {t.name} ({t.code}) · {t.annualDays ?? 0}d · {t.isPaid ? 'Paid' : 'Unpaid'}
                </li>
              ))}
            </ul>
          </MfgCard>

          <MfgCard className="space-y-4">
            <div>
              <h3 className="font-bold text-stone-900">Role-wise leave policies</h3>
              <p className="text-xs text-stone-500 mt-1">
                One policy per role (branch biller, branch manager, etc.). Employees inherit from{' '}
                <code className="text-2xs bg-stone-100 px-1 rounded">roleCode</code> on their profile.
              </p>
            </div>

            {policiesQ.isError ? (
              <p className="text-sm text-rose-700">Could not load policies. If tables are missing, run local SQL: infrastructure/local/manual_leave_policies.sql</p>
            ) : null}

            <div className="grid gap-3 lg:grid-cols-2">
              {policies.map((p) => (
                <div key={p.id} className="rounded-xl border border-stone-200 bg-white p-4 space-y-3 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-stone-900">{p.name}</p>
                      <p className="text-2xs font-mono text-stone-500">{p.code}{p.isDefault ? ' · default fallback' : ''}</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {p.roleRules.map((r) => (
                        <span key={r.roleCode} className="rounded-full bg-emerald-50 text-emerald-900 px-2 py-0.5 text-2xs font-semibold">
                          {r.roleCode.replace('MFG_', '')}
                        </span>
                      ))}
                      {!p.roleRules.length ? (
                        <span className="text-2xs text-stone-400">No roles mapped</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    {types.map((t) => (
                      <MfgField key={t.id} label={`${t.code} days`}>
                        <MfgInput
                          type="number"
                          step="0.5"
                          value={getPolicyLineEdit(p, t.id)}
                          onChange={(e) => setPolicyLineEdit(p.id, t.id, e.target.value)}
                        />
                      </MfgField>
                    ))}
                  </div>
                  <MfgBtn
                    size="sm"
                    variant="secondary"
                    disabled={savePolicyLines.isPending}
                    onClick={() => {
                      const lines = types.map((t) => ({
                        leaveTypeId: t.id,
                        annualDays: Number(getPolicyLineEdit(p, t.id) || 0),
                      }));
                      savePolicyLines.mutate({ id: p.id, lines });
                    }}
                  >
                    Save policy days
                  </MfgBtn>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/80 p-4 space-y-3">
              <h4 className="text-sm font-bold text-stone-800">New policy</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <MfgField label="Policy code">
                  <MfgInput value={policyForm.code} onChange={(e) => setPolicyForm({ ...policyForm, code: e.target.value })} placeholder="WAREHOUSE_STAFF" />
                </MfgField>
                <MfgField label="Display name">
                  <MfgInput value={policyForm.name} onChange={(e) => setPolicyForm({ ...policyForm, name: e.target.value })} placeholder="Warehouse staff" />
                </MfgField>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {types.map((t) => (
                  <MfgField key={t.id} label={t.code}>
                    <MfgInput
                      type="number"
                      step="0.5"
                      placeholder={String(t.annualDays ?? 0)}
                      value={policyForm.lineDays[t.id] ?? ''}
                      onChange={(e) =>
                        setPolicyForm({
                          ...policyForm,
                          lineDays: { ...policyForm.lineDays, [t.id]: e.target.value },
                        })
                      }
                    />
                  </MfgField>
                ))}
              </div>
              <div>
                <p className="text-xs font-semibold text-stone-600 mb-2">Assign to roles (optional)</p>
                <div className="flex flex-wrap gap-2">
                  {roles.map((r) => {
                    const on = policyForm.assignRoles.includes(r.code);
                    return (
                      <button
                        key={r.code}
                        type="button"
                        onClick={() =>
                          setPolicyForm({
                            ...policyForm,
                            assignRoles: on
                              ? policyForm.assignRoles.filter((c) => c !== r.code)
                              : [...policyForm.assignRoles, r.code],
                          })
                        }
                        className={cn(
                          'rounded-lg px-3 py-1.5 text-xs font-semibold border',
                          on ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-stone-200 bg-white',
                        )}
                      >
                        {r.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <MfgBtn
                onClick={() => createPolicy.mutate()}
                disabled={!policyForm.code.trim() || !policyForm.name.trim() || createPolicy.isPending}
              >
                Create policy
              </MfgBtn>
            </div>

            <div className="overflow-x-auto">
              <h4 className="text-sm font-bold text-stone-800 mb-2">Map app role → policy</h4>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Policy</th>
                    <th className="py-2">Save</th>
                  </tr>
                </thead>
                <tbody>
                  {roles.map((r) => (
                    <RolePolicyRow
                      key={r.code}
                      roleCode={r.code}
                      roleName={r.name}
                      policies={policies}
                      policyId={policyByRole.get(r.code) ?? ''}
                      saving={setRolePolicy.isPending}
                      onSave={(policyId) => setRolePolicy.mutate({ roleCode: r.code, policyId })}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </MfgCard>
        </>
      )}

      {section === 'requests' && (
        <>
          <MfgCard className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MfgField label="Employee">
              <MfgSelect value={applyForm.employeeId} onChange={(e) => setApplyForm({ ...applyForm, employeeId: e.target.value })}>
                <option value="">Select</option>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
              </MfgSelect>
            </MfgField>
            <MfgField label="Leave type">
              <MfgSelect value={applyForm.leaveTypeId} onChange={(e) => setApplyForm({ ...applyForm, leaveTypeId: e.target.value })}>
                <option value="">Select</option>
                {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </MfgSelect>
            </MfgField>
            <MfgField label="From">
              <MfgInput type="date" value={applyForm.fromDate} onChange={(e) => setApplyForm({ ...applyForm, fromDate: e.target.value })} />
            </MfgField>
            <MfgField label="To">
              <MfgInput type="date" value={applyForm.toDate} onChange={(e) => setApplyForm({ ...applyForm, toDate: e.target.value })} />
            </MfgField>
            <MfgField label="Days">
              <MfgInput type="number" step="0.5" value={applyForm.days} onChange={(e) => setApplyForm({ ...applyForm, days: e.target.value })} />
            </MfgField>
            <MfgField label="Reason">
              <MfgInput value={applyForm.reason} onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })} />
            </MfgField>
            <div className="flex items-end">
              <MfgBtn onClick={() => apply.mutate()} disabled={!applyForm.employeeId || !applyForm.leaveTypeId}>Apply leave</MfgBtn>
            </div>
          </MfgCard>

          <MfgCard padding="sm" className="overflow-x-auto">
            <h3 className="font-semibold mb-2">Leave requests</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                  <th className="py-2 pr-3">Employee</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Dates</th>
                  <th className="py-2 pr-3">Days</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id as string} className="border-b border-stone-100">
                    <td className="py-2 pr-3">{(r.employee as { fullName?: string })?.fullName}</td>
                    <td className="py-2 pr-3">{(r.leaveType as { name?: string })?.name}</td>
                    <td className="py-2 pr-3 text-xs">{String(r.fromDate).slice(0, 10)} – {String(r.toDate).slice(0, 10)}</td>
                    <td className="py-2 pr-3">{r.days as number}</td>
                    <td className="py-2 pr-3 font-medium">{leaveStatusLabel(r)}</td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-1">
                        {r.status === 'PENDING' && (
                          <>
                            <MfgBtn size="sm" onClick={() => review.mutate({ id: r.id as string, status: 'APPROVED' })}><Check size={14} /></MfgBtn>
                            <MfgBtn size="sm" variant="ghost" onClick={() => review.mutate({ id: r.id as string, status: 'REJECTED' })}><X size={14} /></MfgBtn>
                          </>
                        )}
                        {r.status === 'APPROVED' && (
                          <MfgBtn
                            size="sm"
                            variant="secondary"
                            disabled={revoke.isPending}
                            onClick={() => {
                              if (!window.confirm('Revoke this leave? Balance will be restored.')) return;
                              const reason = window.prompt('Reason (optional)')?.trim();
                              revoke.mutate({ id: r.id as string, reason: reason || undefined });
                            }}
                          >
                            <RotateCcw size={14} className="mr-1" /> Revoke
                          </MfgBtn>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgCard>
        </>
      )}

      {section === 'balances' && (
        <>
          <MfgCard className="space-y-3">
            <h3 className="font-bold text-stone-900">Sync balances from policy</h3>
            <p className="text-sm text-stone-500">
              Pulls allotted days from each employee&apos;s role/designation policy for the current year. Use after changing policies or onboarding staff.
            </p>
            <div className="flex flex-wrap gap-3 items-end">
              <MfgField label="Scope">
                <MfgSelect value={initEmployeeId} onChange={(e) => setInitEmployeeId(e.target.value)}>
                  <option value="">All active employees</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                </MfgSelect>
              </MfgField>
              <label className="flex items-center gap-2 text-sm pb-2">
                <input type="checkbox" checked={syncFromPolicy} onChange={(e) => setSyncFromPolicy(e.target.checked)} />
                Use role / designation policy
              </label>
              <MfgBtn onClick={() => initBalances.mutate()} disabled={initBalances.isPending}>
                Sync balances
              </MfgBtn>
            </div>
          </MfgCard>

          <MfgCard padding="sm" className="overflow-x-auto">
            <h3 className="font-semibold mb-2">Leave balances</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-2xs uppercase text-stone-500 border-b">
                  <th className="py-2 pr-3">Employee</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Allotted</th>
                  <th className="py-2 pr-3">Used</th>
                  <th className="py-2 pr-3">Remaining</th>
                  <th className="py-2">Manual adjust</th>
                </tr>
              </thead>
              <tbody>
                {balances.slice(0, 80).map((b) => (
                  <tr key={b.id as string} className="border-b border-stone-100">
                    <td className="py-2 pr-3">{(b.employee as { fullName?: string })?.fullName}</td>
                    <td className="py-2 pr-3">{(b.leaveType as { name?: string })?.name}</td>
                    <td className="py-2 pr-3">{b.allotted as number}</td>
                    <td className="py-2 pr-3">{b.used as number}</td>
                    <td className="py-2 pr-3 font-medium">{b.remaining as number}</td>
                    <td className="py-2">
                      <LeaveAllottedEditor
                        allotted={b.allotted as number}
                        onSave={(allotted) => updateBal.mutate({ id: b.id as string, allotted })}
                        saving={updateBal.isPending}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgCard>
        </>
      )}
    </div>
  );
}

function RolePolicyRow({
  roleCode,
  roleName,
  policies,
  policyId,
  saving,
  onSave,
}: {
  roleCode: string;
  roleName: string;
  policies: LeavePolicy[];
  policyId: string;
  saving: boolean;
  onSave: (policyId: string) => void;
}) {
  const [local, setLocal] = useState(policyId);
  useEffect(() => setLocal(policyId), [policyId]);
  return (
    <tr className="border-b border-stone-100">
      <td className="py-2 pr-3">
        <p className="font-medium">{roleName}</p>
        <p className="text-2xs font-mono text-stone-500">{roleCode}</p>
      </td>
      <td className="py-2 pr-3">
        <MfgSelect value={local} onChange={(e) => setLocal(e.target.value)}>
          <option value="">—</option>
          {policies.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </MfgSelect>
      </td>
      <td className="py-2">
        <MfgBtn size="sm" disabled={!local || saving} onClick={() => onSave(local)}>Save</MfgBtn>
      </td>
    </tr>
  );
}
