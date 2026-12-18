'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { WebForm } from '@/components/web/forms/WebForm';
import { WebFormField } from '@/components/web/forms/WebFormField';
import { WebFormPage } from '@/components/web/forms/WebFormPage';
import { WebFormSection } from '@/components/web/forms/WebFormSection';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { formInputClass, formSelectClass, formTextareaClass } from '@/lib/forms/input-classes';
import { useFormState } from '@/lib/forms/use-form-state';
import { confirmDiscardChanges, useUnsavedChangesGuard } from '@/lib/forms/use-unsaved-changes-guard';
import {
  emptyEmployeeForm,
  employeeFormFromRecord,
  validateEmployeeForm,
} from './employee-form-schema';
import Link from 'next/link';
import {
  EMPLOYEE_TYPES,
  RETAIL_BRANCH_STAFF_ROLES,
  WAGE_TYPES,
  WAREHOUSE_STAFF_ROLES,
  type EmployeeFormValues,
} from './employee-form.types';
import { EmployeeCtcBreakdownSection } from './employee-ctc-breakdown-section';
import {
  WORK_PLACEMENTS,
  applyPlacementDefaults,
  placementConfig,
  type WorkPlacement,
} from './employee-placement';
import { findBranchManagerDesignationId } from './branch-manager-flow';
import { defaultsFromDesignationLabel } from '../hrm/designation-role-presets';
import { compensationFromDesignation } from '../hrm/designation-compensation-presets';
import { DesignationPayPanel } from './designation-pay-panel';
import { RetailBranchAttendanceHint } from './retail-branch-attendance-hint';
import { cn } from '@/lib/utils';
import { useEmployeeMasters } from './queries/use-employee-masters';
import { useCreateEmployee } from './queries/use-create-employee';
import { useUpdateEmployee } from './queries/use-update-employee';
import { EmployeeSimpleCreate } from './employee-simple-create';
import { HrmGlassFormSection, HrmProfileSummaryCard } from '../hrm/hrm-glass-ui';
import { EmployeeHrWorkspace } from './employee-hr-workspace';
import {
  EMPLOYEE_EDIT_STEPS,
  EmployeeEditWizardNav,
  EmployeeEditWizardStepper,
  validateEmployeeEditStep,
} from './employee-edit-wizard';
import { formatInr } from '@/lib/utils';
import type { ComponentProps } from 'react';
import { toast } from 'sonner';

function EmployeeFormSection({
  isEdit,
  id,
  accent,
  ...props
}: ComponentProps<typeof WebFormSection> & {
  isEdit: boolean;
  id?: string;
  accent?: 'emerald' | 'sky' | 'amber';
}) {
  if (isEdit) {
    return <HrmGlassFormSection id={id} accent={accent} {...props} />;
  }
  return <WebFormSection {...props} />;
}

type Props = {
  mode: 'create' | 'edit';
  employeeId?: string;
  initial?: Record<string, unknown>;
  formDefaults?: Partial<EmployeeFormValues>;
  flowHint?: string;
  cancelHref: string;
  successHref: string;
  profileSummary?: { outletName?: string; ctcLabel?: string };
};

