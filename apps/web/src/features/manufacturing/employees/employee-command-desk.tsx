'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { downloadEmployeeIdCardPdf } from '@/lib/mfg-id-card-pdf';
import { openPrintPreviewWindow, writePrintPreview } from '@/lib/mfg-print-preview';
import { mfgCanManageHrm, mfgCanEnrollEmployeeFace } from '@/lib/mfg-permissions';
import { HrmFaceEnroll } from '@/components/manufacturing/hrm-advanced-panels';
import {
  employeeDeskDesignationKind,
  employeeDeskDesignationLabel,
  employeeDeskOutletLines,
} from './employee-desk-labels';
import { placementLabel } from './employee-placement';
import type { Employee as HrmEmployee } from './employee.types';
import {
  EmployeeCommandTable,
  type BulkAction,
  type Employee as CommandEmployee,
  type RowAction,
} from './EmployeeCommandTable';

function mapToCommandRow(e: HrmEmployee): CommandEmployee {
  const branch = e.primaryRetailBranch;
  const group = branch?.id ? 'branch' : 'hq';
  const monthly =
    e.wageType === 'MONTHLY' && e.monthlySalary != null
      ? Number(e.monthlySalary)
      : e.dailyWage != null
        ? Number(e.dailyWage) * 26
        : 0;

  const outlet = employeeDeskOutletLines(e, e.primaryRetailBranch);

  return {
    recordId: e.id,
    code: e.employeeCode || e.id.slice(0, 8),
    name: e.fullName,
    mobile: e.mobile?.replace(/\s/g, '') || '—',
    designation: employeeDeskDesignationLabel(e),
    designationKind: employeeDeskDesignationKind(e),
    appRole: '',
    type: placementLabel(e.workPlacement ?? undefined),
    group,
    outlet: outlet.title,
    outletLocation: outlet.location,
    company: e.legalEntityName || '—',
    category: placementLabel(e.workPlacement ?? undefined),
    status: e.isActive ? 'Active' : 'Inactive',
    ctcPerMonth: monthly,
    faceEnrolled: e.faceEnrollmentStatus === 'ACTIVE',
  };
}

type EmployeeCommandDeskProps = {
  employees: HrmEmployee[];
  loading: boolean;
  isError?: boolean;
  error?: unknown;
  refetch: () => void;
};

