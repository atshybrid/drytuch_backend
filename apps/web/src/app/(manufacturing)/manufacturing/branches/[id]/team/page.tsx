'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileUp, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { mfgCanBranchManage, mfgCanBranchHq } from '@/features/manufacturing/branches/branch-permissions';
import { getMfgPermissions, mfgCanReviewFaceEnrollment } from '@/lib/mfg-permissions';
import { AttendanceFaceApprovalsPanel } from '@/features/manufacturing/attendance/attendance-face-approvals-panel';

const ROLE_LABEL: Record<string, string> = {
  MANAGER: 'Branch manager',
  SALES: 'Sales',
  ASSISTANT: 'Assistant',
};

function occupiesManagerSlot(s: { staffRole: string; approvalStatus?: string }) {
  if (s.staffRole !== 'MANAGER') return false;
  const st = s.approvalStatus ?? 'ACTIVE';
  return st === 'ACTIVE' || st === 'PENDING_APPROVAL';
}

export default function BranchTeamPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const perms = getMfgPermissions();
  const canReviewFace = mfgCanReviewFaceEnrollment(perms);
  const [staffForm, setStaffForm] = useState({ employeeId: '', staffRole: 'SALES' });
  const [quickEmployee, setQuickEmployee] = useState({ fullName: '', mobile: '', staffRole: 'SALES' });
  const [showQuickEmployee, setShowQuickEmployee] = useState(false);

  const q = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const empQ = useQuery({
    queryKey: ['mfg-employees'],
    queryFn: () => manufacturingApi.employees(true),
    enabled: mfgCanBranchManage(perms),
  });

  const branch = q.data?.branch as Record<string, unknown> | undefined;
  const staff = (branch?.staff ?? []) as Array<{
    id: string;
    staffRole: string;
    approvalStatus?: string;
    agreementDocUrl?: string | null;
    employee: { id: string; fullName: string; employeeCode: string };
  }>;
  const employees = (empQ.data?.employees ?? []) as Array<{ id: string; fullName: string; employeeCode: string }>;

  const managerOnBranch = staff.find(occupiesManagerSlot);
  const managerSlotTaken = Boolean(managerOnBranch);
  const canPickManagerForEmployee = (employeeId: string) =>
    !managerSlotTaken || managerOnBranch?.employee.id === employeeId;

  const assignM = useMutation({
    mutationFn: () =>
      manufacturingApi.assignRetailBranchStaff(id, {
        employeeId: staffForm.employeeId,
        staffRole: staffForm.staffRole,
      }),
    onSuccess: () => {
      toast.success('Saved — HR approval may be required');
      setStaffForm({ employeeId: '', staffRole: 'SALES' });
      qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const removeM = useMutation({
    mutationFn: (employeeId: string) => manufacturingApi.removeRetailBranchStaff(id, employeeId),
    onSuccess: () => {
      toast.success('Removed from branch');
      qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const quickEmployeeM = useMutation({
    mutationFn: async () => {
      const warehouseId = (branch?.warehouse as { id?: string } | undefined)?.id;
      const staffRole = quickEmployee.staffRole;
      const roleCode =
        staffRole === 'MANAGER'
          ? 'MFG_BRANCH_MANAGER'
          : staffRole === 'ASSISTANT'
            ? 'MFG_BRANCH_ATTENDANCE'
            : 'MFG_EMPLOYEE';
      const legalEntityId = (branch as { legalEntityId?: string } | undefined)?.legalEntityId;
      const created = await manufacturingApi.createEmployee({
        fullName: quickEmployee.fullName.trim(),
        mobile: quickEmployee.mobile.trim(),
        employeeType: 'PERMANENT',
        wageType: 'MONTHLY',
        workPlacement: 'TRADE_BRANCH',
        roleCode,
        legalEntityId,
        enableLoginAccess: true,
        joinedAt: new Date().toISOString().slice(0, 10),
        warehouseAssignments: warehouseId
          ? [{ warehouseId, staffRole: 'KEEPER', isPrimary: true }]
          : undefined,
      });
      const employeeId = (created as { employee?: { id: string } }).employee?.id;
      if (!employeeId) throw new Error('Employee id missing');
      await manufacturingApi.assignRetailBranchStaff(id, {
        employeeId,
        staffRole: quickEmployee.staffRole,
        isPrimary: quickEmployee.staffRole === 'MANAGER',
      });
    },
    onSuccess: () => {
      toast.success('Employee created & assigned');
      setQuickEmployee({ fullName: '', mobile: '', staffRole: 'SALES' });
      setShowQuickEmployee(false);
      qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
      qc.invalidateQueries({ queryKey: ['mfg-employees'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  if (!mfgCanBranchManage(perms) && !mfgCanBranchHq(perms)) {
    return <p className="text-sm text-stone-500">You don&apos;t have access to manage branch team.</p>;
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-lg font-semibold text-stone-900">Branch team</h2>
        <p className="text-sm text-stone-500 mt-1">
          Assign staff for counter sales & stock. <strong className="font-medium text-stone-700">One branch manager per outlet</strong> — remove or change the current manager before adding another. New assignments need HR / owner approval unless you are HQ.
        </p>
        {managerSlotTaken && managerOnBranch ? (
          <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">
            Manager: <span className="font-semibold">{managerOnBranch.employee.fullName}</span>
            {managerOnBranch.approvalStatus && managerOnBranch.approvalStatus !== 'ACTIVE'
              ? ` (${managerOnBranch.approvalStatus.replace(/_/g, ' ').toLowerCase()})`
              : ''}
            . Only one manager is allowed on this branch.
          </p>
        ) : null}
        {mfgCanBranchHq(perms) && (
          <Link href="/manufacturing/branches/staff/pending" className="text-sm text-emerald-800 underline mt-2 inline-block">
            Review pending approvals →
          </Link>
        )}
      </div>

      {canReviewFace ? <AttendanceFaceApprovalsPanel /> : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {staff.length === 0 ? (
          <MfgCard className="p-6 text-sm text-stone-500 sm:col-span-2">No staff assigned yet.</MfgCard>
        ) : (
          staff.map((s) => (
            <MfgCard key={s.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{s.employee.fullName}</p>
                  <p className="text-xs text-stone-500">
                    {ROLE_LABEL[s.staffRole] ?? s.staffRole} · {s.employee.employeeCode}
                  </p>
                  {s.approvalStatus && s.approvalStatus !== 'ACTIVE' && (
                    <span className="inline-block mt-1 text-2xs rounded bg-amber-100 text-amber-900 px-1.5 py-0.5">
                      {s.approvalStatus.replace('_', ' ')}
                    </span>
                  )}
                </div>
                <MfgBtn size="sm" variant="ghost" onClick={() => removeM.mutate(s.employee.id)}>Remove</MfgBtn>
              </div>
              {s.agreementDocUrl ? (
                <a href={s.agreementDocUrl} target="_blank" rel="noreferrer" className="text-xs text-emerald-800 underline">
                  View agreement
                </a>
              ) : (
                <label className="flex items-center gap-1 text-xs text-stone-500 cursor-pointer">
                  <FileUp size={12} /> Upload agreement
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        await manufacturingApi.uploadStaffAgreement(id, s.employee.id, file);
                        toast.success('Uploaded');
                        qc.invalidateQueries({ queryKey: ['mfg-retail-branch', id] });
                      } catch (err) {
                        toast.error(err instanceof ApiError ? err.message : 'Upload failed');
                      } finally {
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
              )}
            </MfgCard>
          ))
        )}
      </div>

      <MfgCard className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold flex items-center gap-2"><UserPlus size={16} /> Add team member</p>
          <div className="flex gap-2">
            {managerSlotTaken ? (
              <MfgBtn size="sm" variant="secondary" disabled title="This branch already has a manager">
                Add branch manager
              </MfgBtn>
            ) : (
              <Link
                href={`/manufacturing/hrm/employees/new?returnBranchId=${id}&retailBranchId=${id}&workPlacement=TRADE_BRANCH&branchManager=1&roleCode=MFG_BRANCH_MANAGER&staffRole=MANAGER`}
              >
                <MfgBtn size="sm" variant="secondary">Add branch manager</MfgBtn>
              </Link>
            )}
            <MfgBtn size="sm" variant="secondary" onClick={() => setShowQuickEmployee((v) => !v)}>
              Quick add
            </MfgBtn>
          </div>
        </div>

        {showQuickEmployee && (
          <div className="grid gap-3 sm:grid-cols-4 items-end rounded-xl border border-emerald-100 bg-emerald-50/40 p-3">
            <MfgField label="Full name">
              <MfgInput value={quickEmployee.fullName} onChange={(e) => setQuickEmployee((f) => ({ ...f, fullName: e.target.value }))} />
            </MfgField>
            <MfgField label="Mobile">
              <MfgInput value={quickEmployee.mobile} onChange={(e) => setQuickEmployee((f) => ({ ...f, mobile: e.target.value }))} />
            </MfgField>
            <MfgField label="Role">
              <MfgSelect
                value={quickEmployee.staffRole}
                onChange={(e) => setQuickEmployee((f) => ({ ...f, staffRole: e.target.value }))}
              >
                <option value="MANAGER" disabled={managerSlotTaken}>Manager{managerSlotTaken ? ' (slot taken)' : ''}</option>
                <option value="SALES">Sales</option>
                <option value="ASSISTANT">Assistant</option>
              </MfgSelect>
            </MfgField>
            <MfgBtn
              disabled={!quickEmployee.fullName.trim() || !quickEmployee.mobile.trim() || quickEmployeeM.isPending}
              onClick={() => quickEmployeeM.mutate()}
            >
              Create & assign
            </MfgBtn>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3 items-end border-t border-stone-100 pt-4">
          <MfgField label="Existing employee">
            <MfgSelect value={staffForm.employeeId} onChange={(e) => setStaffForm((f) => ({ ...f, employeeId: e.target.value }))}>
              <option value="">Select…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Branch role">
            <MfgSelect
              value={staffForm.staffRole}
              onChange={(e) => setStaffForm((f) => ({ ...f, staffRole: e.target.value }))}
            >
              <option
                value="MANAGER"
                disabled={!canPickManagerForEmployee(staffForm.employeeId)}
              >
                Manager{managerSlotTaken && !canPickManagerForEmployee(staffForm.employeeId) ? ' (slot taken)' : ''}
              </option>
              <option value="SALES">Sales</option>
              <option value="ASSISTANT">Assistant</option>
            </MfgSelect>
          </MfgField>
          <MfgBtn
            disabled={
              !staffForm.employeeId ||
              assignM.isPending ||
              (staffForm.staffRole === 'MANAGER' && !canPickManagerForEmployee(staffForm.employeeId))
            }
            onClick={() => assignM.mutate()}
          >
            Assign
          </MfgBtn>
        </div>
      </MfgCard>
    </div>
  );
}
