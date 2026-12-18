'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BookOpen, CheckCircle2, XCircle } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  MfgCard,
  MfgLoadingPanel,
  MfgPageHeader,
} from '@/components/manufacturing/manufacturing-ui';

export default function BranchRunbookPage() {
  const q = useQuery({
    queryKey: ['mfg-branch-runbook'],
    queryFn: () => manufacturingApi.branchRunbook(),
  });

  if (q.isLoading) return <MfgLoadingPanel label="Loading runbook…" />;

  const runbook = q.data?.runbook ?? [];
  const smokeTests = q.data?.smokeTests ?? [];
  const checklist = q.data?.postDeployChecklist ?? [];
  const checks = q.data?.checks ?? [];

  return (
    <div className="space-y-6 pb-8 max-w-3xl">
      <div className="flex items-center gap-3">
        <Link href="/manufacturing/branches" className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200">
          <ArrowLeft size={18} />
        </Link>
        <MfgPageHeader
          title="Production runbook"
          subtitle="Deploy retail branches module to production"
        />
      </div>

      <MfgCard
        padding="sm"
        className={q.data?.ready ? 'border-emerald-200 bg-emerald-50/40' : 'border-amber-200 bg-amber-50/40'}
      >
        <p className="font-semibold text-sm">
          Readiness: {q.data?.score ?? '—'}
          {q.data?.ready ? ' · Ready' : ' · Action needed'}
        </p>
        <ul className="text-xs text-stone-700 space-y-1 mt-2">
          {checks.map((c) => (
            <li key={c.id} className="flex items-start gap-2">
              {c.status === 'pass' ? (
                <CheckCircle2 size={14} className="text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <XCircle size={14} className="text-amber-700 shrink-0 mt-0.5" />
              )}
              <span>
                {c.label}
                {c.hint ? <span className="text-stone-500"> — {c.hint}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      </MfgCard>

      <MfgCard className="p-4 space-y-4">
        <p className="font-semibold flex items-center gap-2 text-sm">
          <BookOpen size={16} /> Deployment steps
        </p>
        <ol className="space-y-4">
          {runbook.map((step) => (
            <li key={String(step.step)} className="text-sm border-b border-stone-100 pb-3 last:border-0">
              <p className="font-medium">
                {String(step.step)}. {String(step.title)}
                <span className="ml-2 text-2xs uppercase text-stone-400">{String(step.category)}</span>
              </p>
              {step.command ? (
                <code className="block mt-1 text-xs bg-stone-100 rounded px-2 py-1 font-mono">{String(step.command)}</code>
              ) : null}
              {step.applyCommand ? (
                <code className="block mt-1 text-xs bg-emerald-50 rounded px-2 py-1 font-mono">{String(step.applyCommand)}</code>
              ) : null}
              {step.detail ? <p className="text-stone-600 mt-1 text-xs">{String(step.detail)}</p> : null}
              {Array.isArray(step.vars) ? (
                <ul className="text-xs text-stone-600 mt-1 list-disc pl-4">
                  {(step.vars as string[]).map((v) => <li key={v}>{v}</li>)}
                </ul>
              ) : null}
            </li>
          ))}
        </ol>
      </MfgCard>

      <MfgCard className="p-4 space-y-2">
        <p className="font-semibold text-sm">Smoke-test endpoints</p>
        <ul className="text-xs font-mono space-y-1 text-stone-700">
          {smokeTests.map((t) => (
            <li key={t.path}>
              <span className="text-stone-400">{t.method}</span> {t.path}
              <span className="text-stone-500 ml-2">— {t.name}</span>
            </li>
          ))}
        </ul>
      </MfgCard>

      <MfgCard className="p-4 space-y-2">
        <p className="font-semibold text-sm">Post-deploy checklist</p>
        <ul className="text-sm text-stone-700 list-disc pl-5 space-y-1">
          {checklist.map((item) => <li key={item}>{item}</li>)}
        </ul>
        {q.data?.migrationsNote ? (
          <p className="text-2xs text-stone-500 pt-2">{q.data.migrationsNote}</p>
        ) : null}
      </MfgCard>
    </div>
  );
}
