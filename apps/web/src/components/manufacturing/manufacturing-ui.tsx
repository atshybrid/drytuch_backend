'use client';

import Link from 'next/link';
import * as React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  ChevronRight,
  Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { MfgHoneyLoader } from '@/components/manufacturing/mfg-honey-loader';
import { useMfgHoneyLoaderEnabled } from '@/features/manufacturing/use-mfg-honey-loader';

type ReactNode = React.ReactNode;

export function MfgSkeleton({
  className,
}: {
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-lg bg-stone-200/80 mfg-animate-pulse animate-pulse',
        className,
      )}
      aria-hidden="true"
    />
  );
}

export function MfgKpiSkeleton() {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Loading metrics">
      {Array.from({ length: 4 }).map((_, i) => (
        <MfgCard key={i} padding="sm" className="space-y-2">
          <MfgSkeleton className="h-3 w-20" />
          <MfgSkeleton className="h-7 w-14" />
          <MfgSkeleton className="h-2.5 w-28" />
        </MfgCard>
      ))}
    </div>
  );
}

/** Full-page or inline loader for manufacturing mobile web routes. */
export function MfgPageLoader({ label = 'Loading…' }: { label?: string }) {
  const honeyLoader = useMfgHoneyLoaderEnabled();
  if (honeyLoader) {
    return <MfgHoneyLoader label={label} size={150} className="min-h-[45vh] px-4" />;
  }
  return <p className="p-4 text-sm text-stone-500">{label}</p>;
}

export function MfgLoadingPanel({
  label = 'Loading…',
  lines = 3,
}: {
  label?: string;
  lines?: number;
}) {
  const honeyLoader = useMfgHoneyLoaderEnabled();
  if (honeyLoader) {
    return (
      <MfgCard className="py-2" aria-busy="true" aria-label={label}>
        <MfgHoneyLoader label={label} size={140} />
      </MfgCard>
    );
  }
  return (
    <MfgCard className="space-y-3" aria-busy="true" aria-label={label}>
      <p className="text-sm text-stone-500">{label}</p>
      {Array.from({ length: lines }).map((_, i) => (
        <MfgSkeleton key={i} className="h-10 w-full" />
      ))}
    </MfgCard>
  );
}

