'use client';

import Link from 'next/link';
import { Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FaceEnrollmentReviewActions } from '../attendance/face-enrollment-review-actions';
import { EmployeeFaceIdButton } from './employee-face-id-button';
import { EmployeeIdCardButton } from './employee-id-card-button';
import type { Employee } from './employee.types';

type Props = {
  employee: Employee;
  canEnrollFace: boolean;
  canReviewFace: boolean;
  className?: string;
};

/** Compact icon rail for employee list cards. */
export function EmployeeRowActions({ employee, canEnrollFace, canReviewFace, className }: Props) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-end gap-1 rounded-xl border border-stone-200/90 bg-stone-50/80 p-1.5',
        className,
      )}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {employee.faceEnrollmentStatus === 'PENDING' && employee.pendingFaceEnrollmentId && canReviewFace ? (
        <FaceEnrollmentReviewActions enrollmentId={employee.pendingFaceEnrollmentId} compact />
      ) : null}
      {canEnrollFace && employee.isActive ? (
        <EmployeeFaceIdButton
          employeeId={employee.id}
          employeeName={employee.fullName}
          hasActiveFace={employee.faceEnrollmentStatus === 'ACTIVE'}
          variant="button"
          className="!rounded-lg !px-2 !py-1.5"
        />
      ) : null}
      <EmployeeIdCardButton
        employeeId={employee.id}
        employeeName={employee.fullName}
        retailBranchId={employee.primaryRetailBranch?.id}
        className="!rounded-lg !px-2.5 !py-1.5"
      />
      <Link
        href={`/manufacturing/hrm/employees/${employee.id}/edit`}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900"
        title="Edit employee"
        aria-label={`Edit ${employee.fullName}`}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
