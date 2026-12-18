'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, FileText, IndianRupee, Receipt, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WORKSPACE_FLOW_STEPS } from '@/lib/workspace-masters';

const STEP_ICONS = [Building2, Users, FileText, Receipt];

export function WorkspaceSetupStepper({ className }: { className?: string }) {
  const pathname = usePathname();
  const activeIdx = WORKSPACE_FLOW_STEPS.findIndex((s) => pathname.startsWith(s.href));
  const active = WORKSPACE_FLOW_STEPS[activeIdx >= 0 ? activeIdx : 0];

  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-4',
        className,
      )}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">
          Setup · Step {active.step} of 4
        </p>
        <p className="hidden text-xs text-slate-400 sm:block">{active.summary}</p>
      </div>
      <div
        className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden"
      >
        <ol className="flex min-w-0 items-center gap-2">
          {WORKSPACE_FLOW_STEPS.map((step, i) => {
            const Icon = STEP_ICONS[i];
            const isActive = pathname.startsWith(step.href);
            const isDone = activeIdx > i;
            return (
              <li key={step.id} className="flex shrink-0 items-center">
                <Link
                  href={step.href}
                  className={cn(
                    'flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition',
                    isActive
                      ? 'bg-blue-900 text-white shadow-md'
                      : isDone
                        ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                        : 'bg-slate-50 text-slate-600 ring-1 ring-slate-200 hover:bg-white',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                      isActive ? 'bg-white/20' : isDone ? 'bg-emerald-200' : 'bg-white',
                    )}
                  >
                    {isDone ? '✓' : i + 1}
                  </span>
                  <Icon size={15} className="hidden sm:block shrink-0" />
                  <span className="whitespace-nowrap">{step.title}</span>
                </Link>
                {i < WORKSPACE_FLOW_STEPS.length - 1 ? (
                  <span className="mx-0.5 hidden text-slate-300 sm:inline">→</span>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
      <p className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <IndianRupee size={12} className="shrink-0" />
        <span>Rent + CAM + power + GST → monthly invoices</span>
      </p>
    </div>
  );
}