export function MfgSectionHeader({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-base font-bold text-stone-900">{title}</h2>
        {hint ? <p className="text-xs text-stone-500 mt-0.5">{hint}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function MfgInlineError({
  title,
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert">
    <MfgCard className="border-red-200 bg-red-50/40">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-2 min-w-0">
          <AlertTriangle size={18} className="shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold text-stone-900">{title ?? 'Could not load data'}</p>
            <p className="text-sm text-stone-600 mt-0.5">{message}</p>
          </div>
        </div>
        {onRetry ? (
          <MfgBtn size="sm" variant="secondary" onClick={onRetry}>Retry</MfgBtn>
        ) : null}
      </div>
    </MfgCard>
    </div>
  );
}

/** Compact lifecycle links for dashboard — dense, not a marketing rail */
export function MfgWorkflowCompact({
  steps,
}: {
  steps: ReadonlyArray<{ id: string; title: string; href: string }>;
}) {
  return (
    <nav aria-label="Industrial lifecycle" className="flex flex-wrap gap-1.5">
      {steps.map((s) => (
        <Link
          key={s.id}
          href={s.href}
          className="inline-flex items-center rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 mfg-transition hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30"
        >
          {s.title}
        </Link>
      ))}
    </nav>
  );
}

export function MfgPageHeader({
  title,
  subtitle,
  eyebrow,
  breadcrumb,
  action,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  breadcrumb?: Array<{ label: string; href?: string }>;
  action?: ReactNode;
}) {
  return (
    <header className="space-y-3">
      {breadcrumb?.length ? (
        <nav className="flex flex-wrap items-center gap-1 text-xs text-stone-500">
          {breadcrumb.map((b, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 ? <ChevronRight size={12} className="text-stone-300" /> : null}
              {b.href ? (
                <Link href={b.href} className="hover:text-emerald-800">{b.label}</Link>
              ) : (
                <span className="text-stone-700">{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      ) : null}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            {eyebrow ? (
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-800/80">{eyebrow}</p>
            ) : null}
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 md:text-3xl">{title}</h1>
            {subtitle ? <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-stone-600">{subtitle}</p> : null}
          </div>
          {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
        </div>
      </div>
    </header>
  );
}

export function MfgCard({
  children,
  className,
  padding = 'md',
}: {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md';
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-stone-200/90 bg-white shadow-sm',
        padding === 'md' && 'p-4 md:p-5',
        padding === 'sm' && 'p-3 md:p-4',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function MfgKpiGrid({
  items,
}: {
  items: Array<{
    label: string;
    value: string | number;
    hint?: string;
    tone?: 'default' | 'warn' | 'ok' | 'critical';
  }>;
}) {
  const tones = {
    default: 'text-stone-900',
    warn: 'text-amber-800',
    ok: 'text-emerald-800',
    critical: 'text-red-800',
  };
  return (
    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <MfgCard key={item.label} padding="sm">
          <p className="text-2xs font-semibold uppercase tracking-wide text-stone-500">{item.label}</p>
          <p className={cn('mt-0.5 text-xl font-bold tabular-nums sm:text-2xl', tones[item.tone ?? 'default'])}>
            {item.value}
          </p>
          {item.hint ? <p className="mt-0.5 text-2xs text-stone-400">{item.hint}</p> : null}
        </MfgCard>
      ))}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  DRAFT: 'bg-stone-100 text-stone-700',
  APPROVED: 'bg-blue-50 text-blue-800',
  RELEASED: 'bg-indigo-50 text-indigo-800',
  IN_PROGRESS: 'bg-amber-50 text-amber-900',
  COMPLETED: 'bg-emerald-50 text-emerald-800',
  CANCELLED: 'bg-red-50 text-red-700',
  QUARANTINE: 'bg-orange-50 text-orange-800',
  AVAILABLE: 'bg-emerald-50 text-emerald-800',
  POSTED: 'bg-emerald-50 text-emerald-800',
  SEALED: 'bg-blue-50 text-blue-800',
  FILLING: 'bg-amber-50 text-amber-800',
  EMPTY: 'bg-stone-100 text-stone-600',
  payable: 'bg-orange-50 text-orange-800',
  receivable: 'bg-indigo-50 text-indigo-800',
  supplier: 'bg-stone-100 text-stone-700',
  'b2b customer': 'bg-blue-50 text-blue-800',
  'b2c customer': 'bg-violet-50 text-violet-800',
  both: 'bg-emerald-50 text-emerald-800',
  OPEN: 'bg-amber-50 text-amber-900',
  PARTIALLY_PAID: 'bg-orange-50 text-orange-800',
  PAID: 'bg-emerald-50 text-emerald-800',
  INVOICED: 'bg-emerald-100 text-emerald-900',
  UNPAID: 'bg-red-50 text-red-800',
  PARTIAL: 'bg-orange-50 text-orange-800',
  PARTIAL_PENDING: 'bg-amber-50 text-amber-900',
  DEFAULT: 'bg-blue-50 text-blue-800',
  BUY_X_GET_Y: 'bg-violet-50 text-violet-800',
  VALUE_TARGET: 'bg-indigo-50 text-indigo-800',
  QTY_TARGET: 'bg-cyan-50 text-cyan-800',
  PRODUCTION: 'bg-amber-50 text-amber-900',
  MANUAL: 'bg-stone-100 text-stone-700',
  PROCESS_LOSS: 'bg-orange-50 text-orange-800',
};

export function MfgStatusChip({ status }: { status: string }) {
  const label = status.replace(/_/g, ' ');
  return (
    <span
      role="status"
      aria-label={`Status: ${label}`}
      className={cn(
        'inline-flex rounded-md px-2 py-0.5 text-2xs font-semibold uppercase tracking-wide',
        STATUS_STYLES[status] ?? 'bg-stone-100 text-stone-600',
      )}
    >
      {label}
    </span>
  );
}

export function MfgProgressBar({
  pct,
  label,
  className,
}: {
  pct: number;
  label?: string;
  className?: string;
}) {
  const p = Math.min(100, Math.max(0, pct));
  return (
    <div className={className}>
      {label ? (
        <div className="mb-1 flex justify-between text-xs text-stone-500">
          <span>{label}</span>
          <span className="font-semibold text-stone-800">{p}%</span>
        </div>
      ) : null}
      <div
        className="h-1.5 overflow-hidden rounded-full bg-stone-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={p}
        aria-label={label ?? 'Progress'}
      >
        <div
          className="h-full rounded-full bg-linear-to-r from-emerald-700 to-emerald-500 mfg-transition"
          style={{ width: `${p}%` }}
        />
      </div>
    </div>
  );
}

export function MfgWorkflowRail({
  steps,
  currentStep,
}: {
  steps: ReadonlyArray<{ id: string; step: number; title: string; hint: string; href: string }>;
  currentStep?: string;
}) {
  return (
    <div className="overflow-x-auto pb-2">
      <ol className="flex min-w-max gap-2">
        {steps.map((s, i) => {
          const isCurrent = currentStep === s.id;
          const isPast = currentStep
            ? steps.findIndex((x) => x.id === currentStep) > i
            : false;
          return (
            <li key={s.id}>
              <Link
                href={s.href}
                className={cn(
                  'flex w-[9.5rem] flex-col rounded-xl border p-3 mfg-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30',
                  isCurrent
                    ? 'border-emerald-600 bg-emerald-50 shadow-sm ring-1 ring-emerald-600/20'
                    : isPast
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-stone-200 bg-white hover:border-emerald-300',
                )}
              >
                <span className="text-2xs font-bold text-stone-400">Step {s.step}</span>
                <span className="mt-0.5 text-sm font-semibold text-stone-900">{s.title}</span>
                <span className="mt-1 line-clamp-2 text-2xs text-stone-500">{s.hint}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function MfgExecutionStepper({
  steps,
  activeIndex,
}: {
  steps: ReadonlyArray<{ id: string; label: string; desc: string }>;
  activeIndex: number;
}) {
  return (
    <ol className="space-y-0">
      {steps.map((step, i) => {
        const done = activeIndex > i;
        const active = activeIndex === i;
        return (
          <li key={step.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold',
                  done
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-stone-200 bg-white text-stone-400',
                )}
              >
                {done ? <CheckCircle2 size={16} /> : i + 1}
              </div>
              {i < steps.length - 1 ? (
                <div className={cn('w-0.5 flex-1 min-h-6', done ? 'bg-emerald-400' : 'bg-stone-200')} />
              ) : null}
            </div>
            <div className="pb-6 min-w-0">
              <p
                className={cn(
                  'text-sm font-semibold',
                  active ? 'text-emerald-900' : done ? 'text-emerald-800' : 'text-stone-500',
                )}
              >
                {step.label}
              </p>
              <p className="text-xs text-stone-500 mt-0.5">{step.desc}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function MfgExceptionList({
  items,
}: {
  items: Array<{
    id: string;
    severity: 'critical' | 'warning' | 'info';
    title: string;
    detail: string;
    actionLabel: string;
    actionHref: string;
  }>;
}) {
  if (!items.length) {
    return (
      <MfgCard className="border-emerald-200 bg-emerald-50/40">
        <div className="flex items-center gap-2 text-emerald-800">
          <CheckCircle2 size={18} />
          <span className="font-semibold">No blocking exceptions</span>
        </div>
        <p className="mt-1 text-sm text-emerald-700/80">Floor is clear — continue production or receiving.</p>
      </MfgCard>
    );
  }

  const icon = { critical: AlertTriangle, warning: AlertTriangle, info: Info };
  const border = {
    critical: 'border-red-200 bg-red-50/50',
    warning: 'border-amber-200 bg-amber-50/50',
    info: 'border-blue-100 bg-blue-50/30',
  };

  return (
    <ul className="space-y-2">
      {items.map((ex) => {
        const Icon = icon[ex.severity];
        return (
          <li key={ex.id}>
            <MfgCard padding="sm" className={border[ex.severity]}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex gap-2 min-w-0">
                  <Icon
                    size={18}
                    className={cn(
                      'shrink-0 mt-0.5',
                      ex.severity === 'critical' ? 'text-red-600' : ex.severity === 'warning' ? 'text-amber-700' : 'text-blue-600',
                    )}
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900">{ex.title}</p>
                    <p className="text-sm text-stone-600 mt-0.5">{ex.detail}</p>
                  </div>
                </div>
                <Link
                  href={ex.actionHref}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-emerald-900 shadow-sm border border-emerald-200 hover:bg-emerald-50"
                >
                  {ex.actionLabel} <ArrowRight size={14} />
                </Link>
              </div>
            </MfgCard>
          </li>
        );
      })}
    </ul>
  );
}

export function MfgTabs({
  tabs,
  active,
  onChange,
  label = 'Filter tabs',
}: {
  tabs: Array<{ id: string; label: string }>;
  active: string;
  onChange: (id: string) => void;
  label?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex flex-wrap gap-1.5 overflow-x-auto scrollbar-none"
    >
      {tabs.map((t) => {
        const selected = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={cn(
              'rounded-xl px-3 py-2 min-h-11 text-sm font-medium mfg-transition shrink-0',
              selected
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-white border border-stone-200 text-stone-600 hover:border-emerald-300',
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function MfgDocumentChain({
  links,
}: {
  links: Array<{ label: string; href?: string; status?: string; active?: boolean }>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1 text-sm">
      {links.map((link, i) => (
        <React.Fragment key={i}>
          {i > 0 ? <ChevronRight size={14} className="text-stone-300 shrink-0" /> : null}
          {link.href ? (
            <Link
              href={link.href}
              className={cn(
                'rounded-lg px-2 py-1 font-medium transition',
                link.active
                  ? 'bg-emerald-800 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-emerald-50',
              )}
            >
              {link.label}
              {link.status ? (
                <span className="ml-1 text-2xs opacity-80">({link.status})</span>
              ) : null}
            </Link>
          ) : (
            <span className="rounded-lg px-2 py-1 bg-stone-50 text-stone-400">{link.label}</span>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

export function MfgGuidedPanel({
  step,
  title,
  description,
  children,
  footer,
}: {
  step: number;
  title: string;
  description: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <MfgCard className="border-emerald-200/80 bg-linear-to-br from-white to-emerald-50/30">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-800 text-sm font-bold text-white">
          {step}
        </span>
        <div className="min-w-0 flex-1 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-stone-900">{title}</h2>
            <p className="text-sm text-stone-600 mt-1">{description}</p>
          </div>
          {children}
          {footer}
        </div>
      </div>
    </MfgCard>
  );
}

export function MfgBtn({
  children,
  variant = 'primary',
  size = 'md',
  className,
  disabled,
  onClick,
  type = 'button',
  title,
}: {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  disabled?: boolean;
  onClick?: () => void;
  type?: 'button' | 'submit';
  title?: string;
}) {
  const variants = {
    primary: 'bg-emerald-700 text-white hover:bg-emerald-800 shadow-sm',
    secondary: 'bg-white border border-stone-200 text-stone-800 hover:bg-stone-50',
    outline: 'bg-white border border-stone-300 text-stone-800 hover:bg-stone-50',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'text-stone-600 hover:bg-stone-100',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-sm gap-1.5',
    md: 'px-4 py-2 text-sm gap-2',
    lg: 'px-6 py-3 text-base gap-2 font-semibold',
  };
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={cn(
        'inline-flex items-center justify-center rounded-xl font-medium mfg-transition disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 focus-visible:ring-offset-2',
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function MfgField({
  label,
  hint,
  children,
  id,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  const autoId = React.useId();
  const fieldId = id ?? autoId;
  const child =
    React.isValidElement(children)
      ? React.cloneElement(children as React.ReactElement<{ id?: string }>, {
          id: (children as React.ReactElement<{ id?: string }>).props.id ?? fieldId,
        })
      : children;

  return (
    <div className={cn('min-w-0 space-y-1.5', className)}>
      <label htmlFor={fieldId} className="text-sm font-medium text-stone-700">{label}</label>
      {child}
      {hint ? <p className="text-xs text-stone-400" id={`${fieldId}-hint`}>{hint}</p> : null}
    </div>
  );
}

export function MfgInput({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'block w-full min-w-0 max-w-full box-border min-h-10 rounded-xl border border-stone-200 bg-white px-3 text-sm shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20',
        className,
      )}
      {...props}
    />
  );
}

export function MfgSelect({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'block w-full min-w-0 max-w-full box-border min-h-10 rounded-xl border border-stone-200 bg-white px-3 text-sm shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export { MfgResponsiveTable } from './mfg-responsive-table';

export function MfgEmpty({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <MfgCard className="text-center py-10">
      <Circle className="mx-auto text-stone-300" size={40} />
      <p className="mt-3 font-semibold text-stone-800">{title}</p>
      {description ? <p className="mt-1 text-sm text-stone-500 max-w-md mx-auto">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </MfgCard>
  );
}
