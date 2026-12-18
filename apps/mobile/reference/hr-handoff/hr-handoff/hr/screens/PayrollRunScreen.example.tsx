import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { Banner, Btn, Card, Hint, KV, PageHeader, Row, RowGroup, Section, Stepper3, StatTiles } from '../ui/primitives';
import { ConfirmSheet, FormSheet, toast } from '../ui/sheets';
import { canEditRunLines, nextRunAction, inr } from '../hrRules';
import type { PayrollLinePatch } from '../types';

/**
 * Reference composition: a whole HR screen built ONLY from shared parts.
 * Lifecycle: null (preview) -> create -> DRAFT (edit lines) -> approve (slide) -> APPROVED -> mark paid (slide) -> PAID.
 * Copy this shape for any other lifecycle screen (incentive run, exit clearance).
 */
type Line = { employeeId: string; name: string; sub: string; net: number };
export function PayrollRunScreen({ month, status, totals, lines, api, onBack, onOpenSlip }: { month: string; status: 'DRAFT' | 'APPROVED' | 'PAID' | null; totals: { gross: number; ded: number; net: number }; lines: Line[]; api: { create(): Promise<void>; patchLine(id: string, p: PayrollLinePatch): Promise<void>; setStatus(s: 'APPROVED' | 'PAID'): Promise<void> }; onBack: () => void; onOpenSlip: (id: string) => void }) {
  const [sheet, setSheet] = useState<null | 'create' | 'approve' | 'paid' | { line: Line }>(null);
  const next = nextRunAction(status);
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <PageHeader title={month} sub={status ? `Run ${status.toLowerCase()}` : 'Estimate · no run created'} onBack={onBack} />
      {status ? <Card><Stepper3 at={{ DRAFT: 0, APPROVED: 1, PAID: 2 }[status] as 0 | 1 | 2} /></Card> : <><Banner body="Not a payroll run yet. These are estimates from attendance so far." /><Btn kind="primary" label="Create draft run" onPress={() => setSheet('create')} /></>}
      <StatTiles items={[{ label: 'Gross', value: inr(totals.gross) }, { label: 'Deductions', value: inr(totals.ded) }, { label: 'Net', value: inr(totals.net) }]} />
      <Section title="By employee" right={canEditRunLines(status) ? 'Tap to edit a line' : undefined} />
      <RowGroup>{lines.map(l => <Row key={l.employeeId} avatar={l.name} title={l.name} sub={l.sub} right={inr(l.net)} onPress={() => (canEditRunLines(status) ? setSheet({ line: l }) : onOpenSlip(l.employeeId))} />)}</RowGroup>
      {next === 'approve' && <><Btn kind="primary" label="Approve run" onPress={() => setSheet('approve')} /><Hint>Employees see payslips once approved. The app cannot reverse a run.</Hint></>}
      {next === 'markPaid' && <><Btn kind="primary" label="Mark as paid" onPress={() => setSheet('paid')} /><Hint>No bank file is created. Pay from your bank, then mark it paid.</Hint></>}
      {sheet === 'approve' && <ConfirmSheet visible title={`Approve ${month}?`} rows={[['Net payable', inr(totals.net)]]} warning="Lines cannot be edited after this, and the app cannot reverse an approved run." label="Slide to approve" onClose={() => setSheet(null)} onConfirm={async () => { await api.setStatus('APPROVED'); toast('Run approved. Payslips are visible'); }} />}
      {sheet === 'paid' && <ConfirmSheet visible title={`Mark ${month} as paid?`} sub="Do this after the bank transfers are done" rows={[['Net paid', inr(totals.net)]]} warning="This cannot be undone in the app." label="Slide to mark paid" onClose={() => setSheet(null)} onConfirm={async () => { await api.setStatus('PAID'); toast('Run marked as paid'); }} />}
      {sheet === 'create' && <FormSheet visible title="Create payroll run" sub="Builds a draft from attendance. Edit lines before approving." fields={[{ key: 'period', label: 'Period', type: 'select', options: [month], required: true }, { key: 'branch', label: 'Branch', type: 'select', options: ['All branches'] }]} cta="Create draft run" onClose={() => setSheet(null)} onSubmit={async () => { await api.create(); setSheet(null); toast('Draft run created'); }} />}
      {typeof sheet === 'object' && sheet && 'line' in sheet && (() => { const num = (v: string) => (/^\d+(\.\d+)?$/.test(v) ? null : 'Enter a number'); const f = (key: keyof PayrollLinePatch, label: string) => ({ key, label, type: 'number' as const, initial: '0', validate: num });
        return <FormSheet visible title={`Payroll line · ${sheet.line.name}`} sub="PF, ESI and professional tax are worked out for you." fields={[f('incentives', 'Incentives'), f('branchIncentive', 'Branch incentive'), f('manualAdjustment', 'Manual adjustment'), f('tdsDeduction', 'TDS deduction'), f('fineDeduction', 'Fine deduction'), f('advanceRecovery', 'Advance recovery'), f('advanceInterest', 'Advance interest'), f('otherDeduction', 'Other deduction'), { key: 'notes', label: 'Notes', type: 'area' }]} cta="Save line" onClose={() => setSheet(null)}
          onSubmit={async v => { await api.patchLine(sheet.line.employeeId, Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'notes' ? x : Number(x)])) as PayrollLinePatch); setSheet(null); toast(`${sheet.line.name}’s line saved`); }} />; })()}
    </ScrollView>);
}
