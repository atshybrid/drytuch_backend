'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileUp,
  Plus,
  ScanLine,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { usePrimaryFactoryWarehouses } from '@/features/manufacturing/warehouses/use-primary-factory-warehouses';
import { ApiError } from '@/lib/api/client';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { formatInr } from '@/lib/utils';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgKpiGrid,
  MfgPageHeader,
  MfgTabs,
} from '@/components/manufacturing/manufacturing-ui';

type PurchaseLine = {
  key: string;
  variantId: string;
  productName: string;
  quantity: string;
  rate: string;
  gstPercent: string;
};

type Purchase = {
  id: string;
  purchaseNo: string;
  supplierName?: string | null;
  invoiceDate: string;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  approvalStatus?: string;
  paymentTiming?: string | null;
  dueDate?: string | null;
  balanceDue?: number | null;
  ocrConfidence?: number | null;
  documentUrl?: string | null;
};

type Product = {
  id: string;
  name: string;
  defaultVariantId: string | null;
};

type Vendor = { id: string; displayName: string; paymentTermsDays?: number };

function emptyLine(): PurchaseLine {
  return {
    key: Math.random().toString(36).slice(2),
    variantId: '',
    productName: '',
    quantity: '',
    rate: '',
    gstPercent: '18',
  };
}

