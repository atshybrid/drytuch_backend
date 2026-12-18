'use client';

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export function MfgDeskHero({
  title,
  subtitle,
  badge,
  action,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-stone-200/80 bg-gradient-to-br from-white via-white to-emerald-50/40 p-5 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          {badge ? (
            <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-2xs font-bold uppercase tracking-wide text-emerald-900">
              {badge}
            </span>
          ) : null}
          <h1 className="text-xl sm:text-2xl font-bold text-stone-900 tracking-tight">{title}</h1>
          {subtitle ? <p className="text-sm text-stone-600 max-w-2xl">{subtitle}</p> : null}
        </div>
        {action}
      </div>
    </div>
  );
}

export type MfgDeskKpi = {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'ok' | 'warn';
};

export function MfgDeskKpiRow({ items }: { items: MfgDeskKpi[] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
      {items.map((k) => (
        <div
          key={k.label}
          className={cn(
            'rounded-xl border bg-white p-3 sm:p-4 shadow-sm',
            k.tone === 'warn' ? 'border-amber-200' : k.tone === 'ok' ? 'border-emerald-200' : 'border-stone-200/80',
          )}
        >
          <p className="text-2xs font-semibold uppercase tracking-wide text-stone-500">{k.label}</p>
          <p className="mt-1 text-xl sm:text-2xl font-bold text-stone-900 tabular-nums">{k.value}</p>
          {k.hint ? <p className="mt-0.5 text-xs text-stone-500">{k.hint}</p> : null}
        </div>
      ))}
    </div>
  );
}

export type MfgDeskAction = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  badge?: string;
  onClick?: () => void;
};

export function MfgDeskActionGrid({ actions }: { actions: MfgDeskAction[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {actions.map((a) => {
        const Icon = a.icon;
        const inner = (
          <div
            className="group flex h-full flex-col rounded-xl border border-stone-200/80 bg-white p-4 shadow-sm mfg-transition hover:border-emerald-400 hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                <Icon size={20} aria-hidden="true" />
              </span>
              {a.badge ? (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-2xs font-bold text-amber-900">{a.badge}</span>
              ) : null}
            </div>
            <p className="mt-3 font-semibold text-stone-900">{a.label}</p>
            <p className="mt-1 text-sm text-stone-600 flex-1">{a.description}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-800">
              Open <ArrowRight size={14} className="group-hover:translate-x-0.5 mfg-transition" aria-hidden="true" />
            </span>
          </div>
        );
        if (a.onClick) {
          return (
            <button key={a.href + a.label} type="button" className="text-left" onClick={a.onClick}>
              {inner}
            </button>
          );
        }
        return (
          <Link key={a.href} href={a.href} className="block h-full">
            {inner}
          </Link>
        );
      })}
    </div>
  );
}

export function MfgDeskSection({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-bold text-stone-900">{title}</h2>
        {hint ? <p className="text-xs text-stone-500 mt-0.5">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}