export function EmployeeCommandDesk({
  employees,
  loading,
  isError = false,
  error,
  refetch,
}: EmployeeCommandDeskProps) {
  const router = useRouter();
  const canManage = mfgCanManageHrm();
  const canEnrollFace = mfgCanEnrollEmployeeFace();
  const [faceModal, setFaceModal] = useState<{ id: string; name: string } | null>(null);

  const rows = useMemo(() => employees.map(mapToCommandRow), [employees]);

  const findHrm = useCallback(
    (row: CommandEmployee) => employees.find((e) => e.id === row.recordId),
    [employees],
  );

  const onAction = useCallback(
    async (action: RowAction, row: CommandEmployee) => {
      const hrm = findHrm(row);
      if (!hrm?.id) {
        toast.error('Employee not found');
        return;
      }
      const branchId = hrm.primaryRetailBranch?.id;

      switch (action) {
        case 'Edit':
          router.push(`/manufacturing/hrm/employees/${hrm.id}/edit`);
          return;
        case 'Reset MPIN': {
          if (!canManage) {
            toast.error('You cannot reset login MPIN');
            return;
          }
          const digits = (hrm.mobile ?? '').replace(/\D/g, '');
          const mobile10 = digits.length >= 10 ? digits.slice(-10) : '';
          if (!/^[6-9]\d{9}$/.test(mobile10)) {
            toast.error('Add a valid 10-digit mobile on the employee first');
            return;
          }
          const defaultPin = mobile10.slice(-4);
          if (
            !window.confirm(
              `Reset app login MPIN for ${hrm.fullName}?\n\nMobile: ${mobile10}\nNew MPIN: ${defaultPin} (last 4 digits of mobile)`,
            )
          ) {
            return;
          }
          try {
            const data = (await manufacturingApi.inviteEmployee(hrm.id, {
              mobile: mobile10,
              roleCode: hrm.roleCode?.trim() || 'MFG_EMPLOYEE',
            })) as { defaultMpin?: string; message?: string };
            const mpin = data.defaultMpin ?? defaultPin;
            toast.success(`Login MPIN reset to ${mpin}`, { duration: 8000 });
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'MPIN reset failed');
          }
          return;
        }
        case 'Face ID':
        case 'Re-enroll face':
          if (!canEnrollFace) {
            toast.error('You cannot enroll face on this account');
            return;
          }
          setFaceModal({ id: hrm.id, name: hrm.fullName });
          return;
        case 'Preview': {
          const win = openPrintPreviewWindow(`ID · ${hrm.fullName}`);
          if (!win) {
            toast.error('Allow pop-ups to open the ID card preview');
            return;
          }
          try {
            const data = await manufacturingApi.hrmEmployeeIdCard(hrm.id, branchId ?? undefined);
            if (!data.html) throw new Error('Could not build ID card');
            writePrintPreview(win, data.html, data.orientation === 'horizontal' ? 'horizontal' : 'vertical');
          } catch (err) {
            win.close();
            toast.error(err instanceof Error ? err.message : 'Preview failed');
          }
          return;
        }
        case 'PDF': {
          try {
            const data = await manufacturingApi.hrmEmployeeIdCard(hrm.id, branchId ?? undefined);
            if (!data.html) throw new Error('Could not build ID card');
            await downloadEmployeeIdCardPdf(
              data.html,
              data.fileName ?? `id-${hrm.fullName.replace(/\s+/g, '-')}.pdf`,
              data.orientation === 'horizontal' ? 'horizontal' : 'vertical',
            );
            toast.success('ID card PDF downloaded');
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'PDF failed');
          }
          return;
        }
        case 'QR': {
          try {
            const data = await manufacturingApi.hrmEmployeeIdCard(hrm.id, branchId ?? undefined);
            const url = (data as { qrPngDataUrl?: string }).qrPngDataUrl;
            if (!url) throw new Error('QR not available');
            const a = document.createElement('a');
            a.href = url;
            a.download = `qr-${hrm.fullName.replace(/\s+/g, '-')}.png`;
            a.click();
            toast.success('QR downloaded');
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'QR failed');
          }
          return;
        }
        default:
          break;
      }
    },
    [canEnrollFace, canManage, findHrm, router],
  );

  const onStatusChange = useCallback(
    async (row: CommandEmployee, active: boolean) => {
      if (!canManage) {
        toast.error('You cannot change employee status');
        return;
      }
      const hrm = findHrm(row);
      if (!hrm?.id) return;
      try {
        await manufacturingApi.updateEmployee(hrm.id, { isActive: active });
        toast.success(active ? 'Marked active' : 'Marked inactive');
        await refetch();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Update failed');
      }
    },
    [canManage, findHrm, refetch],
  );

  const onBulk = useCallback((action: BulkAction, list: CommandEmployee[]) => {
    if (action === 'ID cards') {
      toast.message(`ID cards · ${list.length} selected — open each row Actions → PDF, or use bulk export later.`);
      return;
    }
    toast.message(`Face ID reminder · ${list.length} staff — follow up in mobile app or HR desk.`);
  }, []);

  if (isError) {
    const msg = error instanceof Error ? error.message : 'Could not load employees';
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-8 text-center text-sm text-red-900">
        <p className="font-semibold">{msg}</p>
        <button
          type="button"
          className="mt-3 rounded-xl bg-red-800 px-4 py-2 text-xs font-bold text-white"
          onClick={() => void refetch()}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <>
      <EmployeeCommandTable
        employees={rows}
        loading={loading}
        pageSize={25}
        embedded
        canResetMpin={canManage}
        onAction={onAction}
        onStatusChange={canManage ? onStatusChange : undefined}
        onBulk={onBulk}
      />
      {faceModal ? (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Face enrollment"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="font-bold text-stone-900">Face ID · {faceModal.name}</p>
              <button
                type="button"
                className="text-sm font-semibold text-stone-600 hover:text-stone-900"
                onClick={() => setFaceModal(null)}
              >
                Close
              </button>
            </div>
            <HrmFaceEnroll employeeId={faceModal.id} onEnrolled={() => { setFaceModal(null); void refetch(); }} />
          </div>
        </div>
      ) : null}
    </>
  );
}
