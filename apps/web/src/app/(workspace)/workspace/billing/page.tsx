'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Eye, FilePlus, Mail, MessageCircle, Pencil, Printer, RefreshCw, XCircle, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { formatInr } from '@/lib/utils';
import { ApiError } from '@/lib/api/client';
import {
  WorkspaceBtn,
  WorkspaceCard,
  WorkspaceField,
  WorkspaceFormGrid,
  WorkspaceInput,
  WorkspacePageHeader,
  WorkspaceStatGrid,
  WorkspaceStatusBadge,
  WorkspaceTextarea,
} from '@/components/workspace/workspace-ui';
import { WorkspaceSetupStepper } from '@/components/workspace/workspace-setup-stepper';
import {
  WorkspaceFilterChips,
  WorkspacePageActions,
} from '@/components/workspace/workspace-page-actions';

type Invoice = {
  id: string;
  invoiceNo: string;
  billingMonth: string;
  status: string;
  invoiceKind: string;
  invoiceCategory?: string;
  gstExempt?: boolean;
  dueDate: string;
  total: number;
  balanceDue: number;
  amountPaid: number;
  lesseeName: string;
  lesseeMobile?: string;
  lesseeAddress?: string;
  notes?: string;
  unitNo?: string;
  hasPowerLine?: boolean;
  lease?: { id?: string; leaseNo?: string; powerBillingMode?: string };
};

type ActiveLease = {
  id: string;
  leaseNo: string;
  status?: string;
  powerBillingMode?: string;
  unit?: {
    unitNo?: string;
    meterLastClosingReading?: number | null;
    meterNo?: string;
  };
  lessee?: { name?: string; companyName?: string };
};

type MeterReadingForm = { opening: string; closing: string };

