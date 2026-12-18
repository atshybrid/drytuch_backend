'use client';

import Link from 'next/link';
import { WebFormField } from '@/components/web/forms/WebFormField';
import { HrmGlassFormSection } from '../hrm/hrm-glass-ui';
import { formInputClass } from '@/lib/forms/input-classes';
import { formatInr } from '@/lib/utils';
import type { EmployeeFormValues } from './employee-form.types';

function num(s: string) {
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function EmployeeCtcBreakdownSection({
  values: v,
  setField,
}: {
  values: EmployeeFormValues;
  setField: <K extends keyof EmployeeFormValues>(key: K, value: EmployeeFormValues[K]) => void;
}) {
  const basic = num(v.salaryBasic);
  const hra = num(v.salaryHra);
  const ta = num(v.salaryTa);
  const da = num(v.salaryDa);
  const componentTotal = basic + hra + ta + da;
  const monthly = num(v.monthlySalary);
  const displayCtc = componentTotal > 0 ? componentTotal : monthly;

  const fillBasicFromMonthly = () => {
    if (!monthly) return;
    setField('salaryBasic', String(monthly));
    setField('salaryHra', '');
    setField('salaryTa', '');
    setField('salaryDa', '');
  };

  const splitTypical = () => {
    if (!monthly) return;
    const b = Math.round(monthly * 0.5);
    const h = Math.round(monthly * 0.25);
    const t = Math.round(monthly * 0.1);
    const d = monthly - b - h - t;
    setField('salaryBasic', String(b));
    setField('salaryHra', String(h));
    setField('salaryTa', String(t));
    setField('salaryDa', String(d >= 0 ? d : 0));
  };

  return (
    <HrmGlassFormSection id="section-ctc" title="CTC & payslip breakdown" description="Basic, HRA, TA, DA — flows to payroll & payslip" accent="emerald" columns={2}>
      <div className="md:col-span-2 rounded-xl border border-emerald-100 bg-emerald-50/50 px-4 py-3 text-sm text-stone-700 space-y-1">
        <p>
          <strong>Monthly CTC</strong> (top field) is the contract total. Split into <strong>Basic, HRA, TA, DA</strong> for
          payslip & payroll — pro-rated by attendance days. If breakdown is empty, payroll treats full monthly as basic.
        </p>
        <p className="text-xs text-stone-500">
          Pay dates & credit day:{' '}
          <Link href="/manufacturing/hrm/settings" className="text-emerald-800 underline font-medium">
            HR settings → Payroll & incentive cycles
          </Link>
          . Run payroll:{' '}
          <Link href="/manufacturing/hrm/payroll" className="text-emerald-800 underline font-medium">
            Leave & payroll
          </Link>
          .
        </p>
        <p className="font-semibold text-emerald-900 tabular-nums">
          Breakdown total: {formatInr(componentTotal || monthly)}
          {componentTotal > 0 && monthly > 0 && componentTotal !== monthly ? (
            <span className="text-amber-800 font-normal text-xs ml-2">
              (differs from monthly CTC {formatInr(monthly)} — align before save)
            </span>
          ) : null}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-stone-50"
            onClick={fillBasicFromMonthly}
            disabled={!monthly}
          >
            All as Basic
          </button>
          <button
            type="button"
            className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-stone-50"
            onClick={splitTypical}
            disabled={!monthly}
          >
            Suggest 50/25/10/15 split
          </button>
        </div>
      </div>

      <WebFormField label="Basic (₹ / month)" id="salaryBasic">
        <input
          id="salaryBasic"
          type="number"
          min="0"
          className={formInputClass()}
          value={v.salaryBasic}
          onChange={(e) => setField('salaryBasic', e.target.value)}
        />
      </WebFormField>
      <WebFormField label="HRA (₹ / month)" id="salaryHra">
        <input
          id="salaryHra"
          type="number"
          min="0"
          className={formInputClass()}
          value={v.salaryHra}
          onChange={(e) => setField('salaryHra', e.target.value)}
        />
      </WebFormField>
      <WebFormField label="TA / conveyance (₹ / month)" id="salaryTa">
        <input
          id="salaryTa"
          type="number"
          min="0"
          className={formInputClass()}
          value={v.salaryTa}
          onChange={(e) => setField('salaryTa', e.target.value)}
        />
      </WebFormField>
      <WebFormField label="DA (₹ / month)" id="salaryDa">
        <input
          id="salaryDa"
          type="number"
          min="0"
          className={formInputClass()}
          value={v.salaryDa}
          onChange={(e) => setField('salaryDa', e.target.value)}
        />
      </WebFormField>
      <WebFormField label="TDS rate (% on taxable components)" id="tdsRatePct">
        <input
          id="tdsRatePct"
          type="number"
          min="0"
          max="100"
          step="0.1"
          className={formInputClass()}
          value={v.tdsRatePct}
          onChange={(e) => setField('tdsRatePct', e.target.value)}
        />
      </WebFormField>
      <div className="flex flex-col gap-2 md:col-span-2">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={v.incentiveEligible}
            onChange={(e) => setField('incentiveEligible', e.target.checked)}
          />
          Eligible for branch sales incentive (manager / biller schemes)
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={v.incentivePaySeparately}
            onChange={(e) => setField('incentivePaySeparately', e.target.checked)}
          />
          Pay branch incentive on separate schedule (excluded from salary payslip net)
        </label>
      </div>
      <p className="text-xs text-stone-500 md:col-span-2">
        Estimated monthly gross on payslip (before attendance): {formatInr(displayCtc)}
      </p>
    </HrmGlassFormSection>
  );
}
