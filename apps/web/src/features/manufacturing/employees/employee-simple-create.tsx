'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import Link from 'next/link';
import {
  Building2,
  Factory,
  Landmark,
  MapPinned,
  Smartphone,
  Store,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { WebForm } from '@/components/web/forms/WebForm';
import { WebFormField } from '@/components/web/forms/WebFormField';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { formInputClass, formTextareaClass } from '@/lib/forms/input-classes';
import type { EmployeeFormValues } from './employee-form.types';
import { WAGE_TYPES } from './employee-form.types';
import {
  compensationFromDesignation,
  formatEmployeeRoleDisplay,
  formatRoleCode,
} from '../hrm/designation-compensation-presets';
import type { useEmployeeMasters } from './queries/use-employee-masters';
import { cn, formatInr } from '@/lib/utils';
import {
  applyEmployeeCreatePreset,
  resolveCreatePresetId,
  type CreateJobKind,
} from './employee-create-preset';
import {
  EMPLOYEE_CREATE_STEPS,
  EmployeeCreateWizardNav,
  EmployeeCreateWizardStepper,
  validateEmployeeCreateStep,
} from './employee-create-wizard';
import { HrmGlassFormSection, HrmPageBackdrop, HrmProfileSummaryCard, hrmGlass } from '../hrm/hrm-glass-ui';

const OFFICE_PRESETS = ['hr', 'accounts', 'owner'] as const;

const KINDS: Array<{
  id: CreateJobKind;
  title: string;
  line: string;
  icon: typeof Store;
}> = [
  { id: 'shop', title: 'Shop / outlet', line: 'Billing, stock & attendance', icon: Store },
  {
    id: 'child',
    title: 'Child company',
    line: 'GST unit admin — branches & depot',
    icon: Landmark,
  },
  { id: 'field', title: 'Field team', line: 'Routes, visits & GPS punch', icon: MapPinned },
  { id: 'office', title: 'Office & HQ', line: 'HR, accounts, leadership', icon: Building2 },
  { id: 'factory', title: 'Plant', line: 'Production, store & QC', icon: Factory },
  { id: 'record', title: 'Payroll only', line: 'No mobile app login', icon: UserRound },
];

type FormApi = {
  setField: <K extends keyof EmployeeFormValues>(name: K, value: EmployeeFormValues[K]) => void;
  setValues: Dispatch<SetStateAction<EmployeeFormValues>>;
  values: EmployeeFormValues;
  fieldError: (name: keyof EmployeeFormValues) => string | undefined;
  setFieldTouched: (name: keyof EmployeeFormValues) => void;
  validateField: (name: keyof EmployeeFormValues) => void;
};

type Props = {
  form: FormApi;
  masters: ReturnType<typeof useEmployeeMasters>;
  onSubmit: () => void;
  onCancel: () => void;
  isSubmitting: boolean;
};

function inferKindFromValues(v: EmployeeFormValues): CreateJobKind {
  if (!v.enableLoginAccess && v.workPlacement === 'HQ_GROUP' && !v.roleCode) return 'record';
  if (v.roleCode === 'MFG_HR_MANAGER' || v.roleCode === 'MFG_ACCOUNTANT') return 'office';
  if (v.roleCode === 'MFG_BRANCH_MANAGER') return 'shop';
  if (v.roleCode === 'MFG_TRADE_DEPOT_STOCK_ADMIN' || v.roleCode === 'MFG_UNIT_TS') return 'child';
  if (v.workPlacement === 'UNIT_ADMIN') return 'child';
  if (v.workPlacement === 'FIELD' || v.isFieldStaff) return 'field';
  if (v.workPlacement === 'PLANT') return 'factory';
  if (v.workPlacement === 'HQ_GROUP') return 'office';
  if (v.workPlacement === 'TRADE_BRANCH') return 'shop';
  return 'shop';
}

export function EmployeeSimpleCreate({ form, masters, onSubmit, onCancel, isSubmitting }: Props) {
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<CreateJobKind>('shop');
  const [shopDuty, setShopDuty] = useState<'manager' | 'biller'>('biller');
  const [officeRole, setOfficeRole] = useState<(typeof OFFICE_PRESETS)[number]>('hr');
  const [fieldLine, setFieldLine] = useState<'sales' | 'marketing' | 'auditor'>('sales');
  const [childDuty, setChildDuty] = useState<'unit_admin' | 'depot_admin'>('unit_admin');
  const [showExtras, setShowExtras] = useState(false);
  const lastAppliedPresetKey = useRef<string | null>(null);
  const kindSynced = useRef(false);

  const { values: v, setField, setValues, fieldError, setFieldTouched, validateField } = form;

  const presetId = resolveCreatePresetId(kind, shopDuty, officeRole, fieldLine, childDuty);

  const syncPreset = useCallback(
    (id: string) => {
      if (masters.isLoading) return;
      const key = `${id}|${masters.designationOptions.length}`;
      if (lastAppliedPresetKey.current === key) return;
      lastAppliedPresetKey.current = key;
      applyEmployeeCreatePreset(setValues, masters, id);
    },
    [masters, setValues],
  );

  useEffect(() => {
    if (kindSynced.current) return;
    kindSynced.current = true;
    const k = inferKindFromValues(v);
    setKind(k);
    if (v.roleCode === 'MFG_BRANCH_MANAGER' || v.retailBranchStaffRole === 'MANAGER') setShopDuty('manager');
    if (v.roleCode === 'MFG_MARKETING_EXEC') setFieldLine('marketing');
    if (v.roleCode === 'MFG_BRANCH_AUDITOR') setFieldLine('auditor');
    if (v.roleCode === 'MFG_HR_MANAGER') setOfficeRole('hr');
    if (v.roleCode === 'MFG_ACCOUNTANT') setOfficeRole('accounts');
    if (v.roleCode === 'MFG_TRADE_DEPOT_STOCK_ADMIN') setChildDuty('depot_admin');
    if (v.roleCode === 'MFG_UNIT_TS') setChildDuty('unit_admin');
  }, [v.roleCode, v.retailBranchStaffRole, v.workPlacement, v.isFieldStaff, v.enableLoginAccess]);

  useEffect(() => {
    if (step !== 0) return;
    syncPreset(presetId);
  }, [presetId, masters.isLoading, masters.designationOptions.length, syncPreset, step]);

  const pickKind = (next: CreateJobKind) => {
    setKind(next);
    lastAppliedPresetKey.current = null;
    const id = resolveCreatePresetId(
      next,
      next === 'shop' ? shopDuty : 'biller',
      officeRole,
      fieldLine,
      childDuty,
    );
    syncPreset(id);
  };

  const pickChildDuty = (duty: 'unit_admin' | 'depot_admin') => {
    setChildDuty(duty);
    lastAppliedPresetKey.current = null;
    syncPreset(duty === 'depot_admin' ? 'child_depot_admin' : 'child_unit_admin');
  };

  const pickShopDuty = (duty: 'manager' | 'biller') => {
    setShopDuty(duty);
    lastAppliedPresetKey.current = null;
    syncPreset(duty === 'manager' ? 'branch_manager' : 'counter_biller');
  };

  const pickFieldLine = (line: 'sales' | 'marketing' | 'auditor') => {
    setFieldLine(line);
    lastAppliedPresetKey.current = null;
    syncPreset(
      line === 'marketing' ? 'marketing' : line === 'auditor' ? 'branch_auditor' : 'field_sales',
    );
  };

  const pickOfficeRole = (role: (typeof OFFICE_PRESETS)[number]) => {
    setOfficeRole(role);
    lastAppliedPresetKey.current = null;
    syncPreset(role);
  };

  const onRetailBranchChange = (branchId: string) => {
    setField('retailBranchId', branchId);
    if (!branchId || v.legalEntityId) return;
    const rb = masters.retailBranches?.find((b) => b.id === branchId);
    const entityId = rb?.branchId ? masters.orgBranchEntity?.get(rb.branchId) : undefined;
    if (entityId) setField('legalEntityId', entityId);
  };

  useEffect(() => {
    if (v.legalEntityId || !masters.companyOptions.length) return;
    if (masters.companyOptions.length === 1) {
      setField('legalEntityId', masters.companyOptions[0]!.value);
      return;
    }
    const primary = masters.companyOptions.find((o) => o.description?.includes('Primary'));
    if (primary && (kind === 'field' || kind === 'factory' || kind === 'office')) {
      setField('legalEntityId', primary.value);
    }
    if (kind === 'child' && !v.legalEntityId) {
      const childOnly = masters.companyOptions.filter((o) => !o.description?.includes('Primary'));
      if (childOnly.length === 1) setField('legalEntityId', childOnly[0]!.value);
    }
  }, [kind, masters.companyOptions, v.legalEntityId, setField]);

  const desigLabel = masters.designationOptions.find((o) => o.value === v.designationId)?.label ?? '';
  const roleLine = formatEmployeeRoleDisplay(v.roleCode, desigLabel);
  const outletLabel =
    masters.retailBranchOptions.find((o) => o.value === v.retailBranchId)?.label ?? '';
  const payHint = compensationFromDesignation(desigLabel, undefined, {
    workPlacement: v.workPlacement,
    retailBranchId: v.retailBranchId,
  });

  const needsOutlet = kind === 'shop';
  const showHomeOutlet = kind === 'field' && fieldLine === 'auditor';
  const childCompanyOptions = masters.companyOptions.filter((o) => !o.description?.includes('Primary'));
  /** Child GST unit is mandatory; others when multiple companies exist */
  const needsCompany =
    kind === 'child' ||
    (masters.companyOptions.length > 1 && (kind === 'field' || kind === 'factory' || kind === 'office'));
  const companySelectOptions = kind === 'child' ? childCompanyOptions : masters.companyOptions;

  const salaryPreview =
    v.wageType === 'DAILY'
      ? v.dailyWage
        ? `${formatInr(Number(v.dailyWage))} / day`
        : undefined
      : v.monthlySalary
        ? `${formatInr(Number(v.monthlySalary))} / month`
        : undefined;

  const goNext = () => {
    const err = validateEmployeeCreateStep(step, v, kind);
    if (err) {
      toast.error(err);
      return;
    }
    setStep((s) => Math.min(s + 1, EMPLOYEE_CREATE_STEPS.length - 1));
  };

  const goBack = () => {
    if (step === 0) {
      onCancel();
      return;
    }
    setStep((s) => Math.max(0, s - 1));
  };

  const inputClass = (invalid?: boolean) =>
    cn(hrmGlass.input, 'min-h-[2.75rem] text-base', invalid && 'border-red-400');

  return (
    <div className={cn(hrmGlass.page, 'pb-8')}>
      <HrmPageBackdrop className="rounded-none -mx-4 md:-mx-6" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_min(320px,32%)] lg:items-start">
        <div className="space-y-5 min-w-0">
          <EmployeeCreateWizardStepper step={step} onStep={setStep} />

          <WebForm
            onSubmit={() => {
              if (step < EMPLOYEE_CREATE_STEPS.length - 1) goNext();
              else onSubmit();
            }}
            className="space-y-5"
          >
            {step === 0 ? (
              <HrmGlassFormSection
                title="Where will they work?"
                description="Pick one profile. Role, incentives and leave rules are applied automatically — you can refine in edit later."
                columns={1}
                accent="emerald"
              >
                <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" data-mfg-form-grid>
                  {KINDS.map((k) => {
                    const Icon = k.icon;
                    const selected = kind === k.id;
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => pickKind(k.id)}
                        className={cn(
                          'flex w-full min-w-0 gap-3 rounded-2xl border-2 p-4 text-left transition-all',
                          selected
                            ? 'border-emerald-600 bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-lg shadow-emerald-900/20'
                            : 'border-stone-200/90 bg-white/90 hover:border-emerald-400 hover:shadow-md',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
                            selected ? 'bg-white/20' : 'bg-emerald-50 text-emerald-800',
                          )}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-bold leading-tight">{k.title}</span>
                          <span
                            className={cn(
                              'block text-xs mt-1 leading-snug',
                              selected ? 'text-emerald-100' : 'text-stone-500',
                            )}
                          >
                            {k.line}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {kind === 'shop' ? (
                  <div className="flex rounded-xl border border-stone-200/80 bg-stone-50/80 p-1">
                    {(['biller', 'manager'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => pickShopDuty(d)}
                        className={cn(
                          'flex-1 rounded-lg py-2.5 text-sm font-bold transition',
                          shopDuty === d ? 'bg-white text-emerald-900 shadow-sm' : 'text-stone-600',
                        )}
                      >
                        {d === 'biller' ? 'Counter / biller' : 'Branch manager'}
                      </button>
                    ))}
                  </div>
                ) : null}

                {kind === 'field' ? (
                  <div className="flex flex-wrap gap-1 rounded-xl border border-stone-200/80 bg-stone-50/80 p-1">
                    {(
                      [
                        ['sales', 'Field sales'],
                        ['marketing', 'Marketing'],
                        ['auditor', 'Stock auditor'],
                      ] as const
                    ).map(([d, label]) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => pickFieldLine(d)}
                        className={cn(
                          'flex-1 min-w-[30%] rounded-lg py-2.5 text-sm font-bold transition',
                          fieldLine === d ? 'bg-white text-emerald-900 shadow-sm' : 'text-stone-600',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                ) : null}

                {kind === 'child' ? (
                  <div className="space-y-2">
                    <div className="flex rounded-xl border border-stone-200/80 bg-stone-50/80 p-1">
                      {(
                        [
                          ['unit_admin', 'Company admin (web)'],
                          ['depot_admin', 'Depot stock (mobile)'],
                        ] as const
                      ).map(([d, label]) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => pickChildDuty(d)}
                          className={cn(
                            'flex-1 rounded-lg py-2.5 text-sm font-bold transition px-2',
                            childDuty === d ? 'bg-white text-emerald-900 shadow-sm' : 'text-stone-600',
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-stone-600 leading-relaxed">
                      {childDuty === 'unit_admin'
                        ? 'Approves branch stock requests, factory PO, sales & reports on the child company web desk.'
                        : 'Runs company depot on mobile — transfers, receive stock, request from factory.'}
                    </p>
                  </div>
                ) : null}

                {kind === 'office' ? (
                  <div className="flex flex-wrap gap-2">
                    {OFFICE_PRESETS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => pickOfficeRole(r)}
                        className={cn(
                          'rounded-full px-4 py-2 text-sm font-bold border-2 transition',
                          officeRole === r
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-stone-200 text-stone-600 hover:border-emerald-300',
                        )}
                      >
                        {r === 'hr' ? 'HR' : r === 'accounts' ? 'Accounts' : 'Owner / director'}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="rounded-xl border border-emerald-100/80 bg-gradient-to-r from-emerald-50/90 to-teal-50/50 px-4 py-3 text-sm text-emerald-950">
                  <p className="font-semibold">{formatRoleCode(v.roleCode)}</p>
                  {desigLabel ? <p className="text-stone-700 mt-0.5">{desigLabel}</p> : null}
                  <p className="text-xs text-emerald-900/75 mt-1">{payHint.incentive}</p>
                  {kind !== 'record' ? (
                    <p className="flex items-center gap-1.5 text-xs mt-2 text-emerald-800">
                      <Smartphone className="h-3.5 w-3.5 shrink-0" />
                      Mobile app login enabled after save
                    </p>
                  ) : (
                    <p className="text-xs mt-2 text-stone-600">Record only — no app login</p>
                  )}
                </div>
              </HrmGlassFormSection>
            ) : null}

            {step === 1 ? (
              <HrmGlassFormSection
                title="Person & workplace"
                description="Required for payroll and (when applicable) MPIN login — last 4 digits of mobile."
                columns={1}
                accent="sky"
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <WebFormField label="Full name" required error={fieldError('fullName')} id="fullName">
                    <input
                      id="fullName"
                      placeholder="e.g. Rajesh Kumar"
                      className={inputClass(Boolean(fieldError('fullName')))}
                      value={v.fullName}
                      onChange={(e) => setField('fullName', e.target.value)}
                      onBlur={() => {
                        setFieldTouched('fullName');
                        validateField('fullName');
                      }}
                    />
                  </WebFormField>

                  <WebFormField
                    label="Mobile"
                    required={kind !== 'record'}
                    error={fieldError('mobile')}
                    id="mobile"
                  >
                    <input
                      id="mobile"
                      type="tel"
                      inputMode="numeric"
                      placeholder="10-digit mobile"
                      className={inputClass(Boolean(fieldError('mobile')))}
                      value={v.mobile}
                      onChange={(e) => setField('mobile', e.target.value)}
                      onBlur={() => {
                        setFieldTouched('mobile');
                        validateField('mobile');
                      }}
                    />
                  </WebFormField>
                </div>

                {needsOutlet || showHomeOutlet ? (
                  <WebFormField
                    label={needsOutlet ? 'Outlet / shop' : 'Home outlet (optional)'}
                    required={needsOutlet}
                    error={fieldError('retailBranchId')}
                    id="retailBranchId"
                  >
                    <WebSearchSelect
                      id="retailBranchId"
                      value={v.retailBranchId}
                      onChange={onRetailBranchChange}
                      options={masters.retailBranchOptions}
                      placeholder={needsOutlet ? 'Search and select outlet' : 'Link to a base outlet for GST scope'}
                      searchPlaceholder="Outlet name…"
                      loading={masters.isLoading}
                    />
                    {showHomeOutlet ? (
                      <p className="text-xs text-stone-600 mt-2">
                        Auditors visit all outlets in your company. Pick a home outlet to set GST company and show them on
                        branch team lists.
                      </p>
                    ) : null}
                    {!masters.retailBranchOptions.length ? (
                      <p className="text-sm text-amber-800 mt-2">
                        <Link href="/manufacturing/branches/new" className="font-semibold underline">
                          Add an outlet
                        </Link>{' '}
                        first.
                      </p>
                    ) : null}
                  </WebFormField>
                ) : null}

                {needsCompany ? (
                  <WebFormField
                    label={kind === 'child' ? 'Child GST company' : 'Company (GST unit)'}
                    required
                    error={fieldError('legalEntityId')}
                    id="legalEntityId"
                  >
                    <WebSearchSelect
                      id="legalEntityId"
                      value={v.legalEntityId}
                      onChange={(val) => setField('legalEntityId', val)}
                      options={companySelectOptions}
                      placeholder={kind === 'child' ? 'e.g. Maharastra Honey' : 'Select company'}
                      searchPlaceholder="Search…"
                      loading={masters.isLoading}
                    />
                    {kind === 'child' && !childCompanyOptions.length ? (
                      <p className="text-sm text-amber-800 mt-2">
                        <Link href="/manufacturing/setup/org" className="font-semibold underline">
                          Add a child GST company
                        </Link>{' '}
                        under Setup first.
                      </p>
                    ) : null}
                  </WebFormField>
                ) : null}

                <div className={cn(hrmGlass.cardMuted, 'p-4 space-y-3')}>
                  <p className="text-sm font-bold text-stone-800">Pay (optional — set now or in edit)</p>
                  <div className="flex flex-wrap gap-2">
                    {WAGE_TYPES.slice(0, 2).map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setField('wageType', t.value)}
                        className={cn(
                          'rounded-full px-4 py-1.5 text-sm font-bold border-2 transition',
                          v.wageType === t.value
                            ? 'border-emerald-600 bg-white text-emerald-900'
                            : 'border-stone-200 text-stone-600',
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={0}
                    placeholder={v.wageType === 'DAILY' ? 'Daily rate (₹)' : 'Monthly salary (₹)'}
                    className={inputClass()}
                    value={v.wageType === 'DAILY' ? v.dailyWage : v.monthlySalary}
                    onChange={(e) =>
                      setField(v.wageType === 'DAILY' ? 'dailyWage' : 'monthlySalary', e.target.value)
                    }
                  />
                </div>
              </HrmGlassFormSection>
            ) : null}

            {step === 2 ? (
              <HrmGlassFormSection
                title="Review"
                description="Confirm name, role, and pay. Documents and full CTC split can be added from the employee profile after save."
                columns={1}
                accent="amber"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      { label: 'Name', value: v.fullName || '—' },
                      { label: 'Mobile', value: v.mobile || '—', mono: true },
                      { label: 'Role', value: roleLine, span: 2 },
                      ...(outletLabel ? [{ label: 'Outlet', value: outletLabel, span: 2 as const }] : []),
                      ...(v.legalEntityId
                        ? [
                            {
                              label: 'GST company',
                              value:
                                masters.companyOptions.find((o) => o.value === v.legalEntityId)?.label ?? '—',
                              span: 2 as const,
                            },
                          ]
                        : []),
                      ...(salaryPreview
                        ? [{ label: 'Pay', value: salaryPreview, highlight: true, span: 2 as const }]
                        : []),
                    ] as Array<{
                      label: string;
                      value: string;
                      mono?: boolean;
                      highlight?: boolean;
                      span?: number;
                    }>
                  ).map((row) => (
                    <div
                      key={row.label}
                      className={cn(
                        hrmGlass.cardMuted,
                        'px-4 py-3.5',
                        row.span === 2 && 'sm:col-span-2',
                      )}
                    >
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-stone-500">
                        {row.label}
                      </p>
                      <p
                        className={cn(
                          'mt-1.5 text-base font-bold text-stone-900 leading-snug',
                          row.mono && 'font-mono text-sm tabular-nums',
                          row.highlight && 'text-emerald-900',
                        )}
                      >
                        {row.value}
                      </p>
                    </div>
                  ))}
                </div>

                <div className={cn(hrmGlass.cardMuted, 'p-4 space-y-3')}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 text-left text-sm font-semibold text-emerald-900"
                    onClick={() => setShowExtras((x) => !x)}
                  >
                    <span>{showExtras ? 'Hide optional fields' : 'Email, bank & joining date (optional)'}</span>
                    <span className="text-stone-400 text-lg leading-none">{showExtras ? '−' : '+'}</span>
                  </button>
                  {showExtras ? (
                    <div className="grid gap-4 md:grid-cols-2 pt-1 border-t border-stone-200/80">
                    <WebFormField label="Email" id="email">
                      <input
                        id="email"
                        type="email"
                        className={inputClass()}
                        value={v.email}
                        onChange={(e) => setField('email', e.target.value)}
                      />
                    </WebFormField>
                    <WebFormField label="Joining date" id="joinedAt">
                      <input
                        id="joinedAt"
                        type="date"
                        className={inputClass()}
                        value={v.joinedAt}
                        onChange={(e) => setField('joinedAt', e.target.value)}
                      />
                    </WebFormField>
                    <WebFormField label="PAN" id="panNo">
                      <input
                        id="panNo"
                        className={formInputClass()}
                        value={v.panNo}
                        onChange={(e) => setField('panNo', e.target.value.toUpperCase())}
                      />
                    </WebFormField>
                    <WebFormField label="Bank account" id="bankAccountNo">
                      <input
                        id="bankAccountNo"
                        className={formInputClass()}
                        value={v.bankAccountNo}
                        onChange={(e) => setField('bankAccountNo', e.target.value)}
                      />
                    </WebFormField>
                    <WebFormField label="Address" id="address" className="md:col-span-2">
                      <textarea
                        id="address"
                        rows={2}
                        className={formTextareaClass()}
                        value={v.address}
                        onChange={(e) => setField('address', e.target.value)}
                      />
                    </WebFormField>
                  </div>
                  ) : null}
                </div>
              </HrmGlassFormSection>
            ) : null}

            <EmployeeCreateWizardNav
              step={step}
              isSubmitting={isSubmitting}
              onBack={goBack}
              onNext={goNext}
              onSubmit={onSubmit}
            />
          </WebForm>
        </div>

        <HrmProfileSummaryCard
          name={v.fullName || 'New team member'}
          designation={roleLine}
          outlet={outletLabel}
          ctcLabel={salaryPreview}
          payHeading={v.wageType === 'DAILY' ? 'Daily pay' : 'Monthly pay'}
        >
          <p className="text-xs text-stone-500 leading-relaxed">
            {step === 2
              ? 'Ready to add — you can edit shift, PF, photo, and documents from the employee profile.'
              : `Step ${step + 1}: ${EMPLOYEE_CREATE_STEPS[step]?.hint}.`}
          </p>
          <button
            type="button"
            onClick={onCancel}
            className="w-full rounded-xl border border-stone-200 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-50"
          >
            Cancel
          </button>
        </HrmProfileSummaryCard>
      </div>
    </div>
  );
}
