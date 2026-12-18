'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MFG_EMPLOYEES_QUERY_KEY } from '@/features/manufacturing/employees/queries/use-employees';
import { ApiError } from '@/lib/api/client';
import { mfgCanManageHrm } from '@/lib/mfg-permissions';
import { formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgResponsiveTable,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { HrmSubNav } from '@/components/manufacturing/hrm-sub-nav';
import {
  HrmExitTab,
  HrmFactoryGeoConfig,
  HrmLeaveTab,
  HrmPayrollLineEditor,
} from '@/components/manufacturing/hrm-advanced-panels';

type Tab = 'masters' | 'leave' | 'payroll' | 'exit';

function istToday() {
  const d = new Date();
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
}

function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function toastApiError(e: unknown, fallback = 'Request failed') {
  if (e instanceof ApiError) toast.error(e.message);
  else if (e instanceof Error) toast.error(e.message);
  else toast.error(fallback);
}

function HrmDeskPage() {
  const canManage = mfgCanManageHrm();
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const tab = (searchParams.get('tab') as Tab) || 'masters';
  const [masterDept, setMasterDept] = useState('');
  const [masterDesig, setMasterDesig] = useState({ name: '', departmentId: '' });
  const [masterShift, setMasterShift] = useState({ name: '', startTime: '09:00', endTime: '18:00' });
  const [payFrom, setPayFrom] = useState(monthStart());
  const [payTo, setPayTo] = useState(istToday());
  const [selectedPayrollRun, setSelectedPayrollRun] = useState<string | null>(null);

  const deptQ = useQuery({ queryKey: ['mfg-hrm-depts'], queryFn: () => manufacturingApi.hrmDepartments() });
  const desigQ = useQuery({ queryKey: ['mfg-hrm-desigs'], queryFn: () => manufacturingApi.hrmDesignations() });
  const shiftQ = useQuery({ queryKey: ['mfg-hrm-shifts'], queryFn: () => manufacturingApi.hrmShifts() });
  const empQ = useQuery({
    queryKey: MFG_EMPLOYEES_QUERY_KEY(),
    queryFn: () => manufacturingApi.employees(false),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const payPreviewQ = useQuery({
    queryKey: ['mfg-hrm-pay-preview', payFrom, payTo],
    queryFn: () => manufacturingApi.hrmPayrollPreview(payFrom, payTo),
    enabled: tab === 'payroll',
  });
  const payRunsQ = useQuery({
    queryKey: ['mfg-hrm-pay-runs'],
    queryFn: () => manufacturingApi.hrmPayrollRuns(),
    enabled: tab === 'payroll',
  });
  const payRunDetailQ = useQuery({
    queryKey: ['mfg-hrm-pay-run', selectedPayrollRun],
    queryFn: () => manufacturingApi.getHrmPayrollRun(selectedPayrollRun!),
    enabled: !!selectedPayrollRun,
  });

  const departments = (deptQ.data as { departments?: { id: string; name: string; code: string; isActive: boolean; _count?: { employees: number } }[] })?.departments ?? [];
  const designations = (desigQ.data as { designations?: { id: string; name: string; department?: { name: string }; isActive: boolean }[] })?.designations ?? [];
  const shifts = (shiftQ.data as { shifts?: { id: string; name: string; startTime: string; endTime: string; isActive: boolean }[] })?.shifts ?? [];
  const employees = (empQ.data?.employees ?? []) as Record<string, unknown>[];
  const payPreview = payPreviewQ.data as { lines?: Record<string, unknown>[]; totalNet?: number; totalGross?: number; totalDeductions?: number } | undefined;
  const payRuns = (payRunsQ.data as { runs?: Record<string, unknown>[] })?.runs ?? [];

  const addDept = useMutation({
    mutationFn: () => manufacturingApi.createHrmDepartment({ name: masterDept }),
    onSuccess: () => {
      toast.success('Department added');
      setMasterDept('');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-depts'] });
    },
    onError: (e) => toastApiError(e),
  });

  const addDesig = useMutation({
    mutationFn: () =>
      manufacturingApi.createHrmDesignation({
        name: masterDesig.name,
        departmentId: masterDesig.departmentId || undefined,
      }),
    onSuccess: () => {
      toast.success('Designation added');
      setMasterDesig({ name: '', departmentId: '' });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-desigs'] });
    },
    onError: (e) => toastApiError(e),
  });

  const addShift = useMutation({
    mutationFn: () => manufacturingApi.createHrmShift(masterShift),
    onSuccess: () => {
      toast.success('Shift added');
      setMasterShift({ name: '', startTime: '09:00', endTime: '18:00' });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-shifts'] });
    },
    onError: (e) => toastApiError(e),
  });

  const delDept = useMutation({
    mutationFn: (id: string) => manufacturingApi.deleteHrmDepartment(id),
    onSuccess: (r) => {
      toast.success((r as { deactivated?: boolean })?.deactivated ? 'Department deactivated' : 'Department deleted');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-depts'] });
    },
    onError: (e) => toastApiError(e),
  });

  const delDesig = useMutation({
    mutationFn: (id: string) => manufacturingApi.deleteHrmDesignation(id),
    onSuccess: () => {
      toast.success('Designation removed');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-desigs'] });
    },
    onError: (e) => toastApiError(e),
  });

  const delShift = useMutation({
    mutationFn: (id: string) => manufacturingApi.deleteHrmShift(id),
    onSuccess: () => {
      toast.success('Shift removed');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-shifts'] });
    },
    onError: (e) => toastApiError(e),
  });

  const createPayroll = useMutation({
    mutationFn: () => manufacturingApi.createHrmPayrollRun({ from: payFrom, to: payTo }),
    onSuccess: () => {
      toast.success('Payroll run created');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-pay-runs'] });
    },
    onError: (e) => toastApiError(e),
  });

  const approvePayroll = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'PAID' }) =>
      manufacturingApi.updateHrmPayrollStatus(id, status),
    onSuccess: () => {
      toast.success('Payroll updated');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-pay-runs'] });
    },
  });

  const payRunDetail = (payRunDetailQ.data as { run?: Record<string, unknown> })?.run;

  const empList = employees.map((e) => ({
    id: e.id as string,
    fullName: e.fullName as string,
    employeeCode: e.employeeCode as string,
  }));

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="People"
        title="HR & workforce"
        subtitle="Masters · leave · payroll · exit settlement"
        breadcrumb={[{ label: 'Dashboard', href: '/manufacturing' }, { label: 'HR' }]}
      />

      <Suspense fallback={<div className="h-10" />}>
        <HrmSubNav />
      </Suspense>

      {tab === 'masters' && (
        <div className="space-y-4">
          {!canManage && (
            <MfgCard padding="sm" className="text-sm text-amber-800 bg-amber-50 border-amber-200">
              View only — HR Manager or Owner login required to add or edit masters.
            </MfgCard>
          )}
          <div className="grid gap-6 lg:grid-cols-3">
          <MfgCard>
            <h3 className="font-semibold mb-3">Departments</h3>
            {canManage && (
              <div className="flex gap-2 mb-3">
                <MfgInput placeholder="Name" value={masterDept} onChange={(e) => setMasterDept(e.target.value)} />
                <MfgBtn size="sm" onClick={() => addDept.mutate()} disabled={!masterDept.trim() || addDept.isPending}>
                  <Plus size={14} />
                </MfgBtn>
              </div>
            )}
            <ul className="space-y-1 text-sm max-h-64 overflow-y-auto">
              {departments.map((d) => (
                <li key={d.id} className="flex justify-between items-center py-1 border-b border-stone-50">
                  <span className={!d.isActive ? 'opacity-50' : ''}>{d.name}</span>
                  {canManage && (
                    <MfgBtn size="sm" variant="ghost" onClick={() => delDept.mutate(d.id)}>
                      <Trash2 size={14} />
                    </MfgBtn>
                  )}
                </li>
              ))}
            </ul>
          </MfgCard>

          <MfgCard>
            <h3 className="font-semibold mb-3">Designations</h3>
            {canManage && (
              <div className="space-y-2 mb-3">
                <MfgInput placeholder="Title" value={masterDesig.name} onChange={(e) => setMasterDesig({ ...masterDesig, name: e.target.value })} />
                <MfgSelect value={masterDesig.departmentId} onChange={(e) => setMasterDesig({ ...masterDesig, departmentId: e.target.value })}>
                  <option value="">Any department</option>
                  {departments.filter((d) => d.isActive).map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </MfgSelect>
                <MfgBtn size="sm" onClick={() => addDesig.mutate()} disabled={!masterDesig.name.trim() || addDesig.isPending}>
                  <Plus size={14} /> Add
                </MfgBtn>
              </div>
            )}
            <ul className="space-y-1 text-sm max-h-48 overflow-y-auto">
              {designations.map((d) => (
                <li key={d.id} className="flex justify-between py-1 border-b border-stone-50">
                  <span>{d.name} {d.department ? <span className="text-stone-400">· {d.department.name}</span> : null}</span>
                  {canManage && (
                    <MfgBtn size="sm" variant="ghost" onClick={() => delDesig.mutate(d.id)}>
                      <Trash2 size={14} />
                    </MfgBtn>
                  )}
                </li>
              ))}
            </ul>
          </MfgCard>

          <MfgCard>
            <h3 className="font-semibold mb-3">Shifts</h3>
            {canManage && (
              <div className="space-y-2 mb-3">
                <MfgInput placeholder="Shift name" value={masterShift.name} onChange={(e) => setMasterShift({ ...masterShift, name: e.target.value })} />
                <div className="grid grid-cols-2 gap-2">
                  <MfgInput type="time" value={masterShift.startTime} onChange={(e) => setMasterShift({ ...masterShift, startTime: e.target.value })} />
                  <MfgInput type="time" value={masterShift.endTime} onChange={(e) => setMasterShift({ ...masterShift, endTime: e.target.value })} />
                </div>
                <MfgBtn size="sm" onClick={() => addShift.mutate()} disabled={!masterShift.name.trim() || addShift.isPending}>
                  <Plus size={14} /> Add shift
                </MfgBtn>
              </div>
            )}
            <ul className="space-y-1 text-sm">
              {shifts.map((s) => (
                <li key={s.id} className="flex justify-between py-1 border-b border-stone-50">
                  <span>{s.name} <span className="text-stone-400">{s.startTime}–{s.endTime}</span></span>
                  {canManage && (
                    <MfgBtn size="sm" variant="ghost" onClick={() => delShift.mutate(s.id)}>
                      <Trash2 size={14} />
                    </MfgBtn>
                  )}
                </li>
              ))}
            </ul>
          </MfgCard>
          </div>
          <HrmFactoryGeoConfig canManage={canManage} />
        </div>
      )}

      {tab === 'leave' && <HrmLeaveTab employees={empList} />}

      {tab === 'payroll' && (
        <MfgCard className="text-sm text-stone-700">
          Payroll desk is at{' '}
          <a href="/manufacturing/hrm/payroll" className="font-semibold text-emerald-800 underline">
            HR → Payroll
          </a>{' '}
          — KPIs, payslips, CSV export, draft → approve → paid.
        </MfgCard>
      )}

      {tab === 'exit' && <HrmExitTab employees={empList} />}
    </div>
  );
}

export default function HrmPage() {
  return (
    <Suspense fallback={<div className="text-sm text-stone-500">Loading HR desk…</div>}>
      <HrmDeskPage />
    </Suspense>
  );
}
