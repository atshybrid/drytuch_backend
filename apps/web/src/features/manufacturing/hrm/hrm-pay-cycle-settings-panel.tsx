'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MfgBtn, MfgCard, MfgField, MfgInput } from '@/components/manufacturing/manufacturing-ui';
import { cn } from '@/lib/utils';
import { hrmGlass } from './hrm-glass-ui';

type PayrollCycle = {
  periodStartDay: number;
  periodEndDay: number;
  creditDayOfMonth: number;
  creditDaysAfterPeriodEnd: number;
};

type IncentiveCycle = {
  salesPeriodStartDay: number;
  salesPeriodEndDay: number;
  creditDayOfMonth: number;
};

const defaultPayroll: PayrollCycle = {
  periodStartDay: 1,
  periodEndDay: 0,
  creditDayOfMonth: 7,
  creditDaysAfterPeriodEnd: 5,
};

const defaultIncentive: IncentiveCycle = {
  salesPeriodStartDay: 1,
  salesPeriodEndDay: 0,
  creditDayOfMonth: 10,
};

function fmtIn(iso: string) {
  try {
    return new Date(`${iso.slice(0, 10)}T12:00:00+05:30`).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function HrmPayCycleSettingsPanel({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const geoQ = useQuery({
    queryKey: ['mfg-hrm-geo'],
    queryFn: () => manufacturingApi.hrmGeoConfig(),
  });
  const settingsQ = useQuery({
    queryKey: ['mfg-settings'],
    queryFn: () => manufacturingApi.settings(),
  });

  const existingSettings =
    (settingsQ.data as { settings?: Record<string, unknown> })?.settings ?? {};
  const rawHrm = (existingSettings.hrmConfig as Record<string, unknown>) ?? {};
  type GeoPayload = {
    hrmConfig?: { payrollCycle?: PayrollCycle; incentiveCycle?: IncentiveCycle };
    payrollPeriod?: { from: string; to: string; creditDate: string; periodEndFull: string };
    incentivePeriod?: { month: string; salesFrom: string; salesTo: string; creditDate: string };
  };
  const geo = geoQ.data as GeoPayload | undefined;
  const hrmFromGeo = geo?.hrmConfig;

  const [payroll, setPayroll] = useState<PayrollCycle>(defaultPayroll);
  const [incentive, setIncentive] = useState<IncentiveCycle>(defaultIncentive);

  useEffect(() => {
    const pc = hrmFromGeo?.payrollCycle;
    const ic = hrmFromGeo?.incentiveCycle;
    if (pc) setPayroll({ ...defaultPayroll, ...pc });
    if (ic) setIncentive({ ...defaultIncentive, ...ic });
  }, [hrmFromGeo?.payrollCycle, hrmFromGeo?.incentiveCycle]);

  const saveM = useMutation({
    mutationFn: async () => {
      const hrmConfig = {
        ...rawHrm,
        ...(hrmFromGeo ?? {}),
        payrollCycle: payroll,
        incentiveCycle: incentive,
      };
      return manufacturingApi.updateSettings({ ...existingSettings, hrmConfig });
    },
    onSuccess: () => {
      toast.success('Pay & incentive cycles saved');
      qc.invalidateQueries({ queryKey: ['mfg-settings'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-geo'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const pp = geo?.payrollPeriod;
  const ip = geo?.incentivePeriod;

  if (geoQ.isLoading) {
    return (
      <MfgCard className="text-sm text-stone-500">Loading pay cycle settings…</MfgCard>
    );
  }

  return (
    <MfgCard className={cn('space-y-5', hrmGlass.card)}>
      <div>
        <h2 className="text-base font-bold text-stone-900">Payroll & incentive cycles</h2>
        <p className="text-sm text-stone-600 mt-1">
          Set which dates count for salary and outlet incentive. Payroll desk and incentive runs use these as defaults.
          <strong> End day 0</strong> = last day of month. For 26th–25th style, set start 26 and end 25. Per-employee
          Basic / HRA / TA / DA is under{' '}
          <a href="/manufacturing/hrm/employees" className="text-emerald-800 font-semibold underline">
            HR → Employees
          </a>{' '}
          → edit → <strong>CTC & payslip breakdown</strong>.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-stone-200 p-4">
          <p className="font-semibold text-stone-900">Salary payroll period</p>
          <MfgField label="Period starts (day of month)">
            <MfgInput
              type="number"
              min={1}
              max={28}
              disabled={!canManage}
              value={payroll.periodStartDay}
              onChange={(e) => setPayroll((p) => ({ ...p, periodStartDay: Number(e.target.value) }))}
            />
          </MfgField>
          <MfgField label="Period ends (day, 0 = month end)">
            <MfgInput
              type="number"
              min={0}
              max={28}
              disabled={!canManage}
              value={payroll.periodEndDay}
              onChange={(e) => setPayroll((p) => ({ ...p, periodEndDay: Number(e.target.value) }))}
            />
          </MfgField>
          <MfgField label="Salary credit day (next month)">
            <MfgInput
              type="number"
              min={0}
              max={28}
              disabled={!canManage}
              value={payroll.creditDayOfMonth}
              onChange={(e) => setPayroll((p) => ({ ...p, creditDayOfMonth: Number(e.target.value) }))}
            />
          </MfgField>
          <MfgField label="Or days after period end (if credit day = 0)">
            <MfgInput
              type="number"
              min={0}
              max={31}
              disabled={!canManage}
              value={payroll.creditDaysAfterPeriodEnd}
              onChange={(e) => setPayroll((p) => ({ ...p, creditDaysAfterPeriodEnd: Number(e.target.value) }))}
            />
          </MfgField>
          {pp ? (
            <p className="text-xs text-emerald-900 bg-emerald-50 rounded-lg px-3 py-2">
              Current cycle: <strong>{fmtIn(pp.from)}</strong> → <strong>{fmtIn(pp.to)}</strong>
              (full period ends {fmtIn(pp.periodEndFull)}) · Credit{' '}
              <strong>{fmtIn(pp.creditDate)}</strong>
            </p>
          ) : null}
        </div>

        <div className="space-y-3 rounded-xl border border-stone-200 p-4">
          <p className="font-semibold text-stone-900">Outlet incentive (sales month)</p>
          <MfgField label="Sales from (day)">
            <MfgInput
              type="number"
              min={1}
              max={28}
              disabled={!canManage}
              value={incentive.salesPeriodStartDay}
              onChange={(e) => setIncentive((p) => ({ ...p, salesPeriodStartDay: Number(e.target.value) }))}
            />
          </MfgField>
          <MfgField label="Sales through (day, 0 = month end)">
            <MfgInput
              type="number"
              min={0}
              max={28}
              disabled={!canManage}
              value={incentive.salesPeriodEndDay}
              onChange={(e) => setIncentive((p) => ({ ...p, salesPeriodEndDay: Number(e.target.value) }))}
            />
          </MfgField>
          <MfgField label="Suggested incentive credit day (next month)">
            <MfgInput
              type="number"
              min={1}
              max={28}
              disabled={!canManage}
              value={incentive.creditDayOfMonth}
              onChange={(e) => setIncentive((p) => ({ ...p, creditDayOfMonth: Number(e.target.value) }))}
            />
          </MfgField>
          {ip ? (
            <p className="text-xs text-emerald-900 bg-emerald-50 rounded-lg px-3 py-2">
              Active incentive month: <strong>{ip.month}</strong> · Sales{' '}
              <strong>{fmtIn(ip.salesFrom)}</strong> → <strong>{fmtIn(ip.salesTo)}</strong> · Credit{' '}
              <strong>{fmtIn(ip.creditDate)}</strong>
            </p>
          ) : null}
        </div>
      </div>

      {canManage ? (
        <MfgBtn onClick={() => saveM.mutate()} disabled={saveM.isPending}>Save cycle settings</MfgBtn>
      ) : (
        <p className="text-xs text-stone-500">HR manager can edit cycles.</p>
      )}
    </MfgCard>
  );
}
