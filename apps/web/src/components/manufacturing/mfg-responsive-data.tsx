'use client';

import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { MfgExpandableCard } from '@/components/manufacturing/mfg-mobile';

export type MfgColumn<T> = {
  key: string;
  label: string;
  align?: 'left' | 'right';
  render: (row: T) => ReactNode;
  mobilePrimary?: boolean;
  mobileSecondary?: boolean;
};

export type MfgResponsiveTableProps<T> = {
  columns: MfgColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  emptyLabel?: string;
  mobileTitle?: (row: T) => string;
  mobileSubtitle?: (row: T) => string;
  mobileActions?: (row: T) => ReactNode;
  className?: string;
};

export function MfgResponsiveTable<T>({
  columns,
  rows,
  rowKey,
  emptyLabel = 'No records',
  mobileTitle,
  mobileSubtitle,
  mobileActions,
  className,
}: MfgResponsiveTableProps<T>) {
  if (!rows.length) {
    return <p className="text-sm text-stone-500 text-center py-8">{emptyLabel}</p>;
  }

  const primaryCol = columns.find((c) => c.mobilePrimary) ?? columns[0];
  const secondaryCol = columns.find((c) => c.mobileSecondary) ?? columns[1];

  return (
    <div className={className}>
      <div className="hidden md:block overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-emerald-50/95 backdrop-blur-sm">
            <tr className="border-b border-emerald-100">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    'px-3 py-2.5 text-xs font-bold uppercase tracking-wide text-emerald-900',
                    c.align === 'right' ? 'text-right' : 'text-left',
                  )}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                className="border-b border-stone-100 last:border-0 hover:bg-stone-50/60"
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      'px-3 py-2.5 text-stone-800',
                      c.align === 'right' ? 'text-right tabular-nums' : 'text-left',
                    )}
                  >
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="md:hidden space-y-2">
        {rows.map((row) => (
          <MobileRowCard
            key={rowKey(row)}
            title={mobileTitle?.(row) ?? cellText(primaryCol, row)}
            subtitle={mobileSubtitle?.(row) ?? (secondaryCol ? cellText(secondaryCol, row) : undefined)}
            detailCols={columns.filter(
              (c) => c.key !== primaryCol?.key && c.key !== secondaryCol?.key,
            )}
            row={row}
            actions={mobileActions?.(row)}
          />
        ))}
      </div>
    </div>
  );
}

function cellText<T>(col: MfgColumn<T> | undefined, row: T) {
  if (!col) return '—';
  const v = col.render(row);
  return typeof v === 'string' || typeof v === 'number' ? String(v) : '—';
}

function MobileRowCard<T>({
  title,
  subtitle,
  detailCols,
  row,
  actions,
}: {
  title: string;
  subtitle?: string;
  detailCols: MfgColumn<T>[];
  row: T;
  actions?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <MfgExpandableCard
      title={title}
      subtitle={subtitle}
      expanded={expanded}
      onToggle={() => setExpanded((v) => !v)}
      actions={actions}
    >
      <dl className="grid gap-2 text-sm">
        {detailCols.map((c) => (
          <div
            key={c.key}
            className="flex justify-between gap-3 border-b border-stone-100 pb-2 last:border-0"
          >
            <dt className="text-stone-500 shrink-0">{c.label}</dt>
            <dd className="text-stone-900 text-right font-medium min-w-0">{c.render(row)}</dd>
          </div>
        ))}
      </dl>
    </MfgExpandableCard>
  );
}
