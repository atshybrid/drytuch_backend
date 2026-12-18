import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView } from 'react-native';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { ConfirmSheet, FormSheet, toast } from '../ui';
import { Banner, Btn, Card, Hint, PageHeader, Row, RowGroup, Section, StatTiles, Stepper3 } from '../ui/primitives';
import { canEditRunLines, inr, nextRunAction } from '../hrRules';
import { manufacturingApi } from '../../../lib/api';
import { unwrapData } from '../../../lib/unwrap';
import { getHrAdminShellMode } from '../permissions';
import { useAuth } from '../../../lib/auth-context';
import { HrShell, useHrStackScrollPadding } from '../HrShell';
import type { BranchStackParamList } from '../../../navigation/types';

type Line = { lineId: string; employeeId: string; name: string; sub: string; net: number };

export function HrPayrollRunScreen() {
  const scrollPad = useHrStackScrollPadding();
  const navigation = useNavigation();
  const { user } = useAuth();
  const canEdit = getHrAdminShellMode(user) === 'edit';
  const route = useRoute<RouteProp<BranchStackParamList, 'HrPayrollRun'>>();
  const runId = route.params.runId;
  const [loading, setLoading] = useState(true);
  const [run, setRun] = useState<Record<string, unknown> | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [sheet, setSheet] = useState<null | 'approve' | 'paid' | 'bulk' | { line: Line }>(null);
  const [blockers, setBlockers] = useState<{ face: number; flags: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await manufacturingApi.hrmPayrollRun(runId);
      const data = unwrapData<{ run?: Record<string, unknown> }>(res.data);
      const r = data.run ?? null;
      setRun(r);
      const rawLines = (r?.lines as Array<Record<string, unknown>>) ?? [];
      setLines(
        rawLines.map((l) => {
          const emp = l.employee as { fullName?: string; employeeCode?: string } | undefined;
          return {
            lineId: String(l.id),
            employeeId: String(l.employeeId ?? emp),
            name: String(emp?.fullName ?? 'Employee'),
            sub: String(emp?.employeeCode ?? ''),
            net: Number(l.netPay ?? 0),
          };
        }),
      );
      if (r && String(r.status) === 'DRAFT') {
        const [faceRes, flagRes] = await Promise.all([
          manufacturingApi.hrmPendingFaceEnrollments().catch(() => null),
          manufacturingApi.hrmAttendanceFlags(false).catch(() => null),
        ]);
        const face =
          unwrapData<{ enrollments?: unknown[] }>(faceRes?.data)?.enrollments?.length ?? 0;
        const flags = unwrapData<{ flags?: unknown[] }>(flagRes?.data)?.flags?.length ?? 0;
        setBlockers({ face, flags });
      } else {
        setBlockers(null);
      }
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading && !run) {
    return (
      <HrShell>
        <ActivityIndicator style={{ marginTop: 40 }} />
      </HrShell>
    );
  }

  const status = (run?.status as 'DRAFT' | 'APPROVED' | 'PAID' | undefined) ?? null;
  const fromIso = String(run?.periodFrom ?? run?.from ?? '').slice(0, 10);
  const month = fromIso.slice(0, 7) || 'Payroll run';
  const totals = {
    gross: Number(run?.totalGross ?? 0),
    ded: Number(run?.totalDeductions ?? 0),
    net: Number(run?.totalNet ?? 0),
  };
  const next = nextRunAction(status);

  return (
    <HrShell>
      <ScrollView contentContainerStyle={{ padding: 16, ...scrollPad }}>
        <PageHeader title={month || 'Payroll run'} sub={status ? `Run ${status.toLowerCase()}` : '…'} onBack={() => navigation.goBack()} />
        {status ? (
          <Card>
            <Stepper3 at={{ DRAFT: 0, APPROVED: 1, PAID: 2 }[status] as 0 | 1 | 2} />
          </Card>
        ) : (
          <Banner body="Could not load run details." />
        )}
        {status === 'DRAFT' && blockers && (blockers.face > 0 || blockers.flags > 0) ? (
          <Banner
            body={[
              blockers.face > 0 ? `${blockers.face} face enrollment(s) still pending` : null,
              blockers.flags > 0 ? `${blockers.flags} attendance flag(s) need review` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          />
        ) : null}
        <StatTiles items={[{ label: 'Gross', value: inr(totals.gross) }, { label: 'Deductions', value: inr(totals.ded) }, { label: 'Net', value: inr(totals.net) }]} />
        <Section title="By employee" right={canEditRunLines(status) ? 'Tap line or bulk adjust' : undefined} />
        {canEdit && canEditRunLines(status) && lines.length ? (
          <Btn kind="secondary" label="Bulk manual adjust (all lines)" onPress={() => setSheet('bulk')} />
        ) : null}
        <RowGroup>
          {lines.map((l) => (
            <Row
              key={l.lineId}
              avatar={l.name[0]}
              title={l.name}
              sub={l.sub}
              right={inr(l.net)}
              onPress={() => (canEditRunLines(status) ? setSheet({ line: l }) : undefined)}
            />
          ))}
        </RowGroup>
        {next === 'approve' ? (
          <>
            <Btn kind="primary" label="Approve run" onPress={() => setSheet('approve')} />
            <Hint>Employees see payslips once approved. The app cannot reverse a run.</Hint>
          </>
        ) : null}
        {next === 'markPaid' ? (
          <>
            <Btn kind="primary" label="Mark as paid" onPress={() => setSheet('paid')} />
            <Hint>No bank file is created. Pay from your bank, then mark paid.</Hint>
          </>
        ) : null}
      </ScrollView>
      {sheet === 'approve' ? (
        <ConfirmSheet
          visible
          title={`Approve ${month}?`}
          rows={[['Net payable', inr(totals.net)]]}
          warning="Lines cannot be edited after this, and the app cannot reverse an approved run."
          label="Slide to approve"
          onClose={() => setSheet(null)}
          onConfirm={async () => {
            await manufacturingApi.hrmUpdatePayrollRunStatus(runId, 'APPROVED');
            toast('Run approved');
            await load();
          }}
        />
      ) : null}
      {sheet === 'paid' ? (
        <ConfirmSheet
          visible
          title={`Mark ${month} as paid?`}
          sub="Do this after bank transfers are done"
          rows={[['Net paid', inr(totals.net)]]}
          warning="This cannot be undone in the app."
          label="Slide to mark paid"
          onClose={() => setSheet(null)}
          onConfirm={async () => {
            await manufacturingApi.hrmUpdatePayrollRunStatus(runId, 'PAID');
            toast('Run marked paid');
            await load();
          }}
        />
      ) : null}
      {sheet === 'bulk' ? (
        <FormSheet
          visible
          title="Bulk adjust all lines"
          sub={`Applies the same amounts to ${lines.length} employees in this draft run.`}
          fields={[
            { key: 'incentives', label: 'Incentives (₹ each)', type: 'number', initial: '0' },
            { key: 'branchIncentive', label: 'Branch incentive (₹ each)', type: 'number', initial: '0' },
            { key: 'manualAdjustment', label: 'Manual adjustment (₹ each)', type: 'number', initial: '0' },
            { key: 'fineDeduction', label: 'Fine (₹ each)', type: 'number', initial: '0' },
            { key: 'otherDeductions', label: 'Other deductions (₹ each)', type: 'number', initial: '0' },
            { key: 'notes', label: 'Notes (same on all lines)', type: 'area' },
          ]}
          cta={`Apply to ${lines.length} lines`}
          onClose={() => setSheet(null)}
          onSubmit={async (v) => {
            const body: Record<string, unknown> = {
              incentives: Number(v.incentives || 0),
              branchIncentive: Number(v.branchIncentive || 0),
              manualAdjustment: Number(v.manualAdjustment || 0),
              fineDeduction: Number(v.fineDeduction || 0),
              otherDeductions: Number(v.otherDeductions || 0),
              notes: v.notes || undefined,
            };
            for (const l of lines) {
              await manufacturingApi.hrmUpdatePayrollLine(runId, l.lineId, body);
            }
            toast(`Updated ${lines.length} lines`);
            setSheet(null);
            await load();
          }}
        />
      ) : null}
      {typeof sheet === 'object' && sheet && 'line' in sheet ? (
        <FormSheet
          visible
          title={`Payroll line · ${sheet.line.name}`}
          fields={[
            { key: 'incentives', label: 'Incentives', type: 'number', initial: '0' },
            { key: 'branchIncentive', label: 'Branch incentive', type: 'number', initial: '0' },
            { key: 'manualAdjustment', label: 'Manual adjustment', type: 'number', initial: '0' },
            { key: 'tdsDeduction', label: 'TDS', type: 'number', initial: '0' },
            { key: 'fineDeduction', label: 'Fine', type: 'number', initial: '0' },
            { key: 'advanceRecovery', label: 'Advance recovery', type: 'number', initial: '0' },
            { key: 'otherDeductions', label: 'Other deductions', type: 'number', initial: '0' },
            { key: 'notes', label: 'Notes', type: 'area' },
          ]}
          cta="Save line"
          onClose={() => setSheet(null)}
          onSubmit={async (v) => {
            const body: Record<string, unknown> = {
              incentives: Number(v.incentives || 0),
              branchIncentive: Number(v.branchIncentive || 0),
              manualAdjustment: Number(v.manualAdjustment || 0),
              tdsDeduction: Number(v.tdsDeduction || 0),
              fineDeduction: Number(v.fineDeduction || 0),
              advanceRecovery: Number(v.advanceRecovery || 0),
              otherDeductions: Number(v.otherDeductions || 0),
              notes: v.notes,
            };
            await manufacturingApi.hrmUpdatePayrollLine(runId, sheet.line.lineId, body);
            toast('Line saved');
            setSheet(null);
            await load();
          }}
        />
      ) : null}
    </HrShell>
  );
}
