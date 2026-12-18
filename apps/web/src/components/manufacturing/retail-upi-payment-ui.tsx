'use client';

import { FileText, ImageIcon, QrCode, Smartphone } from 'lucide-react';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { cn } from '@/lib/utils';
import {
  classifyRetailUpiPayment,
  formatRetailPaymentRef,
  primaryRetailUpiPayment,
  retailUpiChannelLabel,
  retailUpiChannelShortLabel,
  type RetailBillPaymentRow,
  type RetailUpiPaymentChannel,
  type RetailUpiPaymentFields,
} from '@/features/manufacturing/sales/retail-upi-payment-channel';

function channelStyles(channel: RetailUpiPaymentChannel): string {
  switch (channel) {
    case 'razorpay':
      return 'bg-violet-100 text-violet-900 border-violet-200';
    case 'cashfree':
      return 'bg-sky-100 text-sky-900 border-sky-200';
    case 'manual_photo':
      return 'bg-amber-100 text-amber-950 border-amber-200';
    case 'manual_ref':
      return 'bg-stone-100 text-stone-800 border-stone-200';
    default:
      return 'bg-emerald-50 text-emerald-900 border-emerald-200';
  }
}

function ChannelIcon({ channel, size = 12 }: { channel: RetailUpiPaymentChannel; size?: number }) {
  if (channel === 'razorpay' || channel === 'cashfree') {
    return <QrCode size={size} aria-hidden className="shrink-0" />;
  }
  if (channel === 'manual_photo') {
    return <ImageIcon size={size} aria-hidden className="shrink-0" />;
  }
  if (channel === 'manual_ref') {
    return <Smartphone size={size} aria-hidden className="shrink-0" />;
  }
  return <QrCode size={size} aria-hidden className="shrink-0" />;
}

function isImageProofPath(path: string): boolean {
  const lower = path.toLowerCase();
  if (/\.pdf(\?|$)/.test(lower)) return false;
  if (/\.(jpe?g|png|gif|webp|bmp|heic)$/.test(lower)) return true;
  if (lower.includes('image/')) return true;
  return false;
}

export function RetailUpiChannelBadge({
  fields,
  channel: channelProp,
  size = 'sm',
  short,
}: {
  fields?: RetailUpiPaymentFields;
  channel?: RetailUpiPaymentChannel | null;
  size?: 'xs' | 'sm';
  short?: boolean;
}) {
  const channel =
    channelProp ?? (fields ? classifyRetailUpiPayment(fields) : null);
  if (!channel) return null;

  const label = short ? retailUpiChannelShortLabel(channel) : retailUpiChannelLabel(channel);

  return (
    <span
      className={cn(
        'mfg-retail-upi-channel-badge inline-flex items-center gap-1 rounded-full border font-semibold',
        size === 'xs' ? 'px-1.5 py-0.5 text-2xs' : 'px-2 py-0.5 text-xs',
        channelStyles(channel),
      )}
    >
      <ChannelIcon channel={channel} size={size === 'xs' ? 10 : 12} />
      {label}
    </span>
  );
}

export function UpiPaymentProofThumb({
  documentUrl,
  documentName,
  className,
  thumbClassName,
}: {
  documentUrl?: string | null;
  documentName?: string | null;
  className?: string;
  thumbClassName?: string;
}) {
  const raw = documentUrl?.trim();
  if (!raw) return null;

  const href = resolveUploadMediaUrl(raw);
  const showImage = isImageProofPath(raw);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'mfg-upi-proof-thumb inline-flex flex-col items-start gap-1 rounded-lg border border-stone-200 bg-white p-1.5 hover:border-emerald-300 hover:shadow-sm transition-colors',
        className,
      )}
      title={documentName ?? 'Open payment proof'}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={href}
          alt={documentName ?? 'UPI payment proof'}
          className={cn(
            'rounded-md border border-stone-100 object-cover bg-stone-50',
            thumbClassName ?? 'h-20 w-20 sm:h-24 sm:w-24',
          )}
        />
      ) : (
        <span className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-medium text-emerald-900">
          <FileText size={16} className="shrink-0 text-emerald-700" />
          {documentName ?? 'View proof file'}
        </span>
      )}
      <span className="text-2xs font-medium text-emerald-800 underline px-0.5">Open full size</span>
    </a>
  );
}

export function RetailUpiPaymentMeta({
  fields,
  className,
}: {
  fields: RetailUpiPaymentFields;
  className?: string;
}) {
  const channel = classifyRetailUpiPayment(fields);
  if (!channel) return null;

  return (
    <div className={cn('flex flex-wrap items-start gap-2', className)}>
      <RetailUpiChannelBadge channel={channel} />
      <UpiPaymentProofThumb
        documentUrl={fields.documentUrl}
        documentName={fields.documentName ?? undefined}
      />
    </div>
  );
}

export type { RetailBillPaymentRow };

/** Branch sales report / desk — Pay column with amount label + UPI channel + proof thumb. */
export function RetailBillPayCell({
  paymentLabel,
  paymentMode,
  payments,
}: {
  paymentLabel?: string | null;
  paymentMode?: string | null;
  payments?: RetailBillPaymentRow[] | null;
}) {
  const label = (paymentLabel ?? paymentMode ?? '—').trim();
  const upi = primaryRetailUpiPayment(payments);
  const refText = formatRetailPaymentRef(upi);
  const fields: RetailUpiPaymentFields | null = upi
    ? {
        paymentMode: upi.paymentMode,
        notes: upi.notes,
        transactionRef: upi.transactionRef,
        documentUrl: upi.documentUrl,
        documentName: upi.documentName,
      }
    : String(paymentMode ?? '').toUpperCase() === 'UPI'
      ? { paymentMode: 'UPI' }
      : null;

  return (
    <div className="space-y-1.5 min-w-[7rem]">
      <span className="block text-sm text-stone-800">{label}</span>
      {fields ? (
        <RetailUpiChannelBadge fields={fields} size="xs" short />
      ) : null}
      {refText ? (
        <span className="block font-mono text-2xs text-stone-600 break-all" title="Payment reference / UTR">
          {refText}
        </span>
      ) : null}
      {upi?.documentUrl ? (
        <UpiPaymentProofThumb
          documentUrl={upi.documentUrl}
          documentName={upi.documentName}
          thumbClassName="h-12 w-12"
        />
      ) : null}
    </div>
  );
}

export function RetailBranchTag({
  name,
  code,
  className,
}: {
  name?: string | null;
  code?: string | null;
  className?: string;
}) {
  const label = name?.trim() || code?.trim();
  if (!label) return <span className="text-stone-400">—</span>;
  return (
    <span
      className={cn(
        'inline-flex max-w-[140px] flex-col rounded-lg border border-emerald-200 bg-emerald-50/80 px-2 py-1',
        className,
      )}
    >
      <span className="truncate text-xs font-semibold text-emerald-900">{name ?? code}</span>
      {code && name ? (
        <span className="font-mono text-2xs text-emerald-700">{code}</span>
      ) : null}
    </span>
  );
}
