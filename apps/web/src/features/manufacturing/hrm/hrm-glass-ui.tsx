'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Shared glass / material surfaces for HR desk */
export const hrmGlass = {
  page: 'relative',
  backdrop:
    'pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-3xl',
  orbA:
    'absolute -top-24 right-0 h-72 w-72 rounded-full bg-gradient-to-br from-emerald-300/40 to-teal-200/20 blur-3xl',
  orbB:
    'absolute bottom-0 left-1/4 h-64 w-64 rounded-full bg-gradient-to-tr from-sky-200/35 to-violet-200/15 blur-3xl',
  card:
    'rounded-2xl border border-white/70 bg-white/75 backdrop-blur-xl shadow-[0_12px_48px_-16px_rgba(6,78,59,0.18)] ring-1 ring-stone-900/[0.04]',
  cardMuted:
    'rounded-2xl border border-stone-200/80 bg-stone-50/80 backdrop-blur-md shadow-sm',
  navPill:
    'rounded-xl border border-white/60 bg-white/50 backdrop-blur-md shadow-sm',
  navLinkActive:
    'bg-gradient-to-r from-emerald-700 to-teal-700 text-white shadow-md shadow-emerald-900/20',
  navLinkIdle: 'text-stone-600 hover:bg-white/80 hover:text-stone-900',
  input:
    'w-full rounded-xl border border-stone-200/90 bg-white/90 px-3 py-2.5 text-sm shadow-inner shadow-stone-900/[0.02] outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20',
  /** People desk — frosted data table with soft 3D lift */
  tableShell:
    'rounded-3xl border border-white/80 bg-gradient-to-b from-white/85 via-white/70 to-emerald-50/30 backdrop-blur-2xl shadow-[0_20px_60px_-24px_rgba(6,78,59,0.28),0_8px_24px_-12px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.95)] ring-1 ring-emerald-900/[0.06] overflow-hidden',
  tableHead:
    'bg-gradient-to-b from-white/90 via-white/75 to-emerald-50/40 backdrop-blur-xl border-b border-white/60 shadow-[inset_0_-1px_0_rgba(6,78,59,0.06)]',
  tableHeadCell:
    'px-3 py-3.5 text-left text-[10px] font-extrabold uppercase tracking-[0.08em] text-stone-600/90',
  tableRow:
    'border-b border-white/50 bg-white/40 backdrop-blur-md transition-[transform,box-shadow,background] duration-200 ease-out',
  tableRowHover:
    'hover:bg-white/75 hover:shadow-[0_10px_28px_-18px_rgba(6,78,59,0.35),inset_0_1px_0_rgba(255,255,255,0.9)] hover:-translate-y-px',
  tableRowExpanded: 'bg-gradient-to-r from-emerald-50/90 via-white/80 to-teal-50/50 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.12)]',
  tableDetailRow:
    'border-b border-white/40 bg-gradient-to-b from-stone-50/90 to-white/60 backdrop-blur-lg',
  scopeTabActive:
    'border border-white/40 bg-gradient-to-br from-emerald-600 via-emerald-600 to-teal-700 text-white shadow-[0_12px_32px_-12px_rgba(6,78,59,0.55),inset_0_1px_0_rgba(255,255,255,0.25)]',
  scopeTabIdle:
    'border border-white/70 bg-white/55 text-stone-700 backdrop-blur-lg shadow-[0_4px_20px_-12px_rgba(15,23,42,0.15),inset_0_1px_0_rgba(255,255,255,0.8)] hover:border-emerald-200/80 hover:bg-white/80 hover:shadow-[0_8px_28px_-14px_rgba(6,78,59,0.2)]',
  filterSelect:
    'rounded-xl border border-white/70 bg-white/60 backdrop-blur-md px-3 py-2 text-sm shadow-[inset_0_1px_2px_rgba(15,23,42,0.04),0_2px_8px_-4px_rgba(6,78,59,0.12)] outline-none transition focus:border-emerald-400/80 focus:ring-2 focus:ring-emerald-500/15',
  pillGlass:
    'inline-flex items-center gap-1 rounded-lg border border-white/80 bg-white/50 backdrop-blur-sm px-1.5 py-0.5 shadow-[0_2px_8px_-4px_rgba(6,78,59,0.2),inset_0_1px_0_rgba(255,255,255,0.9)]',
  statusActive:
    'inline-flex rounded-full border border-emerald-200/80 bg-emerald-100/80 px-2 py-0.5 text-[10px] font-bold text-emerald-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-sm',
  statusInactive:
    'inline-flex rounded-full border border-stone-200/80 bg-stone-100/70 px-2 py-0.5 text-[10px] font-bold text-stone-500 backdrop-blur-sm',
};

