'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Plus, Printer, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import {
  WorkspaceBtn,
  WorkspaceCard,
  WorkspaceField,
  WorkspaceFormGrid,
  WorkspaceInput,
  WorkspacePageHeader,
  WorkspaceStatGrid,
} from '@/components/workspace/workspace-ui';
import { WorkspacePageActions } from '@/components/workspace/workspace-page-actions';

const EXPENSE_CATEGORIES = [
  { value: 'SALARY', label: 'Salary / payroll' },
  { value: 'MAINTENANCE', label: 'Property maintenance (expense)' },
  { value: 'LANDLORD_RENT', label: 'Landlord rent paid' },
  { value: 'UTILITIES', label: 'Utilities' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'OTHER', label: 'Other' },
];

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
  const to = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { from, to };
}

const EMPTY_EXPENSE = {
  category: 'SALARY',
  buildingId: '',
  description: '',
  vendorName: '',
  vendorGstin: '',
  taxableAmount: '',
  cgstAmount: '',
  sgstAmount: '',
  igstAmount: '',
  total: '',
  paymentMethod: 'NEFT',
  reference: '',
  expenseDate: new Date().toISOString().slice(0, 10),
  notes: '',
};

export default function WorkspaceReportsPage() {
  const qc = useQueryClient();
  const { from: defaultFrom, to: defaultTo } = monthRange();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [showExpense, setShowExpense] = useState(false);
  const [expForm, setExpForm] = useState(EMPTY_EXPENSE);

  const reportQ = useQuery({
    queryKey: ['workspace-financial-report', from, to],
    queryFn: () => workspaceApi.financialReport(from, to),
  });

  const buildingsQ = useQuery({
    queryKey: ['workspace-buildings'],
    queryFn: workspaceApi.buildings,
  });

  const addExpense = useMutation({
    mutationFn: () => {
      const taxable = Number(expForm.taxableAmount) || 0;
      const cgst = Number(expForm.cgstAmount) || 0;
      const sgst = Number(expForm.sgstAmount) || 0;
      const igst = Number(expForm.igstAmount) || 0;
      const total = Number(expForm.total) || taxable + cgst + sgst + igst;
      return workspaceApi.createExpense({
        category: expForm.category,
        buildingId: expForm.buildingId || undefined,
        description: expForm.description.trim(),
        vendorName: expForm.vendorName || undefined,
        vendorGstin: expForm.vendorGstin || undefined,
        taxableAmount: taxable,
        cgstAmount: cgst,
        sgstAmount: sgst,
        igstAmount: igst,
        total,
        paymentMethod: expForm.paymentMethod,
        reference: expForm.reference || undefined,
        expenseDate: expForm.expenseDate,
        notes: expForm.notes || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Expense recorded');
      setShowExpense(false);
      setExpForm(EMPTY_EXPENSE);
      qc.invalidateQueries({ queryKey: ['workspace-financial-report'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const removeExpense = useMutation({
    mutationFn: (id: string) => workspaceApi.deleteExpense(id),
    onSuccess: () => {
      toast.success('Expense removed');
      qc.invalidateQueries({ queryKey: ['workspace-financial-report'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const summary = (reportQ.data?.summary ?? {}) as Record<string, number>;
  const pl = (reportQ.data?.profitLoss ?? {}) as Record<string, number>;
  const gst = (reportQ.data?.gst ?? {}) as Record<string, number | string>;
  const revenue = (reportQ.data?.revenue ?? {}) as Record<string, number>;
  const landlord = (reportQ.data?.landlord ?? {}) as Record<string, unknown>;
  const floorBreakdown = (reportQ.data?.floorBreakdown ?? []) as Array<Record<string, number>>;
  const buildingBreakdown = (reportQ.data?.buildingBreakdown ?? []) as Array<
    Record<string, string | number>
  >;
  const expenseItems = ((reportQ.data?.expenses as { items?: unknown[] })?.items ?? []) as Array<
    Record<string, unknown>
  >;
  const leasedBuildings = (landlord.leasedBuildings ?? []) as Array<Record<string, unknown>>;
  const buildings = (buildingsQ.data?.buildings ?? []) as Array<{ id: string; name: string }>;

  const netProfit = Number(pl.netProfit ?? 0);
  const isProfit = netProfit >= 0;

  function autoGstFromTaxable(taxable: string, gstPct = 18) {
    const t = Number(taxable) || 0;
    const half = Math.round((t * gstPct) / 100 / 2 * 100) / 100;
    const total = Math.round((t + half * 2) * 100) / 100;
    setExpForm((f) => ({
      ...f,
      taxableAmount: taxable,
      cgstAmount: String(half),
      sgstAmount: String(half),
      igstAmount: '0',
      total: String(total),
    }));
  }

  return (
    <div className="space-y-6">
      <WorkspacePageHeader
        eyebrow="Financial intelligence"
        title="Reports & P&amp;L"
        subtitle="Collections · dues · revenue · expenses · landlord GST · floor-wise"
        action={
          <WorkspacePageActions
            items={[
              {
                id: 'expense',
                label: 'Add expense',
                icon: <Plus size={16} />,
                variant: 'primary',
                onClick: () => setShowExpense(true),
              },
              {
                id: 'csv',
                label: 'Export CSV',
                icon: <Download size={16} />,
                onClick: () => void workspaceApi.downloadFinancialCsv(from, to),
              },
              {
                id: 'pdf',
                label: 'PDF / Print',
                icon: <Printer size={16} />,
                onClick: () => {
                  void workspaceApi.openFinancialPrint(from, to).catch((e) =>
                    toast.error(e instanceof ApiError ? e.message : 'Print failed'),
                  );
                },
              },
            ]}
          />
        }
      />

      <div className="flex flex-wrap items-end gap-4">
        <WorkspaceField label="From" className="w-auto min-w-36">
          <WorkspaceInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </WorkspaceField>
        <WorkspaceField label="To" className="w-auto min-w-36">
          <WorkspaceInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </WorkspaceField>
      </div>

      {reportQ.isLoading ? (
        <p className="text-sm text-slate-500">Loading financial report…</p>
      ) : (
        <>
          <WorkspaceStatGrid
            items={[
              { label: 'Revenue (accrual)', value: formatInr(Number(summary.revenueTotal ?? 0)) },
              { label: 'Collections', value: formatInr(Number(summary.collectionsTotal ?? 0)), tone: 'ok' },
              { label: 'Outstanding due', value: formatInr(Number(summary.dueTotal ?? 0)), tone: 'warn' },
              {
                label: 'Net profit / loss',
                value: formatInr(netProfit),
                tone: isProfit ? 'ok' : 'warn',
              },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <WorkspaceCard>
              <div className="flex items-center gap-2">
                {isProfit ? (
                  <TrendingUp className="text-emerald-600" size={20} />
                ) : (
                  <TrendingDown className="text-red-600" size={20} />
                )}
                <h2 className="font-bold text-slate-900">Profit &amp; loss</h2>
              </div>
              <table className="mt-4 w-full text-sm">
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="py-2">Rent revenue</td>
                    <td className="py-2 text-right font-medium">{formatInr(Number(revenue.rent ?? 0))}</td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="py-2">CAM revenue</td>
                    <td className="py-2 text-right">{formatInr(Number(revenue.maintenance ?? 0))}</td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="py-2">Power revenue</td>
                    <td className="py-2 text-right">{formatInr(Number(revenue.power ?? 0))}</td>
                  </tr>
                  <tr className="border-b border-slate-100 font-semibold">
                    <td className="py-2">Total revenue</td>
                    <td className="py-2 text-right">{formatInr(Number(pl.totalRevenue ?? 0))}</td>
                  </tr>
                  <tr className="border-b border-slate-100 text-red-800">
                    <td className="py-2">Salaries</td>
                    <td className="py-2 text-right">({formatInr(Number(pl.salaryExpense ?? 0))})</td>
                  </tr>
                  <tr className="border-b border-slate-100 text-red-800">
                    <td className="py-2">Maintenance expense</td>
                    <td className="py-2 text-right">
                      ({formatInr(Number(pl.maintenanceExpense ?? 0))})
                    </td>
                  </tr>
                  <tr className="border-b border-slate-100 text-red-800">
                    <td className="py-2">Utilities</td>
                    <td className="py-2 text-right">({formatInr(Number(pl.utilitiesExpense ?? 0))})</td>
                  </tr>
                  <tr className="border-b border-slate-100 text-red-800">
                    <td className="py-2">Landlord rent</td>
                    <td className="py-2 text-right">
                      ({formatInr(Number(pl.landlordRentExpense ?? 0))})
                    </td>
                  </tr>
                  <tr className="border-b border-slate-100 text-red-800">
                    <td className="py-2">Other</td>
                    <td className="py-2 text-right">({formatInr(Number(pl.otherExpense ?? 0))})</td>
                  </tr>
                  <tr className="font-bold text-blue-950">
                    <td className="py-2">Net profit / loss</td>
                    <td className="py-2 text-right">{formatInr(netProfit)}</td>
                  </tr>
                </tbody>
              </table>
            </WorkspaceCard>

            <WorkspaceCard>
              <h2 className="font-bold text-slate-900">GST flow</h2>
              <table className="mt-4 w-full text-sm">
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="py-2">Output taxable</td>
                    <td className="py-2 text-right">{formatInr(Number(gst.outputTaxable ?? 0))}</td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="py-2">Output tax (CGST+SGST+IGST)</td>
                    <td className="py-2 text-right">{formatInr(Number(gst.outputTax ?? 0))}</td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="py-2">Input taxable (ITC base)</td>
                    <td className="py-2 text-right">{formatInr(Number(gst.inputTaxable ?? 0))}</td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="py-2">Input tax credit</td>
                    <td className="py-2 text-right">{formatInr(Number(gst.inputTax ?? 0))}</td>
                  </tr>
                  <tr className="font-bold">
                    <td className="py-2">Net GST liability</td>
                    <td className="py-2 text-right text-amber-900">
                      {formatInr(Number(gst.netLiability ?? 0))}
                    </td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-3 text-xs text-slate-500">{String(gst.note ?? '')}</p>
            </WorkspaceCard>
          </div>

          <WorkspaceCard padding="none" className="overflow-x-auto">
            <div className="border-b border-slate-100 px-4 py-3">
              <h2 className="font-bold">Floor-wise performance</h2>
            </div>
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2">Floor</th>
                  <th className="px-4 py-2">Units</th>
                  <th className="px-4 py-2">Revenue</th>
                  <th className="px-4 py-2">Collected</th>
                  <th className="px-4 py-2">Due</th>
                </tr>
              </thead>
              <tbody>
                {floorBreakdown.map((f) => (
                  <tr key={String(f.floor)} className="border-t border-slate-100">
                    <td className="px-4 py-2 font-medium">Floor {f.floor}</td>
                    <td className="px-4 py-2">{f.units}</td>
                    <td className="px-4 py-2">{formatInr(Number(f.revenue ?? 0))}</td>
                    <td className="px-4 py-2 text-emerald-800">
                      {formatInr(Number(f.collected ?? 0))}
                    </td>
                    <td className="px-4 py-2 text-amber-900">{formatInr(Number(f.due ?? 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </WorkspaceCard>

          <WorkspaceCard padding="none" className="overflow-x-auto">
            <div className="border-b border-slate-100 px-4 py-3">
              <h2 className="font-bold">Building-wise · ownership &amp; landlord</h2>
              <p className="text-xs text-slate-500">
                OWNED = you own property · LEASED = rent payable to landlord
              </p>
            </div>
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2">Building</th>
                  <th className="px-4 py-2">Type</th>
                  <th className="px-4 py-2">Revenue</th>
                  <th className="px-4 py-2">Collected</th>
                  <th className="px-4 py-2">Due</th>
                  <th className="px-4 py-2">Landlord rent</th>
                </tr>
              </thead>
              <tbody>
                {buildingBreakdown.map((b) => (
                  <tr key={String(b.buildingName)} className="border-t border-slate-100">
                    <td className="px-4 py-2 font-medium">{b.buildingName}</td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          b.ownership === 'LEASED'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {b.ownership}
                      </span>
                    </td>
                    <td className="px-4 py-2">{formatInr(Number(b.revenue ?? 0))}</td>
                    <td className="px-4 py-2">{formatInr(Number(b.collected ?? 0))}</td>
                    <td className="px-4 py-2">{formatInr(Number(b.due ?? 0))}</td>
                    <td className="px-4 py-2">{formatInr(Number(b.landlordRent ?? 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </WorkspaceCard>

          {leasedBuildings.length > 0 && (
            <WorkspaceCard>
              <h2 className="font-bold">Landlord GST upstream</h2>
              <p className="mt-1 text-sm text-slate-600">
                Recorded landlord rent: {formatInr(Number(landlord.recordedRent ?? 0))} · Scheduled:{' '}
                {formatInr(Number(landlord.scheduledRent ?? 0))} · Gap:{' '}
                {formatInr(Number(landlord.gap ?? 0))}
              </p>
              <table className="mt-4 w-full text-sm">
                <thead className="text-left text-xs text-slate-500">
                  <tr>
                    <th className="pb-2">Building</th>
                    <th className="pb-2">Landlord</th>
                    <th className="pb-2">GSTIN</th>
                    <th className="pb-2">GST</th>
                    <th className="pb-2 text-right">Monthly</th>
                    <th className="pb-2 text-right">Input GST</th>
                  </tr>
                </thead>
                <tbody>
                  {leasedBuildings.map((b) => (
                    <tr key={String(b.id)} className="border-t border-slate-100">
                      <td className="py-2">{String(b.name)}</td>
                      <td className="py-2">{String(b.landlordName ?? '—')}</td>
                      <td className="py-2 text-xs">{String(b.landlordGstin ?? '—')}</td>
                      <td className="py-2 text-xs">
                        {b.landlordIssuesGstInvoice
                          ? 'Landlord bills GST (ITC)'
                          : 'Landlord pays GST'}
                      </td>
                      <td className="py-2 text-right">{formatInr(Number(b.monthlyRent ?? 0))}</td>
                      <td className="py-2 text-right">{formatInr(Number(b.inputGst ?? 0))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-slate-500">
                Configure ownership &amp; landlord on each building in Settings → Buildings.
              </p>
            </WorkspaceCard>
          )}

          <WorkspaceCard padding="none" className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h2 className="font-bold">Expenses in period</h2>
              <FileText size={18} className="text-slate-400" />
            </div>
            {expenseItems.length === 0 ? (
              <p className="px-4 py-6 text-sm text-slate-500">No expenses recorded — add salary, maintenance, landlord rent.</p>
            ) : (
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2">Date</th>
                    <th className="px-4 py-2">Category</th>
                    <th className="px-4 py-2">Description</th>
                    <th className="px-4 py-2">Vendor</th>
                    <th className="px-4 py-2">Total</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {expenseItems.map((e) => (
                    <tr key={String(e.id)} className="border-t border-slate-100">
                      <td className="px-4 py-2 text-xs">
                        {String(e.expenseDate).slice(0, 10)}
                      </td>
                      <td className="px-4 py-2 text-xs font-medium">{String(e.category)}</td>
                      <td className="px-4 py-2">{String(e.description)}</td>
                      <td className="px-4 py-2 text-xs">{String(e.vendorName ?? '—')}</td>
                      <td className="px-4 py-2 font-medium">{formatInr(Number(e.total ?? 0))}</td>
                      <td className="px-4 py-2">
                        <button
                          type="button"
                          className="rounded p-1 text-red-500 hover:bg-red-50"
                          onClick={() => {
                            if (confirm('Delete expense?')) removeExpense.mutate(String(e.id));
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </WorkspaceCard>
        </>
      )}

      {showExpense && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <form
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (!expForm.description.trim()) return toast.error('Description required');
              addExpense.mutate();
            }}
          >
            <h2 className="text-lg font-bold">Record expense</h2>
            <div className="mt-4 space-y-3">
              <WorkspaceField label="Category">
                <select
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                  value={expForm.category}
                  onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </WorkspaceField>
              <WorkspaceField label="Building (optional)">
                <select
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                  value={expForm.buildingId}
                  onChange={(e) => setExpForm({ ...expForm, buildingId: e.target.value })}
                >
                  <option value="">—</option>
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </WorkspaceField>
              <WorkspaceField label="Description">
                <WorkspaceInput
                  required
                  value={expForm.description}
                  onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceFormGrid>
                <WorkspaceField label="Vendor">
                  <WorkspaceInput
                    value={expForm.vendorName}
                    onChange={(e) => setExpForm({ ...expForm, vendorName: e.target.value })}
                  />
                </WorkspaceField>
                <WorkspaceField label="Vendor GSTIN">
                  <WorkspaceInput
                    value={expForm.vendorGstin}
                    onChange={(e) =>
                      setExpForm({ ...expForm, vendorGstin: e.target.value.toUpperCase() })
                    }
                  />
                </WorkspaceField>
              </WorkspaceFormGrid>
              <WorkspaceField label="Amount before GST">
                <WorkspaceInput
                  type="number"
                  min={0}
                  step={0.01}
                  value={expForm.taxableAmount}
                  onChange={(e) => autoGstFromTaxable(e.target.value)}
                />
              </WorkspaceField>
              <WorkspaceFormGrid className="gap-3">
                <WorkspaceField label="CGST">
                  <WorkspaceInput
                    type="number"
                    value={expForm.cgstAmount}
                    onChange={(e) => setExpForm({ ...expForm, cgstAmount: e.target.value })}
                  />
                </WorkspaceField>
                <WorkspaceField label="SGST">
                  <WorkspaceInput
                    type="number"
                    value={expForm.sgstAmount}
                    onChange={(e) => setExpForm({ ...expForm, sgstAmount: e.target.value })}
                  />
                </WorkspaceField>
              </WorkspaceFormGrid>
              <WorkspaceField label="Total paid">
                <WorkspaceInput
                  type="number"
                  required
                  value={expForm.total}
                  onChange={(e) => setExpForm({ ...expForm, total: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceFormGrid>
                <WorkspaceField label="Date">
                  <WorkspaceInput
                    type="date"
                    required
                    value={expForm.expenseDate}
                    onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })}
                  />
                </WorkspaceField>
                <WorkspaceField label="Method">
                  <select
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    value={expForm.paymentMethod}
                    onChange={(e) => setExpForm({ ...expForm, paymentMethod: e.target.value })}
                  >
                    {['NEFT', 'UPI', 'CASH', 'CHEQUE', 'RTGS'].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </WorkspaceField>
              </WorkspaceFormGrid>
            </div>
            <div className="mt-6 flex gap-2">
              <WorkspaceBtn type="submit" className="flex-1" disabled={addExpense.isPending}>
                {addExpense.isPending ? 'Saving…' : 'Save expense'}
              </WorkspaceBtn>
              <WorkspaceBtn type="button" variant="secondary" onClick={() => setShowExpense(false)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