export function EmployeeWebForm({
  mode,
  employeeId,
  initial,
  formDefaults,
  flowHint,
  cancelHref,
  successHref,
  profileSummary,
}: Props) {
  const router = useRouter();
  const createM = useCreateEmployee();
  const updateM = useUpdateEmployee(employeeId ?? '');
  const isEdit = mode === 'edit';
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [editStep, setEditStep] = useState(0);
  const [outletAtLoad] = useState(() =>
    initial ? employeeFormFromRecord(initial).retailBranchId : '',
  );

  const submitEmployee = useCallback(
    async (values: EmployeeFormValues) => {
      if (isEdit && employeeId) {
        await updateM.mutateAsync(values);
      } else {
        await createM.mutateAsync(values);
      }
      router.replace(successHref);
      router.refresh();
    },
    [createM, employeeId, isEdit, router, successHref, updateM],
  );

  const form = useFormState<EmployeeFormValues>({
    initialValues: initial
      ? employeeFormFromRecord(initial)
      : { ...emptyEmployeeForm(), ...formDefaults },
    validate: validateEmployeeForm,
    onSubmit: async (values) => {
      try {
        await submitEmployee(values);
      } catch {
        /* mutation onError shows toast */
      }
    },
  });

  const loadedEmployeeIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isEdit || !initial || !employeeId) return;
    if (loadedEmployeeIdRef.current === employeeId) return;
    loadedEmployeeIdRef.current = employeeId;
    form.reset(employeeFormFromRecord(initial));
  }, [employeeId, initial, isEdit, form.reset]);

  useUnsavedChangesGuard(form.isDirty);
  const isSubmitting = createM.isPending || updateM.isPending || form.isSubmitting;
  const masters = useEmployeeMasters(form.values.legalEntityId || undefined);

  const { setField } = form;

  const applyDesignationPackage = useCallback(
    (designationId: string, departmentId: string) => {
      if (!designationId) return;
      const desig = masters.designationOptions.find((o) => o.value === designationId);
      const dept = masters.departmentOptions.find((o) => o.value === departmentId);
      const defaults = defaultsFromDesignationLabel(desig?.label ?? '', dept?.label);
      if (!defaults) return;
      setField('workPlacement', defaults.workPlacement);
      if (defaults.roleCode) setField('roleCode', defaults.roleCode);
      if (defaults.retailBranchStaffRole) {
        setField('retailBranchStaffRole', defaults.retailBranchStaffRole);
      }
      if (defaults.isFieldStaff !== undefined) setField('isFieldStaff', defaults.isFieldStaff);
      if (defaults.enableLoginAccess !== undefined) {
        setField('enableLoginAccess', defaults.enableLoginAccess);
      }
      const pay = compensationFromDesignation(desig?.label ?? '', dept?.label, {
        workPlacement: defaults.workPlacement,
        retailBranchId: form.values.retailBranchId,
      });
      if (pay.wageType && !form.values.monthlySalary && !form.values.dailyWage) {
        setField('wageType', pay.wageType);
      }
    },
    [
      setField,
      masters.departmentOptions,
      masters.designationOptions,
      form.values.retailBranchId,
      form.values.monthlySalary,
      form.values.dailyWage,
    ],
  );

  const onCancel = () => {
    if (!confirmDiscardChanges(form.isDirty)) return;
    router.push(cancelHref);
  };

  const v = form.values;
  const placement = placementConfig(v.workPlacement);
  const showRetailAssignment = Boolean(
    placement?.showRetailBranch ||
      v.roleCode === 'MFG_BRANCH_MANAGER' ||
      v.roleCode === 'MFG_BRANCH_AUDITOR' ||
      v.workPlacement === 'TRADE_BRANCH' ||
      v.retailBranchStaffRole === 'SALES',
  );
  const outletRequired =
    v.workPlacement === 'TRADE_BRANCH' || v.roleCode === 'MFG_BRANCH_MANAGER';
  const branchTransferPending =
    isEdit &&
    Boolean(outletAtLoad) &&
    Boolean(v.retailBranchId) &&
    v.retailBranchId !== outletAtLoad;

  const ctcLive =
    v.wageType === 'MONTHLY'
      ? (() => {
          const parts =
            Number(v.salaryBasic || 0) +
            Number(v.salaryHra || 0) +
            Number(v.salaryTa || 0) +
            Number(v.salaryDa || 0);
          const m = Number(v.monthlySalary || 0);
          return parts > 0 ? formatInr(parts) : m > 0 ? formatInr(m) : profileSummary?.ctcLabel;
        })()
      : profileSummary?.ctcLabel;

  const goNextStep = () => {
    const err = validateEmployeeEditStep(editStep, v);
    if (err) {
      toast.error(err);
      return;
    }
    setEditStep((s) => Math.min(s + 1, EMPLOYEE_EDIT_STEPS.length - 1));
  };

  const pickPlacement = (value: WorkPlacement) => {
    form.setField('workPlacement', value);
    const defaults = applyPlacementDefaults(value, {
      roleCode: v.roleCode,
      retailBranchStaffRole: v.retailBranchStaffRole,
      isFieldStaff: v.isFieldStaff,
    });
    if (defaults.roleCode) form.setField('roleCode', defaults.roleCode);
    if (defaults.retailBranchStaffRole) form.setField('retailBranchStaffRole', defaults.retailBranchStaffRole);
    if (defaults.isFieldStaff !== undefined) form.setField('isFieldStaff', defaults.isFieldStaff);
    if (defaults.enableLoginAccess !== undefined) form.setField('enableLoginAccess', defaults.enableLoginAccess);
  };

  if (!isEdit) {
    return (
      <WebFormPage
        eyebrow="People · HRM"
        title="Add team member"
        subtitle="Three quick steps — job type, person details, review. Role & incentives are preset for you."
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Employees', href: '/manufacturing/hrm/employees' },
          { label: 'New' },
        ]}
      >
        <EmployeeSimpleCreate
          form={form}
          masters={masters}
          onSubmit={() => form.handleSubmit()}
          onCancel={onCancel}
          isSubmitting={isSubmitting}
        />
      </WebFormPage>
    );
  }

  return (
    <WebFormPage
      eyebrow="HRM"
      title="Edit employee"
      subtitle={`Step ${editStep + 1} · ${EMPLOYEE_EDIT_STEPS[editStep]?.title ?? 'Edit'}`}
      breadcrumb={[
        { label: 'Dashboard', href: '/manufacturing' },
        { label: 'Employees', href: '/manufacturing/hrm/employees' },
        { label: isEdit ? 'Edit' : 'New' },
      ]}
    >
      <EmployeeEditWizardStepper step={editStep} onStep={setEditStep} />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_280px] gap-6 items-start">
        <WebForm
          onSubmit={() => {
            if (editStep === EMPLOYEE_EDIT_STEPS.length - 1) form.handleSubmit();
          }}
          className="space-y-5 min-w-0"
        >
        {flowHint ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 col-span-full">
            {flowHint}
          </div>
        ) : null}

        {editStep === 0 && (
        <>
        <EmployeeFormSection isEdit={isEdit} title="Work category" description="Company, outlet, and app access">
          {v.workPlacement === 'TRADE_BRANCH' && !showAllCategories ? (
            <div
              className="col-span-full flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3"
            >
              <div>
                <p className="text-sm font-semibold text-emerald-950">Retail outlet</p>
                <p className="text-xs text-emerald-900/80">Branch manager or counter sales</p>
              </div>
              <button
                type="button"
                className="text-xs font-semibold text-emerald-800 underline"
                onClick={() => setShowAllCategories(true)}
              >
                Change
              </button>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 col-span-full">
              {WORK_PLACEMENTS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => {
                    pickPlacement(p.value);
                    if (p.value !== 'TRADE_BRANCH') setShowAllCategories(true);
                  }}
                  className={cn(
                    'rounded-xl border p-3 text-left mfg-transition',
                    v.workPlacement === p.value
                      ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600/30'
                      : 'border-stone-200 bg-white hover:border-emerald-300',
                  )}
                >
                  <p className="text-sm font-semibold text-stone-900">{p.label}</p>
                  <p className="text-xs text-stone-500 mt-1 leading-snug">{p.description}</p>
                </button>
              ))}
            </div>
          )}
          {form.fieldError('workPlacement') ? (
            <p className="text-sm text-red-600 col-span-full">{form.fieldError('workPlacement')}</p>
          ) : null}
          {placement?.requiresCompany ? (
            <WebFormField label="GST company" required error={form.fieldError('legalEntityId')} id="legalEntityId">
              <WebSearchSelect
                id="legalEntityId"
                value={v.legalEntityId}
                onChange={(val) => {
                  form.setField('legalEntityId', val);
                  form.setField('retailBranchId', '');
                  form.setField('warehouseId', '');
                }}
                options={masters.companyOptions}
                placeholder="Select company"
                searchPlaceholder="Search companies…"
                loading={masters.isLoading}
              />
            </WebFormField>
          ) : null}
        </EmployeeFormSection>

        {showRetailAssignment ? (
          <EmployeeFormSection
            isEdit={isEdit}
            title="Branch desk & mobile login"
            description="Outlet link, duty, and MPIN app access"
          >
            {isEdit && !initial?.userId && v.mobile.trim() && v.roleCode ? (
              <div className="col-span-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-950">
                <p className="font-semibold">Mobile login not created yet</p>
                <p className="mt-1 text-rose-900/90">
                  Save on the last step — MPIN for <span className="font-mono">{v.mobile.trim()}</span> (last 4 digits).
                </p>
              </div>
            ) : null}
            <WebFormField label="Mobile app role" id="roleCode">
              <WebSearchSelect
                id="roleCode"
                value={v.roleCode}
                onChange={(val) => {
                  form.setField('roleCode', val);
                  if (val === 'MFG_BRANCH_MANAGER') {
                    form.setField('retailBranchStaffRole', 'MANAGER');
                    form.setField('enableLoginAccess', true);
                    const desigId = findBranchManagerDesignationId(masters.designationOptions);
                    if (desigId) form.setField('designationId', desigId);
                  }
                }}
                options={[{ value: '', label: 'No app login' }, ...masters.roleOptions]}
                placeholder="Branch manager or employee"
                searchPlaceholder="Search roles…"
              />
            </WebFormField>
            <WebFormField
              label={v.roleCode === 'MFG_BRANCH_AUDITOR' ? 'Home outlet' : 'Retail outlet'}
              required={outletRequired}
              error={form.fieldError('retailBranchId')}
              id="retailBranchId"
            >
              <WebSearchSelect
                id="retailBranchId"
                value={v.retailBranchId}
                onChange={(val) => form.setField('retailBranchId', val)}
                options={[{ value: '', label: 'Select outlet' }, ...masters.retailBranchOptions]}
                placeholder={
                  v.roleCode === 'MFG_BRANCH_AUDITOR' ? 'Optional — sets GST company & branch team' : 'Select outlet'
                }
                searchPlaceholder="Search outlets…"
                loading={masters.isLoading}
              />
            </WebFormField>
            {branchTransferPending ? (
              <p className="text-sm text-amber-800 col-span-full bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Outlet change pending — save to apply transfer rules.
              </p>
            ) : null}
            <WebFormField label="Duty at outlet" id="retailBranchStaffRole">
              <select
                id="retailBranchStaffRole"
                className={formSelectClass()}
                value={v.retailBranchStaffRole}
                onChange={(e) => {
                  const duty = e.target.value;
                  form.setField('retailBranchStaffRole', duty);
                  if (duty === 'SALES') {
                    form.setField('roleCode', 'MFG_EMPLOYEE');
                  }
                  if (duty === 'ASSISTANT') {
                    form.setField('roleCode', 'MFG_BRANCH_ATTENDANCE');
                  }
                  if (duty === 'MANAGER') {
                    form.setField('roleCode', 'MFG_BRANCH_MANAGER');
                    form.setField('enableLoginAccess', true);
                  }
                }}
                disabled={!v.retailBranchId}
              >
                {RETAIL_BRANCH_STAFF_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </WebFormField>
            <RetailBranchAttendanceHint retailBranchId={v.retailBranchId} />
          </EmployeeFormSection>
        ) : (
          <EmployeeFormSection
            isEdit={isEdit}
            title="App login (optional)"
            description="Mobile MPIN for self-service attendance or leave"
          >
            <WebFormField label="Login role" id="roleCode">
              <WebSearchSelect
                id="roleCode"
                value={v.roleCode}
                onChange={(val) => form.setField('roleCode', val)}
                options={[{ value: '', label: 'No app login (HRM record only)' }, ...masters.roleOptions]}
                placeholder="No app login"
                searchPlaceholder="Search roles…"
              />
            </WebFormField>
          </EmployeeFormSection>
        )}

        {placement?.showWarehouse ? (
          <EmployeeFormSection
            isEdit={isEdit} title="Warehouse / godown" description="Plant & logistics scope">
            <WebFormField label="Primary warehouse" id="warehouseId">
              <WebSearchSelect
                id="warehouseId"
                value={v.warehouseId}
                onChange={(val) => form.setField('warehouseId', val)}
                options={[{ value: '', label: 'All warehouses (no scope)' }, ...masters.warehouseOptions]}
                placeholder="All warehouses"
                searchPlaceholder="Search warehouses…"
                loading={masters.isLoading}
              />
            </WebFormField>
            <WebFormField label="Warehouse duty" id="warehouseStaffRole">
              <select
                id="warehouseStaffRole"
                className={formSelectClass()}
                value={v.warehouseStaffRole}
                onChange={(e) => form.setField('warehouseStaffRole', e.target.value)}
                disabled={!v.warehouseId}
              >
                {WAREHOUSE_STAFF_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </WebFormField>
          </EmployeeFormSection>
        ) : null}
        </>
        )}

        {editStep === 1 && (
        <>
        <EmployeeFormSection isEdit={isEdit} title="Basic information" description="Identity and contact details" accent="sky">
          <WebFormField label="Full name" required error={form.fieldError('fullName')} id="fullName">
            <input
              id="fullName"
              className={formInputClass(Boolean(form.fieldError('fullName')))}
              value={v.fullName}
              onChange={(e) => form.setField('fullName', e.target.value)}
              onBlur={() => { form.setFieldTouched('fullName'); form.validateField('fullName'); }}
            />
          </WebFormField>
          <WebFormField
            label="Phone"
            hint="10-digit mobile for app login (6–9 start)"
            error={form.fieldError('mobile')}
            id="mobile"
          >
            <input
              id="mobile"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={10}
              className={formInputClass(Boolean(form.fieldError('mobile')))}
              value={v.mobile}
              onChange={(e) => form.setField('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))}
              onBlur={() => { form.setFieldTouched('mobile'); form.validateField('mobile'); }}
            />
          </WebFormField>
          <WebFormField label="Email" error={form.fieldError('email')} id="email">
            <input
              id="email"
              type="email"
              className={formInputClass(Boolean(form.fieldError('email')))}
              value={v.email}
              onChange={(e) => form.setField('email', e.target.value)}
              onBlur={() => { form.setFieldTouched('email'); form.validateField('email'); }}
            />
          </WebFormField>
        </EmployeeFormSection>

        <EmployeeFormSection isEdit={isEdit} title="Contact & address" columns={1}>
          <WebFormField label="Emergency contact" id="emergencyContact">
            <input id="emergencyContact" className={formInputClass()} value={v.emergencyContact} onChange={(e) => form.setField('emergencyContact', e.target.value)} />
          </WebFormField>
          <WebFormField label="Emergency mobile" error={form.fieldError('emergencyMobile')} id="emergencyMobile">
            <input
              id="emergencyMobile"
              type="tel"
              className={formInputClass(Boolean(form.fieldError('emergencyMobile')))}
              value={v.emergencyMobile}
              onChange={(e) => form.setField('emergencyMobile', e.target.value)}
              onBlur={() => { form.setFieldTouched('emergencyMobile'); form.validateField('emergencyMobile'); }}
            />
          </WebFormField>
          <WebFormField label="Address" id="address">
            <textarea
              id="address"
              rows={3}
              className={formTextareaClass()}
              value={v.address}
              onChange={(e) => form.setField('address', e.target.value)}
            />
          </WebFormField>
        </EmployeeFormSection>
        </>
        )}

        {editStep === 2 && (
        <>
        <EmployeeFormSection
          isEdit={isEdit}
          id="section-job"
          title="Job & payroll"
          description="HR record — wages, department, designation on ID card"
        >
          <WebFormField label="Department" id="departmentId">
            <WebSearchSelect
              id="departmentId"
              value={v.departmentId}
              onChange={(val) => {
                form.setField('departmentId', val);
                if (v.designationId) applyDesignationPackage(v.designationId, val);
              }}
              options={masters.departmentOptions}
              placeholder="Select department"
              searchPlaceholder="Search departments…"
              loading={masters.isLoading}
            />
          </WebFormField>
          <WebFormField label="Designation" id="designationId" hint="Picks login role + incentive / OT / leave package">
            <WebSearchSelect
              id="designationId"
              value={v.designationId}
              onChange={(val) => {
                form.setField('designationId', val);
                applyDesignationPackage(val, v.departmentId);
              }}
              options={masters.designationOptions}
              placeholder="Select designation"
              searchPlaceholder="Search designations…"
              loading={masters.isLoading}
            />
          </WebFormField>
          <DesignationPayPanel
            designationLabel={masters.designationOptions.find((o) => o.value === v.designationId)?.label ?? ''}
            departmentLabel={masters.departmentOptions.find((o) => o.value === v.departmentId)?.label}
            roleCode={v.roleCode}
            roleName={masters.roleOptions.find((o) => o.value === v.roleCode)?.label}
            workPlacement={v.workPlacement}
            retailBranchId={v.retailBranchId}
            onApplyWageType={(wt) => form.setField('wageType', wt)}
          />
          <WebFormField label="Payroll type" hint="How wages are calculated" id="employeeType">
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
          </WebFormField>
          <WebFormField label="Joining date" id="joinedAt">
            <input
              id="joinedAt"
              type="date"
              className={formInputClass()}
              value={v.joinedAt}
              onChange={(e) => form.setField('joinedAt', e.target.value)}
            />
          </WebFormField>
        </EmployeeFormSection>

        <EmployeeFormSection isEdit={isEdit} title="Work details">
          <WebFormField label="Shift" id="shiftId">
            <WebSearchSelect
              id="shiftId"
              value={v.shiftId}
              onChange={(val) => form.setField('shiftId', val)}
              options={masters.shiftOptions}
              placeholder="Select shift"
              searchPlaceholder="Search shifts…"
            />
          </WebFormField>
          <WebFormField label="Work location" id="workLocation">
            <input
              id="workLocation"
              className={formInputClass()}
              value={v.workLocation}
              onChange={(e) => form.setField('workLocation', e.target.value)}
            />
          </WebFormField>
          <WebFormField label="Territory" hint="For field staff" id="territory">
            <input
              id="territory"
              className={formInputClass()}
              value={v.territory}
              onChange={(e) => form.setField('territory', e.target.value)}
            />
          </WebFormField>
          <div className="flex flex-wrap gap-4 md:col-span-2">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={v.isFieldStaff}
                onChange={(e) => form.setField('isFieldStaff', e.target.checked)}
              />
              Field staff (GPS attendance)
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={v.pfEnabled} onChange={(e) => form.setField('pfEnabled', e.target.checked)} />
              PF enabled
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={v.esiEnabled} onChange={(e) => form.setField('esiEnabled', e.target.checked)} />
              ESI enabled
            </label>
          </div>
        </EmployeeFormSection>
        </>
        )}

        {editStep === 3 && (
        <>
        <EmployeeFormSection isEdit={isEdit} id="section-pay" title="Compensation" description="Monthly CTC or daily rate">
          <WebFormField label="Wage type" id="wageType">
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
          </WebFormField>
          <WebFormField label="Monthly CTC (₹)" id="monthlySalary">
            <input
              id="monthlySalary"
              type="number"
              min="0"
              className={formInputClass()}
              value={v.monthlySalary}
              onChange={(e) => form.setField('monthlySalary', e.target.value)}
            />
          </WebFormField>
          <WebFormField label="Daily / hourly rate (₹)" id="dailyWage">
            <input
              id="dailyWage"
              type="number"
              min="0"
              className={formInputClass()}
              value={v.dailyWage}
              onChange={(e) => form.setField('dailyWage', e.target.value)}
            />
          </WebFormField>
        </EmployeeFormSection>

        {v.wageType === 'MONTHLY' ? (
          <EmployeeCtcBreakdownSection values={v} setField={form.setField} />
        ) : null}
        </>
        )}

        {editStep === 4 && (
        <>
        <EmployeeFormSection isEdit={isEdit} id="section-bank" title="Financial & tax information" description="PAN, bank for salary credit" columns={2}>
          <WebFormField label="PAN" error={form.fieldError('panNo')} id="panNo">
            <input
              id="panNo"
              className={formInputClass(Boolean(form.fieldError('panNo')))}
              value={v.panNo}
              onChange={(e) => form.setField('panNo', e.target.value.toUpperCase())}
              onBlur={() => { form.setFieldTouched('panNo'); form.validateField('panNo'); }}
            />
          </WebFormField>
          <WebFormField label="Aadhaar" id="aadhaarNo">
            <input
              id="aadhaarNo"
              className={formInputClass()}
              value={v.aadhaarNo}
              onChange={(e) => form.setField('aadhaarNo', e.target.value)}
            />
          </WebFormField>
          <WebFormField label="Bank name" id="bankName">
            <input id="bankName" className={formInputClass()} value={v.bankName} onChange={(e) => form.setField('bankName', e.target.value)} />
          </WebFormField>
          <WebFormField label="IFSC" id="bankIfsc">
            <input id="bankIfsc" className={formInputClass()} value={v.bankIfsc} onChange={(e) => form.setField('bankIfsc', e.target.value.toUpperCase())} />
          </WebFormField>
          <WebFormField label="Account number" id="bankAccountNo" className="md:col-span-2">
            <input id="bankAccountNo" className={formInputClass()} value={v.bankAccountNo} onChange={(e) => form.setField('bankAccountNo', e.target.value)} />
          </WebFormField>
        </EmployeeFormSection>

        {isEdit && employeeId ? (
          <EmployeeHrWorkspace employeeId={employeeId} detail={initial} />
        ) : null}
        </>
        )}

        <EmployeeEditWizardNav
          step={editStep}
          isSubmitting={isSubmitting}
          onBack={() => setEditStep((s) => Math.max(0, s - 1))}
          onNext={goNextStep}
          onSave={() => form.handleSubmit()}
        />
      </WebForm>

        <HrmProfileSummaryCard
          name={v.fullName || 'Employee'}
          code={initial?.employeeCode as string | undefined}
          designation={
            masters.designationOptions.find((o) => o.value === v.designationId)?.label ?? undefined
          }
          outlet={profileSummary?.outletName}
          ctcLabel={ctcLive}
        >
          <p className="text-xs text-stone-500 leading-relaxed">
            Step {editStep + 1}: {EMPLOYEE_EDIT_STEPS[editStep]?.hint}. Completed steps can be opened from the bar above.
          </p>
        </HrmProfileSummaryCard>
      </div>
    </WebFormPage>
  );
}
