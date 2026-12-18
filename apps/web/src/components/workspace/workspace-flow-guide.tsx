'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WORKSPACE_FLOW_STEPS } from '@/lib/workspace-masters';

export function WorkspaceFlowGuide({ compact }: { compact?: boolean }) {
  const pathname = usePathname();
  const activeStep =
    WORKSPACE_FLOW_STEPS.find((s) => pathname.startsWith(s.href))?.step ?? 1;

  if (compact) {
    const current = WORKSPACE_FLOW_STEPS[activeStep - 1];
    const next = WORKSPACE_FLOW_STEPS.find((s) => s.step === activeStep + 1);
    return (
      <div className="rounded-2xl border border-blue-200/80 bg-linear-to-r from-blue-50 to-white p-4 shadow-sm">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-900/70">
          <Info size={14} />
          Step {current.step} of 4 · {current.title}
        </p>
        <p className="mt-1 text-sm text-slate-700">{current.detail}</p>
        {next ? (
          <Link
            href={next.href}
            className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-blue-900 hover:underline"
          >
            Next: {next.title} <ChevronRight size={16} />
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 bg-slate-50 px-5 py-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">
          Complete setup flow
        </p>
        <p className="mt-1 text-sm text-slate-600">
          Follow in order — masters first, then tenant, lease, billing
        </p>
      </div>
      <ol className="divide-y divide-slate-100">
        {WORKSPACE_FLOW_STEPS.map((s) => {
          const isActive = s.step === activeStep;
          const isPast = s.step < activeStep;
          return (
            <li key={s.id}>
              <Link
                href={s.href}
                className={cn(
                  'flex gap-4 px-5 py-4 transition hover:bg-slate-50/80',
                  isActive && 'bg-blue-50/60',
                )}
              >
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                    isActive
                      ? 'bg-blue-900 text-white shadow-md'
                      : isPast
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-500',
                  )}
                >
                  {isPast ? '✓' : s.step}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">{s.title}</p>
                  <p className="text-sm text-slate-500">{s.summary}</p>
                  {isActive ? (
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">{s.detail}</p>
                  ) : null}
                </div>
                <ChevronRight size={18} className="shrink-0 self-center text-slate-300" />
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