export default function ManufacturingProcurementPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'entry' | 'due' | 'history'>('entry');
  const [showForm, setShowForm] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [documentUrl, setDocumentUrl] = useState('');
  const [documentFileName, setDocumentFileName] = useState('');
  const [requiresApproval, setRequiresApproval] = useState(false);

  const [header, setHeader] = useState({
    supplierId: '',
    supplierName: '',
    supplierGstin: '',
    invoiceNo: '',
    invoiceDate: new Date().toISOString().slice(0, 10),
    warehouseId: '',
    paymentTiming: 'CREDIT' as 'PAID' | 'CREDIT',
    paymentMode: 'BANK' as 'CASH' | 'BANK' | 'UPI' | 'CHEQUE',
    creditDays: '30',
    amountPaid: '',
    notes: '',
  });
  const [lines, setLines] = useState<PurchaseLine[]>([emptyLine()]);

  const purchasesQ = useQuery({
    queryKey: ['mfg-procurement'],
    queryFn: manufacturingApi.procurement,
  });
  const dueQ = useQuery({
    queryKey: ['mfg-procurement-due'],
    queryFn: manufacturingApi.procurementDuePayables,
  });
  const vendorsQ = useQuery({ queryKey: ['mfg-vendors'], queryFn: manufacturingApi.vendors });
  const { warehouses } = usePrimaryFactoryWarehouses();
  const rawQ = useQuery({
    queryKey: ['mfg-products-raw'],
    queryFn: () => manufacturingApi.products({ kind: 'RAW_MATERIAL' }),
  });

  const purchases = (purchasesQ.data?.purchases ?? []) as Purchase[];
  const dueRows = dueQ.data?.rows ?? [];
  const dueSummary = dueQ.data?.summary;
  const vendors = (vendorsQ.data?.vendors ?? []) as Vendor[];
  const rawProducts = (rawQ.data?.products ?? []) as Product[];

  const variantOptions = useMemo(
    () =>
      rawProducts
        .filter((p) => p.defaultVariantId)
        .map((p) => ({ variantId: p.defaultVariantId!, name: p.name })),
    [rawProducts],
  );

  const lineTotals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    for (const l of lines) {
      const qty = Number(l.quantity) || 0;
      const rate = Number(l.rate) || 0;
      const gst = Number(l.gstPercent) || 0;
      const base = qty * rate;
      subtotal += base;
      tax += base * gst / 100;
    }
    return { subtotal, tax, grandTotal: subtotal + tax };
  }, [lines]);

  const pendingApprovals = purchases.filter((p) => p.approvalStatus === 'PENDING_VERIFY');

  const resetForm = () => {
    setHeader({
      supplierId: '',
      supplierName: '',
      supplierGstin: '',
      invoiceNo: '',
      invoiceDate: new Date().toISOString().slice(0, 10),
      warehouseId: '',
      paymentTiming: 'CREDIT',
      paymentMode: 'BANK',
      creditDays: '30',
      amountPaid: '',
      notes: '',
    });
    setLines([emptyLine()]);
    setOcrConfidence(null);
    setDocumentUrl('');
    setDocumentFileName('');
    setRequiresApproval(false);
  };

  const create = useMutation({
    mutationFn: () => {
      const validLines = lines.filter((l) => l.variantId && Number(l.quantity) > 0);
      if (!validLines.length) throw new Error('Add at least one line item');
      const gstPercent =
        validLines.reduce((s, l) => s + Number(l.gstPercent || 0), 0) / validLines.length;
      return manufacturingApi.createProcurement({
        supplierId: header.supplierId || undefined,
        supplierName: header.supplierName || undefined,
        supplierGstin: header.supplierGstin || undefined,
        invoiceNo: header.invoiceNo || undefined,
        invoiceDate: header.invoiceDate,
        warehouseId: header.warehouseId,
        gstPercent,
        paymentTiming: header.paymentTiming,
        paymentMode: header.paymentTiming === 'PAID' ? header.paymentMode : undefined,
        creditDays: header.paymentTiming === 'CREDIT' ? Number(header.creditDays) || 0 : undefined,
        amountPaid:
          header.paymentTiming === 'CREDIT' && header.amountPaid
            ? Number(header.amountPaid)
            : undefined,
        requiresApproval,
        documentUrl: documentUrl || undefined,
        ocrConfidence: ocrConfidence ?? undefined,
        entrySource: ocrConfidence != null ? 'AI_SCAN' : 'MANUAL',
        notes: header.notes || undefined,
        lines: validLines.map((l) => ({
          tenantProductVariantId: l.variantId,
          quantity: Number(l.quantity),
          rate: Number(l.rate),
        })),
      });
    },
    onSuccess: (data) => {
      const res = data as { approvalStatus?: string; purchaseNo?: string };
      if (res.approvalStatus === 'PENDING_VERIFY') {
        toast.success(`Purchase ${res.purchaseNo} saved for verification`);
      } else {
        toast.success(`Purchase ${res.purchaseNo} recorded · stock & ledger updated`);
      }
      resetForm();
      setShowForm(true);
      setTab('history');
      qc.invalidateQueries({ queryKey: ['mfg-procurement'] });
      qc.invalidateQueries({ queryKey: ['mfg-procurement-due'] });
      qc.invalidateQueries({ queryKey: ['mfg-inventory'] });
      qc.invalidateQueries({ queryKey: ['mfg-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed to save purchase'),
  });

  const approve = useMutation({
    mutationFn: (id: string) => manufacturingApi.approveProcurement(id),
    onSuccess: () => {
      toast.success('Purchase approved · stock & vendor ledger posted');
      qc.invalidateQueries({ queryKey: ['mfg-procurement'] });
      qc.invalidateQueries({ queryKey: ['mfg-procurement-due'] });
      qc.invalidateQueries({ queryKey: ['mfg-inventory'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Approval failed'),
  });

  const handleDocumentAttachOnly = async (file: File) => {
    setAttaching(true);
    try {
      const doc = await manufacturingApi.uploadProcurementDocument(file);
      if (doc.url) {
        setDocumentUrl(doc.url);
        setDocumentFileName(file.name);
      }
      setShowForm(true);
      setTab('entry');
      toast.success('Bill attached — complete purchase details below');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Upload failed');
    } finally {
      setAttaching(false);
    }
  };

  const handleBillUpload = async (file: File) => {
    setScanning(true);
    try {
      const doc = await manufacturingApi.uploadProcurementDocument(file);
      if (doc.url) {
        setDocumentUrl(doc.url);
        setDocumentFileName(file.name);
      }

      const draft = await manufacturingApi.scanProcurementInvoice(file);
      const confidence = Number(draft.confidence ?? 0);
      setOcrConfidence(confidence);
      setRequiresApproval(confidence < 0.85);

      setHeader((h) => ({
        ...h,
        supplierId: String(draft.matchedVendorId ?? h.supplierId),
        supplierName: String(draft.matchedVendorName ?? draft.vendorName ?? h.supplierName),
        supplierGstin: String(draft.vendorGstin ?? h.supplierGstin),
        invoiceNo: String(draft.invoiceNo ?? h.invoiceNo),
        invoiceDate: String(draft.invoiceDate ?? h.invoiceDate).slice(0, 10),
      }));

      const draftLines = (draft.lines as Array<Record<string, unknown>>) ?? [];
      if (draftLines.length) {
        setLines(
          draftLines.map((l) => ({
            key: Math.random().toString(36).slice(2),
            variantId: String(l.matchedVariantId ?? ''),
            productName: String(l.matchedProductName ?? l.productName ?? ''),
            quantity: String(l.qty ?? ''),
            rate: String(l.rate ?? l.amount ?? ''),
            gstPercent: '18',
          })),
        );
      }
      toast.success(`Bill scanned (${Math.round(confidence * 100)}% confidence) — verify & approve`);
      setShowForm(true);
      setTab('entry');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'OCR scan failed');
    } finally {
      setScanning(false);
    }
  };

  const onVendorChange = (vendorId: string) => {
    const v = vendors.find((x) => x.id === vendorId);
    setHeader((h) => ({
      ...h,
      supplierId: vendorId,
      creditDays: String(v?.paymentTermsDays ?? h.creditDays),
    }));
  };

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Procurement"
        title="Purchase desk"
        subtitle="GST-compliant purchases · vendor ledger · OCR bills · credit reminders"
        action={
          <MfgBtn
            onClick={() => {
              setTab('entry');
              setShowForm(true);
            }}
          >
            <Plus size={16} className="mr-1" /> New purchase
          </MfgBtn>
        }
      />

      <MfgKpiGrid
        items={[
          { label: 'Due payables', value: formatInr(dueSummary?.totalDue ?? 0), tone: 'warn' },
          { label: 'Overdue bills', value: dueSummary?.overdueCount ?? 0, tone: 'critical' },
          { label: 'Pending verify', value: pendingApprovals.length, tone: 'default' },
          { label: 'This month', value: purchases.length, tone: 'ok' },
        ]}
      />

      <MfgTabs
        tabs={[
          { id: 'entry', label: 'New entry' },
          { id: 'due', label: `Due payments (${dueRows.length})` },
          { id: 'history', label: 'History' },
        ]}
        active={tab}
        onChange={(id) => setTab(id as 'entry' | 'due' | 'history')}
      />

      {tab === 'entry' ? (
        <div className="space-y-4">
          <MfgCard className="border-dashed border-amber-300 bg-amber-50/40">
            <div className="flex flex-col gap-4">
              <div>
                <p className="flex items-center gap-2 font-semibold text-amber-950">
                  <FileUp size={18} /> Vendor bill — PDF or image
                </p>
                <p className="mt-1 text-xs text-amber-900/80">
                  Attach invoice to purchase record. Use <strong>AI scan</strong> to auto-fill lines, or{' '}
                  <strong>attach only</strong> when entering manually.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-amber-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-950">
                  <ScanLine size={16} />
                  {scanning ? 'Scanning…' : 'AI scan bill'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    disabled={scanning || attaching}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleBillUpload(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-amber-800 bg-white px-4 py-2.5 text-sm font-semibold text-amber-950 hover:bg-amber-100">
                  <FileUp size={16} />
                  {attaching ? 'Uploading…' : 'Attach only'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    disabled={scanning || attaching}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleDocumentAttachOnly(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                {!showForm ? (
                  <MfgBtn variant="secondary" onClick={() => setShowForm(true)}>
                    Enter manually (no bill)
                  </MfgBtn>
                ) : null}
              </div>
              {documentUrl ? (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm">
                  <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />
                  <span className="text-emerald-900 font-medium truncate">
                    {documentFileName || 'Bill attached'}
                  </span>
                  <a
                    href={resolveUploadMediaUrl(documentUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-emerald-800 underline"
                  >
                    View file
                  </a>
                  <button
                    type="button"
                    className="text-xs text-red-600 underline"
                    onClick={() => {
                      setDocumentUrl('');
                      setDocumentFileName('');
                    }}
                  >
                    Remove
                  </button>
                </div>
              ) : null}
              {ocrConfidence != null ? (
                <p className="text-xs font-medium text-amber-900">
                  OCR confidence: {Math.round(ocrConfidence * 100)}%
                  {ocrConfidence < 0.85 ? ' — approval required before stock post' : ''}
                </p>
              ) : null}
            </div>
          </MfgCard>

          {showForm ? (
          <MfgCard className="space-y-5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">Invoice & vendor</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <MfgField label="Vendor (ledger)">
                  <select
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                    value={header.supplierId}
                    onChange={(e) => onVendorChange(e.target.value)}
                  >
                    <option value="">— Select vendor —</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>{v.displayName}</option>
                    ))}
                  </select>
                </MfgField>
                <MfgField label="Supplier name (if not in list)">
                  <MfgInput
                    value={header.supplierName}
                    onChange={(e) => setHeader((h) => ({ ...h, supplierName: e.target.value }))}
                  />
                </MfgField>
                <MfgField label="Vendor GSTIN">
                  <MfgInput
                    value={header.supplierGstin}
                    onChange={(e) => setHeader((h) => ({ ...h, supplierGstin: e.target.value }))}
                    placeholder="29AAAAA0000A1Z5"
                  />
                </MfgField>
                <MfgField label="Supplier invoice no">
                  <MfgInput
                    value={header.invoiceNo}
                    onChange={(e) => setHeader((h) => ({ ...h, invoiceNo: e.target.value }))}
                  />
                </MfgField>
                <MfgField label="Invoice date">
                  <MfgInput
                    type="date"
                    value={header.invoiceDate}
                    onChange={(e) => setHeader((h) => ({ ...h, invoiceDate: e.target.value }))}
                  />
                </MfgField>
                <MfgField label="Warehouse">
                  <select
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                    value={header.warehouseId}
                    onChange={(e) => setHeader((h) => ({ ...h, warehouseId: e.target.value }))}
                  >
                    <option value="">— Select —</option>
                    {warehouses.map((w: { id: string; name: string }) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </MfgField>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">Line items</h3>
                <MfgBtn variant="secondary" size="sm" onClick={() => setLines((r) => [...r, emptyLine()])}>
                  <Plus size={14} className="mr-1" /> Add line
                </MfgBtn>
              </div>
              <div className="mt-3 space-y-2">
                {lines.map((line, idx) => (
                  <div
                    key={line.key}
                    className="grid gap-2 rounded-xl border border-stone-200 bg-stone-50/50 p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-4">
                      <MfgField label="Raw material">
                        <select
                          className="w-full rounded-lg border border-stone-200 px-2 py-1.5 text-sm"
                          value={line.variantId}
                          onChange={(e) => {
                            const opt = variantOptions.find((o) => o.variantId === e.target.value);
                            setLines((rows) =>
                              rows.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      variantId: e.target.value,
                                      productName: opt?.name ?? r.productName,
                                    }
                                  : r,
                              ),
                            );
                          }}
                        >
                          <option value="">— Select —</option>
                          {variantOptions.map((o) => (
                            <option key={o.variantId} value={o.variantId}>{o.name}</option>
                          ))}
                        </select>
                      </MfgField>
                    </div>
                    <div className="sm:col-span-2">
                      <MfgField label="Qty">
                        <MfgInput
                          type="number"
                          value={line.quantity}
                          onChange={(e) =>
                            setLines((rows) =>
                              rows.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)),
                            )
                          }
                        />
                      </MfgField>
                    </div>
                    <div className="sm:col-span-2">
                      <MfgField label="Rate (ex-GST)">
                        <MfgInput
                          type="number"
                          value={line.rate}
                          onChange={(e) =>
                            setLines((rows) =>
                              rows.map((r, i) => (i === idx ? { ...r, rate: e.target.value } : r)),
                            )
                          }
                        />
                      </MfgField>
                    </div>
                    <div className="sm:col-span-2">
                      <MfgField label="GST %">
                        <MfgInput
                          type="number"
                          value={line.gstPercent}
                          onChange={(e) =>
                            setLines((rows) =>
                              rows.map((r, i) => (i === idx ? { ...r, gstPercent: e.target.value } : r)),
                            )
                          }
                        />
                      </MfgField>
                    </div>
                    <div className="flex items-end sm:col-span-2">
                      {lines.length > 1 ? (
                        <button
                          type="button"
                          className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                          onClick={() => setLines((rows) => rows.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={16} />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-4 text-sm tabular-nums">
                <span>Subtotal {formatInr(lineTotals.subtotal)}</span>
                <span>GST {formatInr(lineTotals.tax)}</span>
                <span className="font-bold text-emerald-900">Total {formatInr(lineTotals.grandTotal)}</span>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">Payment & ledger</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <MfgField label="Payment type">
                  <select
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                    value={header.paymentTiming}
                    onChange={(e) =>
                      setHeader((h) => ({
                        ...h,
                        paymentTiming: e.target.value as 'PAID' | 'CREDIT',
                      }))
                    }
                  >
                    <option value="CREDIT">Credit (vendor payable)</option>
                    <option value="PAID">Paid now</option>
                  </select>
                </MfgField>
                {header.paymentTiming === 'PAID' ? (
                  <MfgField label="Payment mode">
                    <select
                      className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                      value={header.paymentMode}
                      onChange={(e) =>
                        setHeader((h) => ({
                          ...h,
                          paymentMode: e.target.value as 'CASH' | 'BANK' | 'UPI' | 'CHEQUE',
                        }))
                      }
                    >
                      <option value="CASH">Cash</option>
                      <option value="BANK">Bank transfer</option>
                      <option value="UPI">UPI</option>
                      <option value="CHEQUE">Cheque</option>
                    </select>
                  </MfgField>
                ) : (
                  <>
                    <MfgField label="Credit period (days)">
                      <MfgInput
                        type="number"
                        value={header.creditDays}
                        onChange={(e) => setHeader((h) => ({ ...h, creditDays: e.target.value }))}
                      />
                    </MfgField>
                    <MfgField label="Advance paid (optional)">
                      <MfgInput
                        type="number"
                        value={header.amountPaid}
                        onChange={(e) => setHeader((h) => ({ ...h, amountPaid: e.target.value }))}
                        placeholder="0"
                      />
                    </MfgField>
                  </>
                )}
                <MfgField label="Notes">
                  <MfgInput
                    value={header.notes}
                    onChange={(e) => setHeader((h) => ({ ...h, notes: e.target.value }))}
                    placeholder="TDS / ITC notes"
                  />
                </MfgField>
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm text-stone-700">
                <input
                  type="checkbox"
                  checked={requiresApproval}
                  onChange={(e) => setRequiresApproval(e.target.checked)}
                />
                Save for manual verify before stock & ledger post
              </label>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-4">
              <MfgBtn
                onClick={() => create.mutate()}
                disabled={
                  create.isPending ||
                  !header.warehouseId ||
                  !lines.some((l) => l.variantId && Number(l.quantity) > 0)
                }
              >
                {requiresApproval ? 'Save for approval' : 'Post purchase'}
              </MfgBtn>
              <MfgBtn variant="secondary" onClick={() => { setShowForm(false); resetForm(); }}>
                Clear form
              </MfgBtn>
            </div>
          </MfgCard>
          ) : null}
        </div>
      ) : null}

      {tab === 'due' ? (
        <MfgCard>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-stone-900">
            <Wallet size={16} /> Payment reminders — credit purchases
          </p>
          {dueRows.length === 0 ? (
            <p className="text-sm text-stone-500">No outstanding vendor payables.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {dueRows.map((row) => (
                <li key={row.purchaseId} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-medium">{row.purchaseNo}</p>
                    <p className="text-stone-500">
                      {row.supplierName ?? 'Vendor'} · Due {new Date(row.dueDate).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-semibold">{formatInr(row.balanceDue)}</p>
                    <p
                      className={`text-2xs font-semibold ${
                        row.reminderStatus === 'OVERDUE'
                          ? 'text-red-600'
                          : row.reminderStatus === 'DUE_TODAY'
                            ? 'text-amber-700'
                            : 'text-stone-500'
                      }`}
                    >
                      {row.reminderStatus === 'OVERDUE'
                        ? `${row.overdueDays} days overdue`
                        : row.reminderStatus === 'DUE_TODAY'
                          ? 'Due today'
                          : 'Upcoming'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </MfgCard>
      ) : null}

      {tab === 'history' ? (
        <MfgCard>
          <p className="mb-3 text-sm font-semibold text-stone-900">Purchase history</p>
          {pendingApprovals.length > 0 ? (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertCircle size={14} /> Pending verification ({pendingApprovals.length})
              </p>
              <ul className="mt-2 space-y-2">
                {pendingApprovals.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>{p.purchaseNo} · {formatInr(p.grandTotal)}</span>
                    <MfgBtn
                      size="sm"
                      onClick={() => approve.mutate(p.id)}
                      disabled={approve.isPending}
                    >
                      <CheckCircle2 size={14} className="mr-1" /> Approve & post
                    </MfgBtn>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {purchases.length === 0 ? (
            <p className="text-sm text-stone-500">No purchases yet.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {purchases.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-medium">{p.purchaseNo}</p>
                    <p className="text-stone-500">
                      {p.supplierName ?? 'Vendor'} · {new Date(p.invoiceDate).toLocaleDateString('en-IN')}
                      {p.paymentTiming === 'CREDIT' && p.dueDate
                        ? ` · Due ${new Date(p.dueDate).toLocaleDateString('en-IN')}`
                        : ''}
                    </p>
                    <p className="text-2xs text-stone-400">
                      {p.approvalStatus === 'PENDING_VERIFY'
                        ? 'Pending verify'
                        : p.paymentTiming === 'PAID'
                          ? 'Paid'
                          : p.balanceDue && p.balanceDue > 0
                            ? `Credit · ${formatInr(p.balanceDue)} due`
                            : 'Credit · settled'}
                      {p.documentUrl ? ' · Bill attached' : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-semibold">{formatInr(p.grandTotal)}</p>
                    <p className="text-2xs text-stone-500">
                      Tax {formatInr(p.taxAmount)} · Base {formatInr(p.subtotal)}
                    </p>
                    {p.documentUrl ? (
                      <a
                        href={resolveUploadMediaUrl(p.documentUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-2xs font-semibold text-emerald-800 underline"
                      >
                        View bill
                      </a>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </MfgCard>
      ) : null}
    </div>
  );
}
