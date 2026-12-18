'use client';

import * as React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

type ReactNode = React.ReactNode;

/** Native-app style elevated card with optional press feedback */
export function MfgMobileCard({
  children,
  className,
  onClick,
  active,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  active?: boolean;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'w-full text-left rounded-2xl border bg-white shadow-sm mfg-transition',
        onClick && 'active:scale-[0.99] hover:shadow-md',
        active ? 'border-emerald-600 ring-2 ring-emerald-600/20 shadow-md' : 'border-stone-200/90',
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** Accordion card — tap header to expand details */
export function MfgExpandableCard({
  title,
  subtitle,
  meta,
  status,
  expanded,
  onToggle,
  children,
  actions,
  className,
}: {
  title: string;
  subtitle?: string;
  meta?: ReactNode;
  status?: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <MfgMobileCard className={cn('overflow-hidden', expanded && 'ring-1 ring-emerald-500/30', className)}>
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-start gap-3 p-4 text-left active:bg-stone-50/80"
      >
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-bold text-stone-900 truncate">{title}</p>
            {status}
          </div>
          {subtitle ? <p className="text-sm text-stone-500 mt-0.5 truncate">{subtitle}</p> : null}
          {meta ? <div className="mt-2 flex flex-wrap gap-2 text-xs text-stone-600">{meta}</div> : null}
        </div>
        <span className="shrink-0 rounded-full p-1.5 bg-stone-100 text-stone-500">
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </span>
      </button>
      {expanded ? (
        <div className="border-t border-stone-100 bg-stone-50/40 px-4 py-3 space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
          {children}
          {actions ? (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100">{actions}</div>
          ) : null}
        </div>
      ) : null}
    </MfgMobileCard>
  );
}

/** Horizontal scroll step pills — mobile wizard */
export function MfgMobileStepBar({
  steps,
  current,
}: {
  steps: string[];
  current: number;
}) {
  return (
    <div className="overflow-x-auto pb-1 -mx-1 px-1 scrollbar-hide">
      <div className="flex gap-2 min-w-max">
        {steps.map((label, i) => {
          const n = i + 1;
          const done = current > n;
          const active = current === n;
          return (
            <div
              key={label}
              className={cn(
                'flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold whitespace-nowrap',
                active
                  ? 'bg-emerald-800 text-white shadow-sm'
                  : done
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-stone-100 text-stone-500',
              )}
            >
              <span
                className={cn(
                  'flex h-5 w-5 items-center justify-center rounded-full text-2xs font-bold',
                  active ? 'bg-white/20' : done ? 'bg-emerald-200' : 'bg-stone-200',
                )}
              >
                {done ? '✓' : n}
              </span>
              {label}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Sticky bottom action bar — sits above mobile tab nav */
export function MfgMobileActionBar({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="hidden lg:flex flex-wrap gap-2">{children}</div>
      <div className="mobile-sticky-cta lg:hidden">
        <div className="mx-auto max-w-3xl flex flex-wrap gap-2">{children}</div>
      </div>
    </>
  );
}

/** Dense data table inside cards — mobile scroll */
export function MfgDataTable({
  columns,
  rows,
  emptyLabel = 'No rows',
}: {
  columns: Array<{ key: string; label: string; align?: 'left' | 'right' }>;
  rows: Array<Record<string, ReactNode>>;
  emptyLabel?: string;
}) {
  if (!rows.length) {
    return <p className="text-sm text-stone-500 text-center py-4">{emptyLabel}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-emerald-50/80 border-b border-emerald-100">
            {columns.map((c) => (
              <th
                key={c.key}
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
          {rows.map((row, i) => (
            <tr
              key={i}
              className="border-b border-stone-100 last:border-0 hover:bg-stone-50/50"
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={cn(
                    'px-3 py-2.5 text-stone-800',
                    c.align === 'right' ? 'text-right tabular-nums' : 'text-left',
                  )}
                >
                  {row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Icon action chip — reprint, QC, etc. */
export function MfgActionChip({
  children,
  onClick,
  variant = 'default',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'default' | 'primary' | 'danger';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold mfg-transition active:scale-95',
        variant === 'primary' && 'bg-emerald-800 text-white',
        variant === 'danger' && 'bg-red-50 text-red-700 border border-red-200',
        variant === 'default' && 'bg-white text-stone-700 border border-stone-200 hover:border-emerald-300',
      )}
    >
      {children}
    </button>
  );
}

/** Stat tile for summary row */
export function MfgStatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-xl bg-white border border-stone-200 px-3 py-2.5 min-w-[5.5rem]">
      <p className="text-2xs uppercase tracking-wide text-stone-500">{label}</p>
      <p className="text-lg font-bold text-emerald-900 tabular-nums">{value}</p>
      {hint ? <p className="text-2xs text-stone-400">{hint}</p> : null}
    </div>
  );
}
