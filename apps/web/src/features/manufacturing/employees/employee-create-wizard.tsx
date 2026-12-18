'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { hrmGlass } from '../hrm/hrm-glass-ui';
import type { EmployeeFormValues } from './employee-form.types';
import { validateEmployeeForm } from './employee-form-schema';
import type { CreateJobKind } from './employee-create-preset';

export const EMPLOYEE_CREATE_STEPS = [
  { id: 'role', title: 'Job type', hint: 'Where they work & app role' },
  { id: 'details', title: 'Person', hint: 'Name, mobile, outlet' },
  { id: 'review', title: 'Review', hint: 'Confirm & add to team' },
] as const;

export function validateEmployeeCreateStep(
  step: number,
  values: EmployeeFormValues,
  kind: CreateJobKind,
): string | null {
  const errors = validateEmployeeForm(values);
  if (step === 0) {
    if (!values.workPlacement) return 'Choose a job type to continue';
  }
  if (step === 1) {
    if (errors.fullName) return errors.fullName;
    if (kind !== 'record' && errors.mobile) return errors.mobile;
    if (errors.retailBranchId) return errors.retailBranchId;
    if (errors.legalEntityId) return errors.legalEntityId;
  }
  if (step === 2) {
    if (errors.fullName) return errors.fullName;
    if (kind !== 'record' && errors.mobile) return errors.mobile;
    if (errors.retailBranchId) return errors.retailBranchId;
    if (errors.legalEntityId) return errors.legalEntityId;
  }
  return null;
}

export function EmployeeCreateWizardStepper({
  step,
  onStep,
}: {
  step: number;
  onStep: (index: number) => void;
}) {
  const total = EMPLOYEE_CREATE_STEPS.length;
  return (
    <div className={cn(hrmGlass.card, 'p-3 md:p-4')}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p className="text-sm font-bold text-stone-900">
          Step {step + 1} of {total}
          <span className="font-normal text-stone-500"> — {EMPLOYEE_CREATE_STEPS[step]?.title}</span>
        </p>
        <p className="text-xs text-stone-500">{EMPLOYEE_CREATE_STEPS[step]?.hint}</p>
      </div>
      <ol className="grid grid-cols-3 gap-2">
        {EMPLOYEE_CREATE_STEPS.map((s, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => {
                  if (i <= step) onStep(i);
                }}
                disabled={i > step}
                className={cn(
                  'flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition',
                  active && 'border-emerald-300 bg-emerald-50/90 ring-1 ring-emerald-200',
                  done && !active && 'border-stone-200 bg-white hover:bg-stone-50',
                  !done && !active && 'border-stone-100 bg-stone-50/50 opacity-60 cursor-not-allowed',
                )}
              >
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                    active
                      ? 'bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md'
                      : done
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-stone-200 text-stone-500',
                  )}
                >
                  {done && !active ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-stone-800 truncate">{s.title}</span>
                  <span className="block text-[10px] text-stone-500 truncate hidden sm:block">{s.hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function EmployeeCreateWizardNav({
  step,
  isSubmitting,
  onBack,
  onNext,
  onSubmit,
}: {
  step: number;
  isSubmitting: boolean;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
}) {
  const last = step >= EMPLOYEE_CREATE_STEPS.length - 1;
  return (
    <div className={cn(hrmGlass.card, 'flex flex-wrap items-center justify-between gap-3 p-4')}>
      <button
        type="button"
        onClick={onBack}
        disabled={step === 0 || isSubmitting}
        className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 disabled:opacity-40 hover:bg-stone-50"
      >
        Back
      </button>
      <p className="text-xs text-stone-500 order-last w-full text-center sm:order-none sm:w-auto">
        {last ? 'Creates employee + mobile login when applicable' : 'You can change job type later in edit'}
      </p>
      {last ? (
        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting}
          className="rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:from-emerald-800 disabled:opacity-60 min-w-[9rem]"
        >
          {isSubmitting ? 'Adding…' : 'Add to team'}
        </button>
      ) : (
        <button
          type="button"
          onClick={onNext}
          disabled={isSubmitting}
          className="rounded-xl bg-gradient-to-r from-emerald-700 to-teal-700 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:from-emerald-800 min-w-[9rem]"
        >
          Continue
        </button>
      )}
    </div>
  );
}
