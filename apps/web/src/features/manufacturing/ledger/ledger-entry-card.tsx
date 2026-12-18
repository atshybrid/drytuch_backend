'use client';

import Link from 'next/link';
import { Calendar } from 'lucide-react';
import { cn, formatInr } from '@/lib/utils';
import {
  type LedgerEntry,
  entryTypeBadgeClass,
  entryTypeLabel,
  formatLedgerDate,
  ledgerSourceText,
} from './ledger-shared';

export function LedgerEntryCard({ entry }: { entry: LedgerEntry }) {
  const src = entry.clearSource;
  const billHref = src?.billId ? `/manufacturing/sales?bill=${src.billId}` : undefined;

  return (
    <article className="rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-stone-500 flex items-center gap-1">
            <Calendar size={12} className="shrink-0" />
            {formatLedgerDate(String(entry.entryDate))}
          </p>
          <span
            className={cn(
              'inline-block mt-1.5 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
              entryTypeBadgeClass(entry.entryType),
            )}
          >
            {entryTypeLabel(entry.entryType)}
          </span>
        </div>
        <div className="text-right text-xs tabular-nums shrink-0">
          {entry.debit > 0 ? (
            <p className="font-semibold text-stone-800">Dr {formatInr(entry.debit)}</p>
          ) : null}
          {entry.credit > 0 ? (
            <p className="font-semibold text-emerald-700">Cr {formatInr(entry.credit)}</p>
          ) : null}
          <p className="text-stone-500 mt-0.5 font-medium">Bal {formatInr(entry.balanceAfter)}</p>
        </div>
      </div>

      <div className="mt-2.5 border-t border-stone-100 pt-2.5 space-y-1">
        {billHref ? (
          <Link href={billHref} className="text-sm font-semibold text-emerald-900 leading-snug">
            {src?.title ?? ledgerSourceText(entry)}
          </Link>
        ) : (
          <p className="text-sm font-semibold text-stone-900 leading-snug">
            {src?.title ?? entry.refNo ?? entryTypeLabel(entry.entryType)}
          </p>
        )}
        {src?.detail ? (
          <p className="text-xs text-stone-500 leading-snug line-clamp-3">{src.detail}</p>
        ) : entry.notes ? (
          <p className="text-xs text-stone-500 leading-snug line-clamp-2">{entry.notes}</p>
        ) : null}
        {entry.refNo ? (
          <p className="text-2xs font-mono text-stone-400">{entry.refNo}</p>
        ) : null}
      </div>
    </article>
  );
}
