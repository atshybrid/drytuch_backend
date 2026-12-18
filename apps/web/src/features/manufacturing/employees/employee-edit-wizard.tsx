'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { hrmGlass } from '../hrm/hrm-glass-ui';
import type { EmployeeFormValues } from './employee-form.types';
import { validateEmployeeForm } from './employee-form-schema';

export const EMPLOYEE_EDIT_STEPS = [
  { id: 'work', title: 'Outlet & role', hint: 'Company, branch, app login' },
  { id: 'personal', title: 'Personal', hint: 'Name, phone, address' },
  { id: 'job', title: 'Job', hint: 'Department, shift, PF' },
  { id: 'salary', title: 'Salary', hint: 'CTC & payslip split' },
  { id: 'bank', title: 'Bank & docs', hint: 'PAN, bank, KYC upload' },
] as const;

export function validateEmployeeEditStep(step: number, values: EmployeeFormValues): string | null {
  const errors = validateEmployeeForm(values);
  if (step === 0) {
    if (errors.workPlacement) return errors.workPlacement;
    if (errors.legalEntityId) return errors.legalEntityId;
    if (errors.retailBranchId) return errors.retailBranchId;
  }
  if (step === 1) {
    if (errors.fullName) return errors.fullName;
    if (errors.mobile) return errors.mobile;
    if (errors.email) return errors.email;
    if (errors.emergencyMobile) return errors.emergencyMobile;
  }
  if (step === 2) {
    if (errors.panNo) return errors.panNo;
  }
  return null;
}

export function EmployeeEditWizardStepper({
  step,
  onStep,
}: {
  step: number;
  onStep: (index: number) => void;
}) {
  return (
    <div className={cn(hrmGlass.card, 'p-3 md:p-4 mb-5')}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="text-sm font-bold text-stone-900">
          Step {step + 1} of {EMPLOYEE_EDIT_STEPS.length}
          <span className="font-normal text-stone-500"> — {EMPLOYEE_EDIT_STEPS[step]?.title}</span>
        </p>
        <p className="text-xs text-stone-500 hidden sm:block">{EMPLOYEE_EDIT_STEPS[step]?.hint}</p>
      </div>
      <ol className="flex flex-wrap gap-1 sm:gap-0 sm:justify-between">
        {EMPLOYEE_EDIT_STEPS.map((s, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={s.id} className="flex items-center flex-1 min-w-[72px]">
              <button
                type="button"
                onClick={() => onStep(i)}
                className={cn(
                  'flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 transition sm:px-2',
                  active && 'bg-emerald-50 ring-1 ring-emerald-200',
                  done && !active && 'opacity-90 hover:bg-stone-50',
                  !done && !active && 'opacity-50 cursor-default',
                )}
              >
                <span
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold',
                    active
                      ? 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md'
                      : done
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-stone-100 text-stone-500',
                  )}
                >
                  {done && !active ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span className="text-[10px] sm:text-xs font-semibold text-stone-700 text-center leading-tight">
                  {s.title}
                </span>
              </button>
              {i < EMPLOYEE_EDIT_STEPS.length - 1 ? (
                <div
                  className={cn(
                    'hidden sm:block h-0.5 flex-1 mx-1 rounded-full',
                    i < step ? 'bg-emerald-400' : 'bg-stone-200',
                  )}
                  aria-hidden
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function EmployeeEditWizardNav({
  step,
  isSubmitting,
  onBack,
  onNext,
  onSave,
}: {
  step: number;
  isSubmitting: boolean;
  onBack: () => void;
  onNext: () => void;
  onSave: () => void;
}) {
  const last = step >= EMPLOYEE_EDIT_STEPS.length - 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/70 bg-white/80 backdrop-blur-xl p-4 shadow-sm">
      <button
        type="button"
        onClick={onBack}
        disabled={step === 0 || isSubmitting}
        className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 disabled:opacity-40 hover:bg-stone-50"
      >
        Back
      </button>
      <p className="text-xs text-stone-500 order-last w-full text-center sm:order-none sm:w-auto">
        {last
          ? 'Save updates the employee record (salary & bank steps are not auto-saved until Save)'
          : 'Next — you can still go back; upload docs on step 5 without losing earlier edits'}
      </p>
      {last ? (
        <button
          type="button"
          onClick={onSave}
          disabled={isSubmitting}
          className="rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:from-emerald-800 disabled:opacity-60"
        >
          {isSubmitting ? 'Saving…' : 'Save employee'}
        </button>
      ) : (
        <button
          type="button"
          onClick={onNext}
          disabled={isSubmitting}
          className="rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:from-emerald-800"
        >
          Continue
        </button>
      )}
    </div>
  );
}
