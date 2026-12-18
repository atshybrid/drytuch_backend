'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { MobileForm } from '@/components/mobile/forms/MobileForm';
import { MobileFormActions } from '@/components/mobile/forms/MobileFormActions';
import { MobileFormBottomBar } from '@/components/mobile/forms/MobileFormBottomBar';
import { MobileFormField } from '@/components/mobile/forms/MobileFormField';
import { MobileFormSection } from '@/components/mobile/forms/MobileFormSection';
import { MobilePickerField } from '@/components/mobile/forms/MobilePickerField';
import { formInputClass, formSelectClass, formTextareaClass } from '@/lib/forms/input-classes';
import { useFormState } from '@/lib/forms/use-form-state';
import { confirmDiscardChanges, useUnsavedChangesGuard } from '@/lib/forms/use-unsaved-changes-guard';
import {
  emptyEmployeeForm,
  employeeFormFromRecord,
  validateEmployeeForm,
} from './employee-form-schema';
import { EMPLOYEE_TYPES, WAGE_TYPES, type EmployeeFormValues } from './employee-form.types';
import { useEmployeeMasters } from './queries/use-employee-masters';
import { useCreateEmployee } from './queries/use-create-employee';
import { useUpdateEmployee } from './queries/use-update-employee';

type Props = {
  mode: 'create' | 'edit';
  employeeId?: string;
  initial?: Record<string, unknown>;
  cancelHref: string;
  successHref: string;
};

export function EmployeeMobileForm({ mode, employeeId, initial, cancelHref, successHref }: Props) {
  const router = useRouter();
  const createM = useCreateEmployee();
  const updateM = useUpdateEmployee(employeeId ?? '');
  const masters = useEmployeeMasters();
  const isEdit = mode === 'edit';

  const form = useFormState<EmployeeFormValues>({
    initialValues: initial ? employeeFormFromRecord(initial) : emptyEmployeeForm(),
    validate: validateEmployeeForm,
    onSubmit: async (values) => {
      if (isEdit && employeeId) {
        await updateM.mutateAsync(values);
      } else {
        await createM.mutateAsync(values);
      }
      router.push(successHref);
    },
  });

  const loadedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isEdit || !initial || !employeeId) return;
    if (loadedIdRef.current === employeeId) return;
    loadedIdRef.current = employeeId;
    form.reset(employeeFormFromRecord(initial));
  }, [employeeId, initial, isEdit, form.reset]);

  useUnsavedChangesGuard(form.isDirty);
  const isSubmitting = createM.isPending || updateM.isPending || form.isSubmitting;
  const v = form.values;

  const onCancel = () => {
    if (!confirmDiscardChanges(form.isDirty)) return;
    router.push(cancelHref);
  };

  return (
    <div className="pb-28">
      <MobileForm onSubmit={() => form.handleSubmit()} className="space-y-6">
        <MobileFormSection title="Basic information">
          <MobileFormField label="Full name" required error={form.fieldError('fullName')} id="fullName">
            <input
              id="fullName"
              className={formInputClass(Boolean(form.fieldError('fullName')))}
              value={v.fullName}
              onChange={(e) => form.setField('fullName', e.target.value)}
              onBlur={() => { form.setFieldTouched('fullName'); form.validateField('fullName'); }}
            />
          </MobileFormField>
          <MobileFormField label="Phone" error={form.fieldError('mobile')} id="mobile">
            <input
              id="mobile"
              type="tel"
              className={formInputClass(Boolean(form.fieldError('mobile')))}
              value={v.mobile}
              onChange={(e) => form.setField('mobile', e.target.value)}
              onBlur={() => { form.setFieldTouched('mobile'); form.validateField('mobile'); }}
            />
          </MobileFormField>
          <MobileFormField label="Email" error={form.fieldError('email')} id="email">
            <input
              id="email"
              type="email"
              className={formInputClass(Boolean(form.fieldError('email')))}
              value={v.email}
              onChange={(e) => form.setField('email', e.target.value)}
              onBlur={() => { form.setFieldTouched('email'); form.validateField('email'); }}
            />
          </MobileFormField>
          {!isEdit ? (
            <label className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3 text-sm">
              <input
                type="checkbox"
                className="mt-1 rounded border-stone-300"
                checked={v.enableLoginAccess}
                onChange={(e) => form.setField('enableLoginAccess', e.target.checked)}
              />
              <span>
                <span className="font-semibold text-stone-900">HRM login access</span>
                <span className="block text-xs text-stone-500 mt-0.5">
                  Auto-create mobile + MPIN (default: last 4 digits of phone). Employee must change MPIN on first login.
                </span>
              </span>
            </label>
          ) : null}
        </MobileFormSection>

        <MobileFormSection title="Employment">
          <MobileFormField label="Department" id="departmentId">
            <MobilePickerField
              id="departmentId"
              label="Department"
              value={v.departmentId}
              onChange={(val) => form.setField('departmentId', val)}
              options={masters.departmentOptions}
              placeholder="Select department"
            />
          </MobileFormField>
          <MobileFormField label="Designation" id="designationId">
            <MobilePickerField
              id="designationId"
              label="Designation"
              value={v.designationId}
              onChange={(val) => form.setField('designationId', val)}
              options={masters.designationOptions}
              placeholder="Select designation"
            />
          </MobileFormField>
          <MobileFormField label="Employee type" id="employeeType">
            <select
              id="employeeType"
              className={formSelectClass()}
              value={v.employeeType}
              onChange={(e) => form.setField('employeeType', e.target.value)}
            >
              {EMPLOYEE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </MobileFormField>
          <MobileFormField label="Joining date" id="joinedAt">
            <input
              id="joinedAt"
              type="date"
              className={formInputClass()}
              value={v.joinedAt}
              onChange={(e) => form.setField('joinedAt', e.target.value)}
            />
          </MobileFormField>
        </MobileFormSection>

        <MobileFormSection title="Work details">
          <MobileFormField label="Shift" id="shiftId">
            <MobilePickerField
              id="shiftId"
              label="Shift"
              value={v.shiftId}
              onChange={(val) => form.setField('shiftId', val)}
              options={masters.shiftOptions}
              placeholder="Select shift"
            />
          </MobileFormField>
          <MobileFormField label="Work location" id="workLocation">
            <input
              id="workLocation"
              className={formInputClass()}
              value={v.workLocation}
              onChange={(e) => form.setField('workLocation', e.target.value)}
            />
          </MobileFormField>
          <MobileFormField label="Wage type" id="wageType">
            <select
              id="wageType"
              className={formSelectClass()}
              value={v.wageType}
              onChange={(e) => form.setField('wageType', e.target.value)}
            >
              {WAGE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </MobileFormField>
          <MobileFormField label="Monthly salary (₹)" id="monthlySalary">
            <input
              id="monthlySalary"
              type="number"
              className={formInputClass()}
              value={v.monthlySalary}
              onChange={(e) => form.setField('monthlySalary', e.target.value)}
            />
          </MobileFormField>
        </MobileFormSection>

        <MobileFormSection title="Additional">
          <MobileFormField label="Address" id="address">
            <textarea
              id="address"
              rows={3}
              className={formTextareaClass()}
              value={v.address}
              onChange={(e) => form.setField('address', e.target.value)}
            />
          </MobileFormField>
        </MobileFormSection>

        <MobileFormBottomBar>
          <MobileFormActions
            onCancel={onCancel}
            submitLabel={isEdit ? 'Save' : 'Create'}
            isSubmitting={isSubmitting}
          />
        </MobileFormBottomBar>
      </MobileForm>
    </div>
  );
}
