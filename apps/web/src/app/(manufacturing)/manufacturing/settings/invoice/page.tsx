'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { cn } from '@/lib/utils';
import { MfgDevDataWipePanel } from '@/features/manufacturing/settings/mfg-dev-data-wipe-panel';

function MfgTextarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'block w-full min-h-[80px] rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20',
        className,
      )}
      {...props}
    />
  );
}

type PrintLayout = 'A4_PORTRAIT' | 'A4_LANDSCAPE' | 'A5_PORTRAIT' | 'A5_LANDSCAPE';

type GstTreatment = 'INCLUSIVE' | 'EXCLUSIVE';

type InvoiceConfig = {
  supplyBillLayout: PrintLayout;
  gstInvoiceLayout: PrintLayout;
  gatePassLayout: PrintLayout;
  defaultGstTreatment: GstTreatment;
  allowGstInvoiceOnCredit: boolean;
  showBankOnSupplyBill: boolean;
  showQrOnSupplyBill: boolean;
  supplyBillLegalNote: string;
  gstInvoiceLegalNote: string;
  gatePassFooterNote: string;
};

type FormState = {
  logoUrl: string;
  invoiceStampUrl: string;
  invoiceSignatureUrl: string;
  authorizedSignatoryName: string;
  invoiceTermsNote: string;
  invoiceFooterNote: string;
  bankBranch: string;
  bankUpi: string;
  bankAccountHolder: string;
  invoiceConfig: InvoiceConfig;
};

const LAYOUT_OPTIONS: { value: PrintLayout; label: string }[] = [
  { value: 'A4_PORTRAIT', label: 'A4 — Portrait (vertical)' },
  { value: 'A4_LANDSCAPE', label: 'A4 — Landscape (horizontal)' },
  { value: 'A5_PORTRAIT', label: 'A5 — Portrait (vertical)' },
  { value: 'A5_LANDSCAPE', label: 'A5 — Landscape (horizontal)' },
];

const DEFAULT_CONFIG: InvoiceConfig = {
  supplyBillLayout: 'A5_LANDSCAPE',
  gstInvoiceLayout: 'A5_LANDSCAPE',
  gatePassLayout: 'A5_PORTRAIT',
  defaultGstTreatment: 'INCLUSIVE',
  allowGstInvoiceOnCredit: false,
  showBankOnSupplyBill: true,
  showQrOnSupplyBill: true,
  supplyBillLegalNote:
    'This is a SUPPLY BILL / DELIVERY NOTE — not a Tax Invoice under GST. Goods dispatched against this document. GST Tax Invoice issued separately as per company policy.',
  gstInvoiceLegalNote: 'Tax Invoice issued under Section 31 of the CGST Act, 2017. E. & O.E.',
  gatePassFooterNote:
    'Authorized exit — scan verified at gate. Goods once exited are not returnable without RGP.',
};

function parseConfig(raw: unknown): InvoiceConfig {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const layout = (v: unknown, d: PrintLayout) =>
    typeof v === 'string' && LAYOUT_OPTIONS.some((x) => x.value === v) ? (v as PrintLayout) : d;
  const pickGst = (v: unknown, d: GstTreatment) =>
    v === 'INCLUSIVE' || v === 'EXCLUSIVE' ? (v as GstTreatment) : d;
  return {
    supplyBillLayout: layout(o.supplyBillLayout, DEFAULT_CONFIG.supplyBillLayout),
    gstInvoiceLayout: layout(o.gstInvoiceLayout, DEFAULT_CONFIG.gstInvoiceLayout),
    gatePassLayout: layout(o.gatePassLayout, DEFAULT_CONFIG.gatePassLayout),
    defaultGstTreatment: pickGst(o.defaultGstTreatment, DEFAULT_CONFIG.defaultGstTreatment),
    allowGstInvoiceOnCredit: o.allowGstInvoiceOnCredit === true,
    showBankOnSupplyBill: o.showBankOnSupplyBill !== false,
    showQrOnSupplyBill: o.showQrOnSupplyBill !== false,
    supplyBillLegalNote:
      typeof o.supplyBillLegalNote === 'string' && o.supplyBillLegalNote.trim()
        ? o.supplyBillLegalNote
        : DEFAULT_CONFIG.supplyBillLegalNote,
    gstInvoiceLegalNote:
      typeof o.gstInvoiceLegalNote === 'string' && o.gstInvoiceLegalNote.trim()
        ? o.gstInvoiceLegalNote
        : DEFAULT_CONFIG.gstInvoiceLegalNote,
    gatePassFooterNote:
      typeof o.gatePassFooterNote === 'string' && o.gatePassFooterNote.trim()
        ? o.gatePassFooterNote
        : DEFAULT_CONFIG.gatePassFooterNote,
  };
}