export function HrmPageBackdrop({ className }: { className?: string }) {
  return (
    <div className={cn(hrmGlass.backdrop, className)} aria-hidden>
      <div className={hrmGlass.orbA} />
      <div className={hrmGlass.orbB} />
    </div>
  );
}

export function HrmGlassFormSection({
  id,
  title,
  description,
  children,
  columns = 2,
  className,
  accent,
}: {
  id?: string;
  title: string;
  description?: string;
  children: ReactNode;
  columns?: 1 | 2 | 3;
  className?: string;
  accent?: 'emerald' | 'sky' | 'amber';
}) {
  const grid =
    columns === 1
      ? 'flex flex-col gap-4'
      : columns === 3
        ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4'
        : 'grid grid-cols-1 md:grid-cols-2 gap-4';
  const accentBar =
    accent === 'sky'
      ? 'from-sky-500 to-cyan-400'
      : accent === 'amber'
        ? 'from-amber-500 to-orange-400'
        : 'from-emerald-600 to-teal-500';

  return (
    <section id={id} className={cn(hrmGlass.card, 'overflow-visible p-4 md:p-6 scroll-mt-24', className)}>
      <header className="mb-5 flex gap-3">
        <div className={cn('mt-1 h-10 w-1 rounded-full bg-gradient-to-b shrink-0', accentBar)} />
        <div>
          <h2 className="text-base font-bold tracking-tight text-stone-900">{title}</h2>
          {description ? <p className="mt-1 text-sm text-stone-500 leading-relaxed">{description}</p> : null}
        </div>
      </header>
      <div className={cn('min-w-0 w-full overflow-visible', grid)}>{children}</div>
    </section>
  );
}

export function HrmProfileSummaryCard({
  name,
  code,
  designation,
  outlet,
  ctcLabel,
  payHeading,
  children,
}: {
  name: string;
  code?: string;
  designation?: string;
  outlet?: string;
  ctcLabel?: string;
  payHeading?: string;
  children?: ReactNode;
}) {
  return (
    <aside className={cn(hrmGlass.card, 'p-5 space-y-4 lg:sticky lg:top-4 h-fit')}>
      <div className="flex items-start gap-3">
        <div
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-lg font-bold text-white shadow-lg shadow-emerald-900/25"
        >
          {(name || '?').slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="font-bold text-stone-900 truncate">{name}</p>
          {code ? <p className="text-xs font-mono text-stone-500">{code}</p> : null}
          {designation ? <p className="text-xs text-stone-600 mt-1">{designation}</p> : null}
          {outlet ? <p className="text-xs text-emerald-800 mt-0.5 truncate">{outlet}</p> : null}
        </div>
      </div>
      {ctcLabel ? (
        <div className="rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50/80 border border-emerald-100/80 px-3 py-2.5">
          <p className="text-2xs uppercase tracking-wide text-stone-500 font-semibold">
            {payHeading ?? 'Monthly CTC'}
          </p>
          <p className="text-lg font-extrabold text-emerald-950 tabular-nums">{ctcLabel}</p>
        </div>
      ) : null}
      {children}
    </aside>
  );
}