export default function WorkspaceBillingPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [statusFilter, setStatusFilter] = useState('');
  const [allMonths, setAllMonths] = useState(false);
  const [showGenerate, setShowGenerate] = useState(false);
  const [showGenerateRentCam, setShowGenerateRentCam] = useState(false);
  const [showGenerateCam, setShowGenerateCam] = useState(false);
  const [showGeneratePower, setShowGeneratePower] = useState(false);
  const [selectedLeaseIds, setSelectedLeaseIds] = useState<string[]>([]);
  const [meterInvoice, setMeterInvoice] = useState<Invoice | null>(null);
  const [meterForm, setMeterForm] = useState({ opening: '', closing: '' });
  const [showPending, setShowPending] = useState(false);
  const [meterMap, setMeterMap] = useState<Record<string, MeterReadingForm>>({});
  const [pendingForm, setPendingForm] = useState({
    leaseId: '',
    billingMonth: new Date().toISOString().slice(0, 7),
    description: '',
    taxableAmount: '',
    dueDate: '',
  });
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [payModal, setPayModal] = useState<Invoice | null>(null);
  const [payForm, setPayForm] = useState({ amount: '', method: 'UPI', reference: '' });
  const [editModal, setEditModal] = useState<Invoice | null>(null);
  const [editForm, setEditForm] = useState({
    dueDate: '',
    notes: '',
    lesseeMobile: '',
    lesseeAddress: '',
  });
  const [regenModal, setRegenModal] = useState<Invoice | null>(null);
  const [regenForm, setRegenForm] = useState({
    opening: '',
    closing: '',
    powerUnits: '',
  });

  const invoicesQ = useQuery({
    queryKey: ['workspace-invoices', allMonths ? 'ALL' : month, statusFilter],
    queryFn: () =>
      workspaceApi.invoices({
        billingMonth: allMonths ? undefined : month,
        status: statusFilter || undefined,
      }),
  });

  const alertsQ = useQuery({
    queryKey: ['workspace-billing-alerts'],
    queryFn: workspaceApi.billingAlerts,
  });

  const leasesQ = useQuery({
    queryKey: ['workspace-leases-billing'],
    queryFn: () => workspaceApi.leases(),
  });

  const generate = useMutation({
    mutationFn: () => {
      if (selectedLeaseIds.length === 0) {
        throw new ApiError(400, 'Select at least one active lease');
      }
      const leaseIds =
        selectedLeaseIds.length === billableLeases.length ? undefined : selectedLeaseIds;
      return workspaceApi.generateRentInvoices({
        billingMonth: month,
        issueImmediately: true,
        ...(leaseIds ? { leaseIds } : {}),
      });
    },
    onSuccess: (res) => {
      const r = res as { created?: number; skipped?: number };
      toast.success(`Rent: ${r.created ?? 0} generated · skipped ${r.skipped ?? 0}`);
      setShowGenerate(false);
      qc.invalidateQueries({ queryKey: ['workspace-invoices'] });
      qc.invalidateQueries({ queryKey: ['workspace-billing-alerts'] });
      qc.invalidateQueries({ queryKey: ['workspace-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Generate failed'),
  });

  const generateCam = useMutation({
    mutationFn: () => {
      if (selectedLeaseIds.length === 0) {
        throw new ApiError(400, 'Select at least one active lease');
      }
      const leaseIds =
        selectedLeaseIds.length === billableLeases.length ? undefined : selectedLeaseIds;
      return workspaceApi.generateMaintenanceInvoices({
        billingMonth: month,
        issueImmediately: true,
        ...(leaseIds ? { leaseIds } : {}),
      });
    },
    onSuccess: (res) => {
      const r = res as { created?: number; skipped?: number };
      toast.success(`CAM: ${r.created ?? 0} generated · skipped ${r.skipped ?? 0}`);
      setShowGenerateCam(false);
      qc.invalidateQueries({ queryKey: ['workspace-invoices'] });
      qc.invalidateQueries({ queryKey: ['workspace-billing-alerts'] });
      qc.invalidateQueries({ queryKey: ['workspace-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'CAM generate failed'),
  });

  const generateRentCam = useMutation({
    mutationFn: () => {
      if (selectedLeaseIds.length === 0) {
        throw new ApiError(400, 'Select at least one active lease');
      }
      const leaseIds =
        selectedLeaseIds.length === billableLeases.length ? undefined : selectedLeaseIds;
      return workspaceApi.generateRentCamInvoices({
        billingMonth: month,
        issueImmediately: true,
        ...(leaseIds ? { leaseIds } : {}),
      });
    },
    onSuccess: (res) => {
      const r = res as { created?: number; skipped?: number };
      toast.success(`Rent + CAM: ${r.created ?? 0} invoices · skipped ${r.skipped ?? 0}`);
      setShowGenerateRentCam(false);
      qc.invalidateQueries({ queryKey: ['workspace-invoices'] });
      qc.invalidateQueries({ queryKey: ['workspace-billing-alerts'] });
      qc.invalidateQueries({ queryKey: ['workspace-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Generate failed'),
  });

  const generatePower = useMutation({
    mutationFn: () => {
      if (selectedLeaseIds.length === 0) {
        throw new ApiError(400, 'Select at least one active lease');
      }
      const leaseIds =
        selectedLeaseIds.length === billableLeases.length ? undefined : selectedLeaseIds;
      return workspaceApi.generatePowerInvoices({
        billingMonth: month,
        issueImmediately: true,
        ...(leaseIds ? { leaseIds } : {}),
        powerReadings: perUnitLeases
          .filter((l) => selectedLeaseIds.includes(l.id))
          .map((l) => {
            const m = meterMap[l.id];
            if (!m?.closing?.trim()) return null;
            const opening = Number(m.opening);
            const closing = Number(m.closing);
            if (!Number.isFinite(opening) || !Number.isFinite(closing)) return null;
            if (closing < opening) return null;
            return {
              leaseId: l.id,
              openingReading: opening,
              closingReading: closing,
              units: Math.round((closing - opening) * 100) / 100,
            };
          })
          .filter(Boolean) as Array<{
            leaseId: string;
            openingReading: number;
            closingReading: number;
            units: number;
          }>,
      });
    },
    onSuccess: (res) => {
      const r = res as { created?: number; skipped?: number };
      toast.success(`Power bills: ${r.created ?? 0} generated · skipped ${r.skipped ?? 0}`);
      setShowGeneratePower(false);
      qc.invalidateQueries({ queryKey: ['workspace-invoices'] });
      qc.invalidateQueries({ queryKey: ['workspace-billing-alerts'] });
      qc.invalidateQueries({ queryKey: ['workspace-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Power bill failed'),
  });

  const allLeases = (leasesQ.data?.leases ?? []) as ActiveLease[];
  const billableLeases = allLeases.filter((l) => l.status === 'ACTIVE');
  const perUnitLeases = billableLeases.filter((l) => l.powerBillingMode === 'PER_UNIT');

  useEffect(() => {
    if (!showGenerate && !showGenerateRentCam && !showGenerateCam && !showGeneratePower) return;
    if (billableLeases.length) {
      setSelectedLeaseIds(billableLeases.map((l) => l.id));
    } else {
      setSelectedLeaseIds([]);
    }
  }, [showGenerate, showGenerateRentCam, showGenerateCam, showGeneratePower, leasesQ.data]);

  const addMeter = useMutation({
    mutationFn: () =>
      workspaceApi.addPowerReading(meterInvoice!.id, {
        openingReading: Number(meterForm.opening),
        closingReading: Number(meterForm.closing),
      }),
    onSuccess: () => {
      toast.success('Meter reading added — invoice updated');
      setMeterInvoice(null);
      setMeterForm({ opening: '', closing: '' });
      qc.invalidateQueries({ queryKey: ['workspace-invoices'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not add meter reading'),
  });

  const toggleLease = (id: string) => {
    setSelectedLeaseIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const leaseLabel = (l: ActiveLease) => {
    const name = l.lessee?.companyName || l.lessee?.name || 'Tenant';
    return `${name} · ${l.unit?.unitNo ?? l.leaseNo}`;
  };

  useEffect(() => {
    if (!showGenerate && !showGenerateRentCam && !showGenerateCam && !showGeneratePower) return;
    const next: Record<string, MeterReadingForm> = {};
    for (const l of perUnitLeases) {
      const last = l.unit?.meterLastClosingReading;
      next[l.id] = {
        opening: last != null ? String(last) : '',
        closing: meterMap[l.id]?.closing ?? '',
      };
    }
    setMeterMap((prev) => ({ ...next, ...prev }));
  }, [showGenerate, showGenerateRentCam, showGenerateCam, showGeneratePower, leasesQ.data]);

  const pendingTaxable = Number(pendingForm.taxableAmount) || 0;
  const pendingGst = Math.round(pendingTaxable * 0.18 * 100) / 100;
  const pendingTotal = Math.round((pendingTaxable + pendingGst) * 100) / 100;

  const addPending = useMutation({
    mutationFn: () =>
      workspaceApi.createManualInvoice({
        leaseId: pendingForm.leaseId,
        billingMonth: pendingForm.billingMonth,
        description: pendingForm.description.trim(),
        taxableAmount: Number(pendingForm.taxableAmount),
        dueDate: pendingForm.dueDate || undefined,
        issueImmediately: true,
      }),
    onSuccess: (res) => {
      const r = res as { invoiceNo?: string };
      toast.success(`Pending invoice added · ${r.invoiceNo ?? 'saved'}`);
      setShowPending(false);
      setPendingForm({
        leaseId: '',
        billingMonth: new Date().toISOString().slice(0, 7),
        description: '',
        taxableAmount: '',
        dueDate: '',
      });
      qc.invalidateQueries({ queryKey: ['workspace-invoices'] });
      qc.invalidateQueries({ queryKey: ['workspace-billing-alerts'] });
      qc.invalidateQueries({ queryKey: ['workspace-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not add pending dues'),
  });

  const pay = useMutation({
    mutationFn: () =>
      workspaceApi.recordPayment(payModal!.id, {
        amount: Number(payForm.amount),
        method: payForm.method,
        reference: payForm.reference || undefined,
      }),
    onSuccess: () => {
      toast.success('Payment recorded');
      setPayModal(null);
      qc.invalidateQueries({ queryKey: ['workspace-invoices'] });
      qc.invalidateQueries({ queryKey: ['workspace-billing-alerts'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Payment failed'),
  });

  const updateInv = useMutation({
    mutationFn: () =>
      workspaceApi.updateInvoice(editModal!.id, {
        dueDate: editForm.dueDate || undefined,
        notes: editForm.notes,
        lesseeMobile: editForm.lesseeMobile || undefined,
        lesseeAddress: editForm.lesseeAddress || undefined,
      }),
    onSuccess: () => {
      toast.success('Invoice updated');
      setEditModal(null);
      qc.invalidateQueries({ queryKey: ['workspace-invoices'] });
      qc.invalidateQueries({ queryKey: ['workspace-billing-alerts'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const regenInv = useMutation({
    mutationFn: () => {
      const body: {
        powerUnits?: number;
        openingReading?: number;
        closingReading?: number;
      } = {};
      if (regenModal?.invoiceCategory === 'POWER' || regenModal?.hasPowerLine) {
        if (regenForm.opening && regenForm.closing) {
          body.openingReading = Number(regenForm.opening);
          body.closingReading = Number(regenForm.closing);
        } else if (regenForm.powerUnits) {
          body.powerUnits = Number(regenForm.powerUnits);
        }
      }
      return workspaceApi.regenerateInvoice(regenModal!.id, body);
    },
    onSuccess: () => {
      toast.success('Invoice regenerated from lease terms');
      setRegenModal(null);
      qc.invalidateQueries({ queryKey: ['workspace-invoices'] });
      qc.invalidateQueries({ queryKey: ['workspace-billing-alerts'] });
      qc.invalidateQueries({ queryKey: ['workspace-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Regenerate failed'),
  });

  const cancelInv = useMutation({
    mutationFn: (invoiceId: string) => workspaceApi.cancelInvoice(invoiceId),
    onSuccess: () => {
      toast.success('Invoice cancelled');
      qc.invalidateQueries({ queryKey: ['workspace-invoices'] });
      qc.invalidateQueries({ queryKey: ['workspace-billing-alerts'] });
      qc.invalidateQueries({ queryKey: ['workspace-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Cancel failed'),
  });

  function confirmCancel(inv: Invoice) {
    if (inv.status === 'VOID') return;
    if (inv.amountPaid > 0) {
      toast.error('Remove payments before cancelling this invoice');
      return;
    }
    if (
      confirm(
        `Cancel invoice ${inv.invoiceNo}? This cannot be undone. GST reports will exclude it.`,
      )
    ) {
      cancelInv.mutate(inv.id);
    }
  }

  function openEdit(inv: Invoice) {
    setEditModal(inv);
    setEditForm({
      dueDate: String(inv.dueDate).slice(0, 10),
      notes: inv.notes ?? '',
      lesseeMobile: inv.lesseeMobile ?? '',
      lesseeAddress: inv.lesseeAddress ?? '',
    });
  }

  function openRegen(inv: Invoice) {
    if (inv.amountPaid > 0) {
      toast.error('Remove payments before regenerating this invoice');
      return;
    }
    setRegenModal(inv);
    setRegenForm({ opening: '', closing: '', powerUnits: '' });
  }

  const reminders = useMutation({
    mutationFn: () => workspaceApi.sendDueReminders(false),
    onSuccess: (res) => {
      const r = res as {
        sent?: number;
        total?: number;
        email?: { sent?: number; total?: number };
        whatsapp?: { sent?: number; total?: number };
      };
      const parts = [
        r.email ? `Email ${r.email.sent ?? 0}/${r.email.total ?? 0}` : null,
        r.whatsapp ? `WA ${r.whatsapp.sent ?? 0}/${r.whatsapp.total ?? 0}` : null,
      ].filter(Boolean);
      toast.success(parts.length ? parts.join(' · ') : `Reminders: ${r.sent ?? 0} / ${r.total ?? 0}`);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Reminders failed'),
  });

  const whatsapp = useMutation({
    mutationFn: (opts: { invoiceId: string; mode: string }) =>
      workspaceApi.sendInvoiceWhatsApp(opts.invoiceId, { mode: opts.mode }),
    onSuccess: (res) => {
      const r = res as { mode?: string; url?: string; sent?: boolean };
      if (r.mode === 'link' && r.url) window.open(r.url, '_blank');
      toast.success(
        r.sent
          ? 'WhatsApp sent'
          : 'Open WhatsApp link — bank pay on cash bills adds GST for CA',
      );
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'WhatsApp failed'),
  });

  const invoiceEmail = useMutation({
    mutationFn: (invoiceId: string) => workspaceApi.sendInvoiceEmail(invoiceId),
    onSuccess: (res) => {
      const r = res as { to?: string };
      toast.success(`Invoice emailed to ${r.to ?? 'tenant'}`);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Email failed'),
  });

  const invoices = (invoicesQ.data?.invoices ?? []) as Invoice[];
  const alerts = alertsQ.data as {
    overdue?: Invoice[];
    dueSoon?: Invoice[];
    counts?: { overdue?: number; dueSoon?: number };
  } | undefined;

  const totals = useMemo(
    () => ({
      billed: invoices.reduce((s, i) => s + i.total, 0),
      pending: invoices.reduce((s, i) => s + i.balanceDue, 0),
      paid: invoices.filter((i) => i.status === 'PAID').length,
    }),
    [invoices],
  );

  async function openPreview(id: string, format: 'B2B' | 'B2C') {
    try {
      const html = await workspaceApi.fetchInvoicePrintHtml(id, format);
      setPreviewHtml(html);
      setPreviewId(id);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Preview failed');
    }
  }

  async function printInvoice(id: string, format: 'B2B' | 'B2C') {
    try {
      const html = await workspaceApi.fetchInvoicePrintHtml(id, format);
      const w = window.open('', '_blank');
      if (!w) return toast.error('Allow popups to print');
      w.document.write(html);
      w.document.close();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Print failed');
    }
  }

  return (
    <div className="space-y-6">
      <WorkspaceSetupStepper />

      <WorkspacePageHeader
        eyebrow="Step 4 · Billing"
        title="Billing & invoices"
        subtitle="Rent, CAM, or combined on one invoice · Power separate · SAC 997212"
        action={
          <WorkspacePageActions
            items={[
              {
                id: 'rent-cam',
                label: 'Rent + CAM',
                icon: <FilePlus size={16} />,
                variant: 'primary',
                onClick: () => setShowGenerateRentCam(true),
              },
              {
                id: 'rent',
                label: 'Rent only',
                icon: <FilePlus size={16} />,
                onClick: () => setShowGenerate(true),
              },
              {
                id: 'cam',
                label: 'CAM only',
                icon: <FilePlus size={16} />,
                onClick: () => setShowGenerateCam(true),
              },
              {
                id: 'power',
                label: 'Power bills',
                icon: <Zap size={16} />,
                onClick: () => setShowGeneratePower(true),
              },
              {
                id: 'pending',
                label: 'Pending dues',
                icon: <FilePlus size={16} />,
                onClick: () => setShowPending(true),
              },
              {
                id: 'reminders',
                label: 'Reminders',
                icon: <MessageCircle size={16} />,
                disabled: reminders.isPending,
                onClick: () => reminders.mutate(),
              },
            ]}
          />
        }
      />

      {(alerts?.counts?.overdue ?? 0) > 0 || (alerts?.counts?.dueSoon ?? 0) > 0 ? (
        <WorkspaceCard className="border-amber-200 bg-amber-50/60">
          <div className="flex items-center gap-2 font-semibold text-amber-900">
            <AlertTriangle size={18} /> Collection alerts
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {(alerts?.overdue ?? []).slice(0, 4).map((i) => (
              <div key={i.id} className="rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-red-100">
                <WorkspaceStatusBadge status="OVERDUE" /> {i.invoiceNo} · {formatInr(i.balanceDue)}
              </div>
            ))}
            {(alerts?.dueSoon ?? []).slice(0, 2).map((i) => (
              <div key={i.id} className="rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-amber-100">
                Due soon · {i.invoiceNo} · {String(i.dueDate).slice(0, 10)}
              </div>
            ))}
          </div>
        </WorkspaceCard>
      ) : null}

      <WorkspaceCard className="border-blue-100 bg-blue-50/40">
        <p className="text-sm text-slate-700">
          <span className="font-semibold text-blue-950">Already pending before go-live?</span>{' '}
          Use <strong>Add pending dues</strong> — pick tenant lease, month, amount (before GST), and
          past due date. One invoice per lease per month. For standard rent from lease terms, use{' '}
          <strong>Generate</strong> for each past month instead.
        </p>
      </WorkspaceCard>

      <div className="flex flex-wrap items-end gap-4">
        <WorkspaceField label="Billing month" className="w-auto min-w-[11rem]">
          <WorkspaceInput
            type="month"
            value={month}
            disabled={allMonths}
            onChange={(e) => setMonth(e.target.value)}
          />
        </WorkspaceField>
        <label className="flex min-h-10 items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={allMonths}
            onChange={(e) => setAllMonths(e.target.checked)}
            className="rounded border-slate-300"
          />
          All months
        </label>
        <div className="min-w-0 flex-1">
          <WorkspaceFilterChips
            options={[
              { value: '', label: 'All' },
              { value: 'ISSUED', label: 'Issued' },
              { value: 'OVERDUE', label: 'Overdue' },
              { value: 'PAID', label: 'Paid' },
              { value: 'PARTIAL', label: 'Partial' },
            ]}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </div>
      </div>

      <WorkspaceStatGrid
        items={[
          { label: allMonths ? 'Billed (all)' : `Billed (${month})`, value: formatInr(totals.billed) },
          { label: 'Pending', value: formatInr(totals.pending), tone: 'warn' },
          { label: 'Paid count', value: String(totals.paid), tone: 'ok' },
          { label: 'Total invoices', value: String(invoices.length) },
        ]}
      />

      {/* Mobile cards + desktop table */}
      <div className="space-y-3 md:hidden">
        {invoices.map((inv) => (
          <WorkspaceCard key={inv.id} padding="sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{inv.invoiceNo}</p>
                <p className="text-sm text-slate-600">{inv.lesseeName}</p>
                <p className="text-xs text-slate-400">
                  {inv.unitNo} · due {String(inv.dueDate).slice(0, 10)}
                  {inv.invoiceCategory && inv.invoiceCategory !== 'LEASE'
                    ? ` · ${inv.invoiceCategory}`
                    : ''}
                </p>
                {inv.gstExempt && (
                  <span className="mt-1 inline-block rounded bg-amber-100 px-2 py-0.5 text-3xs font-semibold text-amber-900">
                    Cash collect · GST 0
                  </span>
                )}
              </div>
              <WorkspaceStatusBadge status={inv.status} />
            </div>
            <div className="mt-3 flex items-center justify-between">
              <div>
                <p className="text-lg font-bold">{formatInr(inv.total)}</p>
                {inv.balanceDue > 0 && (
                  <p className="text-xs text-amber-800">Due {formatInr(inv.balanceDue)}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                <WorkspaceBtn
                  variant="ghost"
                  size="icon"
                  onClick={() => openEdit(inv)}
                >
                  <Pencil size={14} />
                </WorkspaceBtn>
                {inv.amountPaid === 0 && (
                  <WorkspaceBtn
                    variant="ghost"
                    size="icon"
                    onClick={() => openRegen(inv)}
                  >
                    <RefreshCw size={14} />
                  </WorkspaceBtn>
                )}
                {inv.status !== 'VOID' && inv.amountPaid === 0 && (
                  <WorkspaceBtn
                    variant="ghost"
                    size="icon"
                    className="text-red-600"
                    disabled={cancelInv.isPending}
                    onClick={() => confirmCancel(inv)}
                  >
                    <XCircle size={14} />
                  </WorkspaceBtn>
                )}
                <WorkspaceBtn
                  variant="ghost"
                  size="icon"
                  onClick={() => openPreview(inv.id, inv.invoiceKind === 'B2B' ? 'B2B' : 'B2C')}
                >
                  <Eye size={14} />
                </WorkspaceBtn>
                <WorkspaceBtn
                  variant="ghost"
                  size="icon"
                  onClick={() => printInvoice(inv.id, inv.invoiceKind === 'B2B' ? 'B2B' : 'B2C')}
                >
                  <Printer size={14} />
                </WorkspaceBtn>
                {inv.balanceDue > 0 && (
                  <WorkspaceBtn
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setPayModal(inv);
                      setPayForm({
                        amount: String(inv.balanceDue),
                        method: 'UPI',
                        reference: '',
                      });
                    }}
                  >
                    Pay
                  </WorkspaceBtn>
                )}
              </div>
            </div>
          </WorkspaceCard>
        ))}
      </div>

      <WorkspaceCard padding="none" className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-190 text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Lessee</th>
              <th className="px-4 py-3">Unit</th>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Balance</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} className="border-t border-slate-100 hover:bg-slate-50/50">
                <td className="px-4 py-3 font-medium">{inv.invoiceNo}</td>
                <td className="px-4 py-3">
                  {inv.lesseeName}
                  <span className="ml-1 text-xs text-slate-400">{inv.invoiceKind}</span>
                </td>
                <td className="px-4 py-3">{inv.unitNo ?? '—'}</td>
                <td className="px-4 py-3 text-xs">{String(inv.dueDate).slice(0, 10)}</td>
                <td className="px-4 py-3">{formatInr(inv.total)}</td>
                <td className="px-4 py-3 font-medium text-amber-900">
                  {formatInr(inv.balanceDue)}
                </td>
                <td className="px-4 py-3">
                  <WorkspaceStatusBadge status={inv.status} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    <WorkspaceBtn
                      variant="secondary"
                      size="sm"
                      onClick={() => openEdit(inv)}
                    >
                      <Pencil size={12} /> Edit
                    </WorkspaceBtn>
                    {inv.amountPaid === 0 && (
                      <WorkspaceBtn
                        variant="secondary"
                        size="sm"
                        onClick={() => openRegen(inv)}
                      >
                        <RefreshCw size={12} /> Regen
                      </WorkspaceBtn>
                    )}
                    {inv.status !== 'VOID' && inv.amountPaid === 0 && (
                      <WorkspaceBtn
                        variant="secondary"
                        size="sm"
                        className="text-red-700"
                        disabled={cancelInv.isPending}
                        onClick={() => confirmCancel(inv)}
                      >
                        <XCircle size={12} /> Cancel
                      </WorkspaceBtn>
                    )}
                    <WorkspaceBtn
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        openPreview(inv.id, inv.invoiceKind === 'B2B' ? 'B2B' : 'B2C')
                      }
                    >
                      <Eye size={12} /> Preview
                    </WorkspaceBtn>
                    {inv.balanceDue > 0 && (
                      <WorkspaceBtn
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setPayModal(inv);
                          setPayForm({
                            amount: String(inv.balanceDue),
                            method: 'UPI',
                            reference: '',
                          });
                        }}
                      >
                        Pay
                      </WorkspaceBtn>
                    )}
                    <WorkspaceBtn
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        printInvoice(inv.id, inv.invoiceKind === 'B2B' ? 'B2B' : 'B2C')
                      }
                    >
                      <Printer size={12} />
                    </WorkspaceBtn>
                    <WorkspaceBtn
                      variant="secondary"
                      size="sm"
                      className="text-blue-800"
                      disabled={invoiceEmail.isPending}
                      onClick={() => invoiceEmail.mutate(inv.id)}
                    >
                      <Mail size={12} /> Email
                    </WorkspaceBtn>
                    <WorkspaceBtn
                      variant="secondary"
                      size="sm"
                      className="text-amber-900"
                      disabled={whatsapp.isPending}
                      onClick={() => whatsapp.mutate({ invoiceId: inv.id, mode: 'template' })}
                    >
                      <MessageCircle size={12} /> WA
                    </WorkspaceBtn>
                    <WorkspaceBtn
                      variant="secondary"
                      size="sm"
                      className="text-amber-900"
                      disabled={whatsapp.isPending}
                      onClick={() => whatsapp.mutate({ invoiceId: inv.id, mode: 'both' })}
                    >
                      WA+PDF
                    </WorkspaceBtn>
                    {inv.lease?.powerBillingMode === 'PER_UNIT' && (
                      <WorkspaceBtn
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setMeterInvoice(inv);
                          setMeterForm({ opening: '', closing: '' });
                        }}
                      >
                        <Zap size={12} />
                        {inv.hasPowerLine ? 'Meter' : 'Add meter'}
                      </WorkspaceBtn>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </WorkspaceCard>

      {showPending && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <form
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (!pendingForm.leaseId) return toast.error('Select a lease');
              if (!pendingForm.description.trim()) return toast.error('Enter description');
              addPending.mutate();
            }}
          >
            <h2 className="text-lg font-bold">Add pending dues</h2>
            <p className="mt-1 text-sm text-slate-500">
              Opening balance or old pending rent — custom amount, not auto-calculated from lease
            </p>
            <div className="mt-4 space-y-3">
              <WorkspaceField label="Active lease">
                <select
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                  value={pendingForm.leaseId}
                  onChange={(e) => {
                    const lease = billableLeases.find((l) => l.id === e.target.value);
                    const lesseeName =
                      lease?.lessee?.companyName || lease?.lessee?.name || 'Tenant';
                    setPendingForm((f) => ({
                      ...f,
                      leaseId: e.target.value,
                      description:
                        f.description ||
                        `Pending dues — ${lesseeName} (${f.billingMonth})`,
                    }));
                  }}
                >
                  <option value="">Select lease…</option>
                  {billableLeases.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.leaseNo} · {l.unit?.unitNo} ·{' '}
                      {l.lessee?.companyName || l.lessee?.name}
                    </option>
                  ))}
                </select>
              </WorkspaceField>
              <WorkspaceField label="Billing month (which month is due for)">
                <WorkspaceInput
                  required
                  type="month"
                  value={pendingForm.billingMonth}
                  onChange={(e) => setPendingForm({ ...pendingForm, billingMonth: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="Description (shows on invoice)">
                <WorkspaceInput
                  required
                  placeholder="Pending rent — July 2026"
                  value={pendingForm.description}
                  onChange={(e) => setPendingForm({ ...pendingForm, description: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="Amount before GST (₹)">
                <WorkspaceInput
                  required
                  type="number"
                  min={0.01}
                  step={0.01}
                  placeholder="50000"
                  value={pendingForm.taxableAmount}
                  onChange={(e) =>
                    setPendingForm({ ...pendingForm, taxableAmount: e.target.value })
                  }
                />
                {pendingTaxable > 0 && (
                  <p className="mt-1 text-xs text-slate-500">
                    + 18% GST {formatInr(pendingGst)} → Total {formatInr(pendingTotal)}
                  </p>
                )}
              </WorkspaceField>
              <WorkspaceField label="Due date (past date → overdue)">
                <WorkspaceInput
                  type="date"
                  value={pendingForm.dueDate}
                  onChange={(e) => setPendingForm({ ...pendingForm, dueDate: e.target.value })}
                />
              </WorkspaceField>
            </div>
            <div className="mt-6 flex gap-2">
              <WorkspaceBtn type="submit" className="flex-1" disabled={addPending.isPending}>
                {addPending.isPending ? 'Saving…' : 'Add invoice'}
              </WorkspaceBtn>
              <WorkspaceBtn type="button" variant="secondary" onClick={() => setShowPending(false)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </form>
        </div>
      )}

      {showGenerateRentCam && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <WorkspaceCard className="max-h-[90dvh] w-full max-w-lg overflow-y-auto">
            <h2 className="text-lg font-bold">Rent + CAM — one invoice — {month}</h2>
            <p className="mt-1 text-sm text-slate-500">
              Single tax invoice per lease with rent and CAM lines together. Use{' '}
              <strong>Rent only</strong> / <strong>CAM only</strong> for separate bills.
            </p>
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Select tenants (active leases)
                </p>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    className="text-xs font-medium text-blue-800 hover:underline"
                    onClick={() => setSelectedLeaseIds(billableLeases.map((l) => l.id))}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className="text-xs font-medium text-slate-600 hover:underline"
                    onClick={() => setSelectedLeaseIds([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="min-h-[4.5rem] max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
                {leasesQ.isLoading ? (
                  <p className="px-2 py-3 text-sm text-slate-500">Loading tenants…</p>
                ) : billableLeases.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
                    No active leases. Activate leases first.
                  </p>
                ) : (
                  billableLeases.map((l) => (
                    <label
                      key={l.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        className="shrink-0 rounded border-slate-300"
                        checked={selectedLeaseIds.includes(l.id)}
                        onChange={() => toggleLease(l.id)}
                      />
                      <span className="min-w-0 leading-snug">{leaseLabel(l)}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
            <div className="mt-6 flex gap-2">
              <WorkspaceBtn
                className="flex-1"
                disabled={generateRentCam.isPending || selectedLeaseIds.length === 0}
                onClick={() => generateRentCam.mutate()}
              >
                {generateRentCam.isPending
                  ? 'Generating…'
                  : `Generate Rent + CAM (${selectedLeaseIds.length})`}
              </WorkspaceBtn>
              <WorkspaceBtn variant="secondary" onClick={() => setShowGenerateRentCam(false)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </WorkspaceCard>
        </div>
      )}

      {showGenerate && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <WorkspaceCard className="max-h-[90dvh] w-full max-w-lg overflow-y-auto">
            <h2 className="text-lg font-bold">Rent only — {month}</h2>
            <p className="mt-1 text-sm text-slate-500">
              Office rent lines only. Generate CAM separately. Unregistered tenants (no GSTIN) get
              GST 0 cash-collection bills.
            </p>
              <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Select tenants (active leases)
                </p>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    className="text-xs font-medium text-blue-800 hover:underline"
                    onClick={() => setSelectedLeaseIds(billableLeases.map((l) => l.id))}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className="text-xs font-medium text-slate-600 hover:underline"
                    onClick={() => setSelectedLeaseIds([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="min-h-[4.5rem] max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
                {leasesQ.isLoading ? (
                  <p className="px-2 py-3 text-sm text-slate-500">Loading tenants…</p>
                ) : leasesQ.isError ? (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                    Could not load leases. Refresh and try again.
                  </p>
                ) : allLeases.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
                    No leases yet. Go to <strong>Leases</strong> → create and{' '}
                    <strong>Activate</strong> a lease first.
                  </p>
                ) : billableLeases.length === 0 ? (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">
                    No <strong>active</strong> leases. Open <strong>Leases</strong> and activate
                    draft leases to generate bills.
                  </p>
                ) : (
                  billableLeases.map((l) => (
                    <label
                      key={l.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        className="shrink-0 rounded border-slate-300"
                        checked={selectedLeaseIds.includes(l.id)}
                        onChange={() => toggleLease(l.id)}
                      />
                      <span className="min-w-0 leading-snug">{leaseLabel(l)}</span>
                    </label>
                  ))
                )}
                {allLeases
                  .filter((l) => l.status && l.status !== 'ACTIVE')
                  .map((l) => (
                    <p
                      key={l.id}
                      className="px-2 py-1.5 text-xs leading-snug text-slate-400"
                    >
                      {leaseLabel(l)} — {l.status} (activate on Leases page)
                    </p>
                  ))}
              </div>
            </div>
            <div className="mt-6 flex gap-2">
              <WorkspaceBtn
                className="flex-1"
                disabled={generate.isPending || selectedLeaseIds.length === 0}
                onClick={() => generate.mutate()}
              >
                {generate.isPending ? 'Generating…' : `Generate rent (${selectedLeaseIds.length})`}
              </WorkspaceBtn>
              <WorkspaceBtn variant="secondary" onClick={() => setShowGenerate(false)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </WorkspaceCard>
        </div>
      )}

      {showGenerateCam && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <WorkspaceCard className="max-h-[90dvh] w-full max-w-lg overflow-y-auto">
            <h2 className="text-lg font-bold">CAM / Maintenance — {month}</h2>
            <p className="mt-1 text-sm text-slate-500">
              Maintenance charges only — separate from rent invoice.
            </p>
            <div className="mt-4 space-y-2">
              <div className="min-h-[4.5rem] max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
                {billableLeases.map((l) => (
                  <label
                    key={l.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      className="shrink-0 rounded border-slate-300"
                      checked={selectedLeaseIds.includes(l.id)}
                      onChange={() => toggleLease(l.id)}
                    />
                    <span className="min-w-0 leading-snug">{leaseLabel(l)}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="mt-6 flex gap-2">
              <WorkspaceBtn
                className="flex-1"
                disabled={generateCam.isPending || selectedLeaseIds.length === 0}
                onClick={() => generateCam.mutate()}
              >
                {generateCam.isPending ? 'Generating…' : `Generate CAM (${selectedLeaseIds.length})`}
              </WorkspaceBtn>
              <WorkspaceBtn variant="secondary" onClick={() => setShowGenerateCam(false)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </WorkspaceCard>
        </div>
      )}

      {showGeneratePower && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <WorkspaceCard className="max-h-[90dvh] w-full max-w-lg overflow-y-auto">
            <h2 className="text-lg font-bold">Power bills — {month}</h2>
            <p className="mt-1 text-sm text-slate-500">
              Separate electricity invoices. Per-unit leases need meter readings.
            </p>
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Select tenants (active leases)
                </p>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    className="text-xs font-medium text-blue-800 hover:underline"
                    onClick={() => setSelectedLeaseIds(billableLeases.map((l) => l.id))}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className="text-xs font-medium text-slate-600 hover:underline"
                    onClick={() => setSelectedLeaseIds([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="min-h-[4.5rem] max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
                {billableLeases.map((l) => (
                  <label
                    key={l.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      className="shrink-0 rounded border-slate-300"
                      checked={selectedLeaseIds.includes(l.id)}
                      onChange={() => toggleLease(l.id)}
                    />
                    <span className="min-w-0 leading-snug">{leaseLabel(l)}</span>
                  </label>
                ))}
              </div>
            </div>
            {perUnitLeases.filter((l) => selectedLeaseIds.includes(l.id)).length > 0 && (
              <div className="mt-4 space-y-3">
                <p className="text-xs font-semibold uppercase text-slate-500">Meter readings</p>
                {perUnitLeases
                  .filter((l) => selectedLeaseIds.includes(l.id))
                  .map((l) => {
                    const lastClose = l.unit?.meterLastClosingReading;
                    const m = meterMap[l.id] ?? {
                      opening: lastClose != null ? String(lastClose) : '',
                      closing: '',
                    };
                    const units =
                      m.closing && m.opening
                        ? Math.max(0, Number(m.closing) - Number(m.opening))
                        : 0;
                    return (
                      <div
                        key={l.id}
                        className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm"
                      >
                        <p className="mb-2 font-medium text-slate-800">
                      {l.leaseNo} · {l.unit?.unitNo}
                        </p>
                        <WorkspaceFormGrid className="gap-3">
                          <WorkspaceField label="Opening (kWh)">
                    <WorkspaceInput
                      type="number"
                      min={0}
                              step={0.01}
                              value={m.opening}
                      onChange={(e) =>
                                setMeterMap((prev) => ({
                                  ...prev,
                                  [l.id]: { ...m, opening: e.target.value },
                                }))
                              }
                            />
                          </WorkspaceField>
                          <WorkspaceField label="Closing">
                            <WorkspaceInput
                              type="number"
                              min={0}
                              step={0.01}
                              required
                              value={m.closing}
                              onChange={(e) =>
                                setMeterMap((prev) => ({
                                  ...prev,
                                  [l.id]: { ...m, closing: e.target.value },
                                }))
                              }
                            />
                          </WorkspaceField>
                        </WorkspaceFormGrid>
                        {units > 0 && (
                          <p className="mt-2 text-xs font-medium text-slate-600">
                            Units: {units} kWh
                          </p>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
            <div className="mt-6 flex gap-2">
              <WorkspaceBtn
                className="flex-1"
                disabled={generatePower.isPending || selectedLeaseIds.length === 0}
                onClick={() => generatePower.mutate()}
              >
                {generatePower.isPending ? 'Generating…' : `Generate power (${selectedLeaseIds.length})`}
              </WorkspaceBtn>
              <WorkspaceBtn variant="secondary" onClick={() => setShowGeneratePower(false)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </WorkspaceCard>
        </div>
      )}

      {previewId && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/50 p-2 sm:p-6">
          <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <p className="font-semibold">Invoice preview</p>
              <WorkspaceBtn variant="ghost" onClick={() => setPreviewId(null)}>
                Close
              </WorkspaceBtn>
            </div>
            <iframe
              title="Invoice preview"
              srcDoc={previewHtml}
              className="min-h-0 flex-1 w-full border-0 bg-slate-100"
            />
          </div>
        </div>
      )}

      {meterInvoice && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <form
            className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              const opening = Number(meterForm.opening);
              const closing = Number(meterForm.closing);
              if (!Number.isFinite(opening) || !Number.isFinite(closing)) {
                return toast.error('Enter valid meter readings');
              }
              if (closing < opening) return toast.error('Closing must be ≥ opening');
              addMeter.mutate();
            }}
          >
            <h2 className="font-semibold">
              {meterInvoice.hasPowerLine ? 'Update meter reading' : 'Add meter reading'}
            </h2>
            <p className="text-sm text-slate-500">
              {meterInvoice.invoiceNo} · {meterInvoice.lesseeName}
            </p>
            <WorkspaceField label="Opening (kWh)">
              <WorkspaceInput
                type="number"
                min={0}
                step={0.01}
                required
                value={meterForm.opening}
                onChange={(e) => setMeterForm((f) => ({ ...f, opening: e.target.value }))}
              />
            </WorkspaceField>
            <WorkspaceField label="Closing (kWh)">
              <WorkspaceInput
                type="number"
                min={0}
                step={0.01}
                required
                value={meterForm.closing}
                onChange={(e) => setMeterForm((f) => ({ ...f, closing: e.target.value }))}
              />
            </WorkspaceField>
            <div className="flex gap-2 pt-2">
              <WorkspaceBtn type="submit" className="flex-1" disabled={addMeter.isPending}>
                {addMeter.isPending ? 'Saving…' : 'Update invoice'}
              </WorkspaceBtn>
              <WorkspaceBtn type="button" variant="secondary" onClick={() => setMeterInvoice(null)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </form>
        </div>
      )}

      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              pay.mutate();
            }}
          >
            <h2 className="font-semibold">Record payment</h2>
            <p className="text-sm text-slate-500">
              {payModal.invoiceNo} · balance {formatInr(payModal.balanceDue)}
            </p>
            <WorkspaceField label="Amount (₹)">
              <WorkspaceInput
                required
                type="number"
                min={0.01}
                step={0.01}
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
              />
            </WorkspaceField>
            <WorkspaceField label="Method">
              <select
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
              >
                {['UPI', 'NEFT', 'CASH', 'CHEQUE', 'CARD', 'RTGS'].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </WorkspaceField>
            <WorkspaceField label="Reference / UTR">
              <WorkspaceInput
                value={payForm.reference}
                onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
              />
            </WorkspaceField>
            <div className="flex gap-2 pt-2">
              <WorkspaceBtn type="submit" disabled={pay.isPending} className="flex-1">
                Save payment
              </WorkspaceBtn>
              <WorkspaceBtn type="button" variant="secondary" onClick={() => setPayModal(null)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </form>
        </div>
      )}

      {editModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <form
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              updateInv.mutate();
            }}
          >
            <h2 className="text-lg font-bold">Update invoice</h2>
            <p className="mt-1 text-sm text-slate-500">
              {editModal.invoiceNo} · {editModal.lesseeName}
            </p>
            <div className="mt-4 space-y-3">
              <WorkspaceField label="Due date">
                <WorkspaceInput
                  type="date"
                  value={editForm.dueDate}
                  onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="Tenant mobile (on invoice)">
                <WorkspaceInput
                  value={editForm.lesseeMobile}
                  onChange={(e) => setEditForm({ ...editForm, lesseeMobile: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="Billing address (on invoice)">
                <WorkspaceTextarea
                  rows={3}
                  value={editForm.lesseeAddress}
                  onChange={(e) => setEditForm({ ...editForm, lesseeAddress: e.target.value })}
                />
              </WorkspaceField>
              <WorkspaceField label="Notes">
                <WorkspaceTextarea
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                />
              </WorkspaceField>
            </div>
            <div className="mt-6 flex gap-2">
              <WorkspaceBtn type="submit" className="flex-1" disabled={updateInv.isPending}>
                {updateInv.isPending ? 'Saving…' : 'Save changes'}
              </WorkspaceBtn>
              <WorkspaceBtn type="button" variant="secondary" onClick={() => setEditModal(null)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </form>
        </div>
      )}

      {regenModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold">Regenerate invoice</h2>
            <p className="mt-1 text-sm text-slate-500">
              {regenModal.invoiceNo} · rebuild lines from lease · amounts recalculated
            </p>
            {(regenModal.invoiceCategory === 'POWER' || regenModal.hasPowerLine) && (
              <div className="mt-4 space-y-3">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Power meter (optional)
                </p>
                <WorkspaceFormGrid className="gap-3">
                  <WorkspaceField label="Opening (kWh)">
                    <WorkspaceInput
                      type="number"
                      min={0}
                      step={0.01}
                      value={regenForm.opening}
                      onChange={(e) => setRegenForm({ ...regenForm, opening: e.target.value })}
                    />
                  </WorkspaceField>
                  <WorkspaceField label="Closing (kWh)">
                    <WorkspaceInput
                      type="number"
                      min={0}
                      step={0.01}
                      value={regenForm.closing}
                      onChange={(e) => setRegenForm({ ...regenForm, closing: e.target.value })}
                    />
                  </WorkspaceField>
                </WorkspaceFormGrid>
                <WorkspaceField label="Or units directly">
                  <WorkspaceInput
                    type="number"
                    min={0}
                    step={0.01}
                    placeholder="kWh"
                    value={regenForm.powerUnits}
                    onChange={(e) => setRegenForm({ ...regenForm, powerUnits: e.target.value })}
                  />
                </WorkspaceField>
              </div>
            )}
            <div className="mt-6 flex gap-2">
              <WorkspaceBtn
                className="flex-1"
                disabled={regenInv.isPending}
                onClick={() => {
                  if (
                    !confirm(
                      'Rebuild invoice from lease terms? Amounts and GST will be recalculated.',
                    )
                  ) {
                    return;
                  }
                  regenInv.mutate();
                }}
              >
                {regenInv.isPending ? 'Regenerating…' : 'Regenerate'}
              </WorkspaceBtn>
              <WorkspaceBtn variant="secondary" onClick={() => setRegenModal(null)}>
                Cancel
              </WorkspaceBtn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