function AssetUpload({
  label,
  hint,
  url,
  onUploaded,
  onClear,
}: {
  label: string;
  hint?: string;
  url: string;
  onUploaded: (url: string) => void;
  onClear: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const { urls } = await manufacturingApi.uploadInvoiceAssets([file]);
      if (urls[0]) {
        onUploaded(urls[0]);
        toast.success(`${label} uploaded`);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-stone-700">{label}</p>
      {hint ? <p className="text-2xs text-stone-500">{hint}</p> : null}
      {url ? (
        <div className="flex items-center gap-3">
          <div className="relative h-16 w-28 rounded border border-stone-200 bg-white overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={resolveUploadMediaUrl(url)} alt={label} className="h-full w-full object-contain" />
          </div>
          <MfgBtn size="sm" variant="secondary" onClick={onClear}>Remove</MfgBtn>
        </div>
      ) : (
        <label className="inline-flex cursor-pointer items-center rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-50">
          {busy ? 'Uploading…' : 'Upload image'}
          <input type="file" accept="image/*" className="hidden" onChange={onPick} disabled={busy} />
        </label>
      )}
    </div>
  );
}

export default function InvoiceSettingsPage() {
  const qc = useQueryClient();
  const settingsQ = useQuery({
    queryKey: ['mfg-settings'],
    queryFn: manufacturingApi.settings,
  });

  const [form, setForm] = useState<FormState>({
    logoUrl: '',
    invoiceStampUrl: '',
    invoiceSignatureUrl: '',
    authorizedSignatoryName: '',
    invoiceTermsNote: '',
    invoiceFooterNote: '',
    bankBranch: '',
    bankUpi: '',
    bankAccountHolder: '',
    invoiceConfig: DEFAULT_CONFIG,
  });

  useEffect(() => {
    const s = settingsQ.data?.settings as Record<string, unknown> | undefined;
    if (!s) return;
    setForm({
      logoUrl: String(s.logoUrl ?? ''),
      invoiceStampUrl: String(s.invoiceStampUrl ?? ''),
      invoiceSignatureUrl: String(s.invoiceSignatureUrl ?? ''),
      authorizedSignatoryName: String(s.authorizedSignatoryName ?? ''),
      invoiceTermsNote: String(s.invoiceTermsNote ?? ''),
      invoiceFooterNote: String(s.invoiceFooterNote ?? ''),
      bankBranch: String(s.bankBranch ?? ''),
      bankUpi: String(s.bankUpi ?? ''),
      bankAccountHolder: String(s.bankAccountHolder ?? ''),
      invoiceConfig: parseConfig(s.invoiceConfig),
    });
  }, [settingsQ.data]);

  const save = useMutation({
    mutationFn: () => manufacturingApi.updateSettings(form),
    onSuccess: () => {
      toast.success('Invoice settings saved');
      qc.invalidateQueries({ queryKey: ['mfg-settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const setCfg = (patch: Partial<InvoiceConfig>) =>
    setForm((f) => ({ ...f, invoiceConfig: { ...f.invoiceConfig, ...patch } }));

  return (
    <div className="space-y-4 max-w-3xl">
      <MfgPageHeader
        eyebrow="Masters & setup"
        title="Group print templates"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Group print templates' },
        ]}
        subtitle="Default layouts, footers & bank for all companies in the group — GSTIN comes from each legal entity"
      />

      <MfgCard padding="sm" className="bg-stone-50 border-stone-200 space-y-2">
        <p className="text-sm font-semibold text-stone-900">Who sets what?</p>
        <ul className="text-xs text-stone-600 space-y-1 list-disc pl-4">
          <li>
            <strong>This page (group)</strong> — A5/A4 layout, legal footers, stamp, default bank, document rules
          </li>
          <li>
            <strong>Group structure</strong> — Legal entity GSTIN, name &amp; address on tax invoices
          </li>
          <li>
            <strong>Retail branch → Settings → Invoice</strong> — Counter shop name &amp; 80mm receipt header only
          </li>
        </ul>
      </MfgCard>

      <MfgCard padding="sm" className="bg-emerald-50/50 border-emerald-200 space-y-2">
        <p className="text-sm font-semibold text-emerald-950">Document types (ERP standard)</p>
        <ul className="text-xs text-stone-600 space-y-1 list-disc pl-4">
          <li>
            <strong>Supply Bill</strong> — delivery note / challan at dispatch. Not a tax invoice.
            Used with gate pass &amp; credit collection.
          </li>
          <li>
            <strong>GST Tax Invoice</strong> — final statutory invoice (Section 31). Issued on full
            payment, or on account for B2B when enabled below.
          </li>
          <li>
            <strong>Gate Pass</strong> — exit authorization with QR scan at security.
          </li>
        </ul>
      </MfgCard>

      <MfgCard padding="sm" className="space-y-4">
        <p className="text-sm font-semibold text-stone-900">Default print layout</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <MfgField label="Supply bill">
            <MfgSelect
              value={form.invoiceConfig.supplyBillLayout}
              onChange={(e) => setCfg({ supplyBillLayout: e.target.value as PrintLayout })}
            >
              {LAYOUT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="GST tax invoice">
            <MfgSelect
              value={form.invoiceConfig.gstInvoiceLayout}
              onChange={(e) => setCfg({ gstInvoiceLayout: e.target.value as PrintLayout })}
            >
              {LAYOUT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </MfgSelect>
          </MfgField>
          <MfgField label="Gate pass">
            <MfgSelect
              value={form.invoiceConfig.gatePassLayout}
              onChange={(e) => setCfg({ gatePassLayout: e.target.value as PrintLayout })}
            >
              {LAYOUT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </MfgSelect>
          </MfgField>
        </div>
      </MfgCard>

      <MfgCard padding="sm" className="space-y-4">
        <p className="text-sm font-semibold text-stone-900">Billing &amp; supply bill options</p>
        <MfgField
          label="Default GST basis (all new sales)"
          hint="Set once here — billing screen will not ask again. Applies to supply bill & tax invoice."
        >
          <div className="inline-flex rounded border border-stone-300 bg-white text-sm font-medium">
            {(['EXCLUSIVE', 'INCLUSIVE'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setCfg({ defaultGstTreatment: opt })}
                className={cn(
                  'px-3 py-1.5 border-r border-stone-300 last:border-r-0',
                  form.invoiceConfig.defaultGstTreatment === opt
                    ? 'bg-stone-800 text-white'
                    : 'text-stone-600 hover:bg-stone-50',
                )}
              >
                {opt === 'EXCLUSIVE' ? 'Excl. GST (taxable + GST)' : 'Incl. GST (MRP style)'}
              </button>
            ))}
          </div>
        </MfgField>
        <label className="flex items-start gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            className="mt-1"
            checked={form.invoiceConfig.allowGstInvoiceOnCredit}
            onChange={(e) => setCfg({ allowGstInvoiceOnCredit: e.target.checked })}
          />
          <span>
            <strong>Allow GST tax invoice on account</strong>
            <span className="block text-xs text-stone-500">
              B2B customers can receive tax invoice before full payment (credit terms).
            </span>
          </span>
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={form.invoiceConfig.showBankOnSupplyBill}
            onChange={(e) => setCfg({ showBankOnSupplyBill: e.target.checked })}
          />
          Show bank details on supply bill
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={form.invoiceConfig.showQrOnSupplyBill}
            onChange={(e) => setCfg({ showQrOnSupplyBill: e.target.checked })}
          />
          Show gate QR on supply bill
        </label>
      </MfgCard>

      <MfgCard padding="sm" className="space-y-4">
        <p className="text-sm font-semibold text-stone-900">Bank details (on invoices)</p>
        <p className="text-xs text-stone-500">
          Account name, bank, IFSC from Company setup. Add branch &amp; UPI here.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <MfgField label="Account holder name">
            <MfgInput
              value={form.bankAccountHolder}
              onChange={(e) => setForm((f) => ({ ...f, bankAccountHolder: e.target.value }))}
            />
          </MfgField>
          <MfgField label="Branch">
            <MfgInput
              value={form.bankBranch}
              onChange={(e) => setForm((f) => ({ ...f, bankBranch: e.target.value }))}
            />
          </MfgField>
          <MfgField
            label="UPI ID"
            hint="Shown on invoices with scan-to-pay QR (amount pre-filled for balance due)"
          >
            <MfgInput
              value={form.bankUpi}
              onChange={(e) => setForm((f) => ({ ...f, bankUpi: e.target.value }))}
              placeholder="business@paytm or merchant@upi"
            />
          </MfgField>
        </div>
      </MfgCard>

      <MfgCard padding="sm" className="space-y-4">
        <p className="text-sm font-semibold text-stone-900">Terms, footer &amp; legal notes</p>
        <MfgField label="Terms &amp; conditions (printed on tax invoice)">
          <MfgTextarea
            rows={4}
            value={form.invoiceTermsNote}
            onChange={(e) => setForm((f) => ({ ...f, invoiceTermsNote: e.target.value }))}
            placeholder="Payment within 15 days. Interest @18% p.a. on overdue..."
          />
        </MfgField>
        <MfgField label="Footer note (all documents)">
          <MfgInput
            value={form.invoiceFooterNote}
            onChange={(e) => setForm((f) => ({ ...f, invoiceFooterNote: e.target.value }))}
          />
        </MfgField>
        <MfgField label="Supply bill legal line">
          <MfgTextarea
            rows={2}
            value={form.invoiceConfig.supplyBillLegalNote}
            onChange={(e) => setCfg({ supplyBillLegalNote: e.target.value })}
          />
        </MfgField>
        <MfgField label="GST invoice legal line">
          <MfgInput
            value={form.invoiceConfig.gstInvoiceLegalNote}
            onChange={(e) => setCfg({ gstInvoiceLegalNote: e.target.value })}
          />
        </MfgField>
        <MfgField label="Gate pass footer">
          <MfgInput
            value={form.invoiceConfig.gatePassFooterNote}
            onChange={(e) => setCfg({ gatePassFooterNote: e.target.value })}
          />
        </MfgField>
      </MfgCard>

      <MfgCard padding="sm" className="space-y-4">
        <p className="text-sm font-semibold text-stone-900">Logo, stamp &amp; signature</p>
        <div className="grid gap-6 sm:grid-cols-3">
          <AssetUpload
            label="Company logo"
            url={form.logoUrl}
            onUploaded={(url) => setForm((f) => ({ ...f, logoUrl: url }))}
            onClear={() => setForm((f) => ({ ...f, logoUrl: '' }))}
          />
          <AssetUpload
            label="Company stamp"
            hint="Round seal on invoice"
            url={form.invoiceStampUrl}
            onUploaded={(url) => setForm((f) => ({ ...f, invoiceStampUrl: url }))}
            onClear={() => setForm((f) => ({ ...f, invoiceStampUrl: '' }))}
          />
          <AssetUpload
            label="Authorized signature"
            url={form.invoiceSignatureUrl}
            onUploaded={(url) => setForm((f) => ({ ...f, invoiceSignatureUrl: url }))}
            onClear={() => setForm((f) => ({ ...f, invoiceSignatureUrl: '' }))}
          />
        </div>
        <MfgField label="Signatory name">
          <MfgInput
            value={form.authorizedSignatoryName}
            onChange={(e) => setForm((f) => ({ ...f, authorizedSignatoryName: e.target.value }))}
            placeholder="For Director / Proprietor"
          />
        </MfgField>
      </MfgCard>

      <div className="flex justify-end pb-8">
        <MfgBtn onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save invoice settings'}
        </MfgBtn>
      </div>

      <MfgDevDataWipePanel />
    </div>
  );
}
