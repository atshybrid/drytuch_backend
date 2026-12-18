import Link from 'next/link';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { unitTypeLabel, unitTypeMeta } from '@/lib/workspace-masters';

type ReactNode = React.ReactNode;

export function WorkspacePageHeader({
  title,
  subtitle,
  eyebrow,
  action,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 min-w-0">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-caption font-semibold uppercase tracking-caps text-blue-800/70">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
          {title}
        </h1>
        {subtitle ? <p className="mt-1.5 max-w-2xl text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      {action ? (
        <div className="w-full min-w-0 lg:max-w-[min(100%,42rem)] lg:shrink-0">{action}</div>
      ) : null}
    </header>
  );
}

export function WorkspaceCard({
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
        'rounded-2xl border border-slate-200/80 bg-white shadow-sm',
        padding === 'md' && 'p-4 md:p-5',
        padding === 'sm' && 'p-3 md:p-4',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function WorkspaceStatGrid({
  items,
}: {
  items: Array<{ label: string; value: string; hint?: string; tone?: 'default' | 'warn' | 'ok' }>;
}) {
  const toneClass = {
    default: 'text-slate-900',
    warn: 'text-amber-800',
    ok: 'text-emerald-800',
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <WorkspaceCard key={item.label} padding="sm">
          <p className="text-caption font-medium uppercase tracking-wide text-slate-500">
            {item.label}
          </p>
          <p className={cn('mt-1 text-xl font-bold', toneClass[item.tone ?? 'default'])}>
            {item.value}
          </p>
          {item.hint ? <p className="mt-0.5 text-xs text-slate-400">{item.hint}</p> : null}
        </WorkspaceCard>
      ))}
    </div>
  );
}

export function WorkspaceQuickActions({
  actions,
}: {
  actions: Array<{ href: string; label: string; desc?: string }>;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {actions.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          className="group rounded-2xl border border-blue-900/10 bg-linear-to-br from-white to-blue-50/50 p-4 transition hover:border-blue-900/25 hover:shadow-md"
        >
          <p className="font-semibold text-blue-950 group-hover:text-blue-900">{a.label}</p>
          {a.desc ? <p className="mt-1 text-xs text-slate-500">{a.desc}</p> : null}
        </Link>
      ))}
    </div>
  );
}

export function WorkspaceUnitTypeBadge({ type }: { type: string }) {
  const meta = unitTypeMeta(type);
  if (!meta) {
    return (
      <span className="inline-flex rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
        {unitTypeLabel(type)}
      </span>
    );
  }
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ring-1 ring-inset',
        meta.color,
      )}
    >
      <Icon size={12} />
      {meta.short}
    </span>
  );
}

export function WorkspaceStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    VACANT: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
    OCCUPIED: 'bg-blue-100 text-blue-800 ring-blue-200',
    MAINTENANCE: 'bg-amber-100 text-amber-900 ring-amber-200',
    RESERVED: 'bg-violet-100 text-violet-800 ring-violet-200',
    ISSUED: 'bg-blue-100 text-blue-800',
    PAID: 'bg-emerald-100 text-emerald-800',
    PARTIAL: 'bg-violet-100 text-violet-800',
    OVERDUE: 'bg-red-100 text-red-800',
    DRAFT: 'bg-slate-100 text-slate-600',
    ACTIVE: 'bg-emerald-100 text-emerald-800',
    SUSPENDED: 'bg-amber-100 text-amber-900 ring-amber-200',
    TERMINATED: 'bg-slate-100 text-slate-600',
  };
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2.5 py-0.5 text-caption font-semibold ring-1 ring-inset',
        styles[status] ?? 'bg-slate-100 text-slate-700',
      )}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function WorkspaceTabs({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: string; label: string }>;
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1 [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden">
      <div className="flex min-w-0 gap-1 rounded-xl bg-slate-100 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={cn(
              'shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition whitespace-nowrap',
              active === t.id
                ? 'bg-white text-blue-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function WorkspaceField({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="min-w-0">
        <span className="block text-sm font-medium leading-snug text-slate-700">{label}</span>
        {hint ? (
          <p className="mt-0.5 text-xs leading-snug text-slate-500">{hint}</p>
        ) : null}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function WorkspaceInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        'block w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm leading-normal outline-hidden transition focus:border-blue-800 focus:ring-2 focus:ring-blue-800/15 disabled:bg-slate-50 disabled:text-slate-500',
        props.className,
      )}
    />
  );
}

export function WorkspaceTextarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        'block w-full min-h-[5rem] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm leading-normal outline-hidden transition focus:border-blue-800 focus:ring-2 focus:ring-blue-800/15',
        props.className,
      )}
    />
  );
}

/** Two-column form grid with consistent label/input alignment */
export function WorkspaceFormGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('grid gap-4 sm:grid-cols-2 sm:items-start', className)}>{children}</div>
  );
}

export function WorkspaceBtn({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm' | 'icon';
}) {
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition disabled:opacity-50',
        size === 'md' && 'px-4 py-2.5 text-sm',
        size === 'sm' && 'px-2 py-1 text-xs',
        size === 'icon' && 'px-2 py-1.5',
        variant === 'primary' && 'bg-blue-900 text-white hover:bg-blue-800',
        variant === 'secondary' && 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50',
        variant === 'ghost' && 'text-slate-600 hover:bg-slate-100',
        variant === 'danger' && 'bg-red-600 text-white hover:bg-red-700',
        className,
      )}
    />
  );
}

export function WorkspaceOccupancyBar({ pct }: { pct: number }) {
  const p = Math.min(100, Math.max(0, pct));
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-slate-500">
        <span>Occupancy</span>
        <span className="font-semibold text-slate-800">{p}%</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full rounded-full bg-linear-to-r from-blue-800 to-blue-500 transition-all"
          style={{ width: `${p}%` }}
        />
      </div>
    </div>
  );
}

export function WorkspaceEmpty({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <WorkspaceCard className="text-center">
      <p className="font-semibold text-slate-800">{title}</p>
      {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </WorkspaceCard>
  );
}
