'use client';

import Link from 'next/link';
import { CheckCircle2, Circle, ChevronRight, RefreshCw } from 'lucide-react';
import {
  MfgBtn,
  MfgCard,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgProgressBar,
} from '@/components/manufacturing/manufacturing-ui';
import { useSetupWizardStatus } from '@/features/manufacturing/setup/use-setup-wizard-status';

export default function ManufacturingSetupWizardPage() {
  const { steps, completedRequired, totalRequired, allRequiredDone, isLoading, refetch } =
    useSetupWizardStatus();

  if (isLoading) {
    return <MfgLoadingPanel label="Checking your setup…" />;
  }

  const pct = totalRequired > 0 ? Math.round((completedRequired / totalRequired) * 100) : 0;

  return (
    <div className="space-y-8 pb-12 max-w-3xl">
      <MfgPageHeader
        eyebrow="Masters & setup"
        title="Company setup checklist"
        subtitle="Follow these steps in order — like SAP initial config. Green tick = ready."
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Setup checklist' },
        ]}
      />

      <MfgCard className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-stone-800">
              {allRequiredDone ? 'Core setup complete' : `${completedRequired} of ${totalRequired} required steps done`}
            </p>
            <p className="text-xs text-stone-500 mt-0.5">
              Optional steps (invoice, finance schemes) improve billing but are not required to start.
            </p>
          </div>
          <MfgBtn variant="secondary" size="sm" onClick={() => refetch()}>
            <RefreshCw size={14} className="mr-1.5" />
            Refresh
          </MfgBtn>
        </div>
        <MfgProgressBar pct={pct} label="Required setup" />
      </MfgCard>

      <div className="space-y-3">
        {steps.map((step) => (
          <Link
            key={step.id}
            href={step.href}
            className={`block rounded-2xl border p-4 transition hover:border-emerald-600 hover:shadow-sm ${
              step.done
                ? 'border-emerald-200 bg-emerald-50/40'
                : 'border-stone-200 bg-white'
            }`}
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 shrink-0">
                {step.done ? (
                  <CheckCircle2 size={22} className="text-emerald-700" />
                ) : (
                  <Circle size={22} className="text-stone-300" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-2xs font-bold uppercase tracking-wide text-stone-400">
                    Step {step.order}
                  </span>
                  {step.optional ? (
                    <span className="text-2xs rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">
                      Optional
                    </span>
                  ) : null}
                </div>
                <p className="font-semibold text-stone-900 mt-0.5">{step.title}</p>
                <p className="text-sm text-stone-600 mt-1">{step.description}</p>
              </div>
              <ChevronRight size={18} className="shrink-0 text-stone-400 mt-1" />
            </div>
          </Link>
        ))}
      </div>

      {allRequiredDone ? (
        <MfgCard className="p-5 bg-emerald-50 border-emerald-200">
          <p className="font-semibold text-emerald-900">You are ready for daily operations</p>
          <p className="text-sm text-emerald-800 mt-1">
            Open the guided flow to run PO → production → sales, or go to retail branches for counter billing.
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            <Link href="/manufacturing/operations">
              <MfgBtn>Open guided flow</MfgBtn>
            </Link>
            <Link href="/manufacturing/branches">
              <MfgBtn variant="secondary">Retail branches</MfgBtn>
            </Link>
          </div>
        </MfgCard>
      ) : (
        <MfgCard className="p-5 bg-amber-50 border-amber-200">
          <p className="text-sm text-amber-950">
            <strong>Tip:</strong> Complete steps 1–8 before your first purchase order. Step 11 (production) comes
            after masters are in place.
          </p>
        </MfgCard>
      )}

      <section className="rounded-2xl border border-stone-200 bg-stone-50 p-5 text-sm text-stone-700 space-y-2">
        <p className="font-semibold text-stone-900">Module map (where things live)</p>
        <ul className="list-disc pl-5 space-y-1 text-stone-600">
          <li><strong>Manufacturing</strong> — PO, GRN, tanks, packing (factory)</li>
          <li><strong>Inventory</strong> — warehouses, stock transfers</li>
          <li><strong>Sales & branches</strong> — HQ sales + retail counters</li>
          <li><strong>Accounts & GST</strong> — ledger, expenses, GST returns</li>
          <li><strong>HRM</strong> — employees, attendance, payroll</li>
          <li><strong>Masters</strong> — products, partners, roles (this checklist)</li>
        </ul>
      </section>
    </div>
  );
}
