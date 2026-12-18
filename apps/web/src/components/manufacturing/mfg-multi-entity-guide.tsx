'use client';

import Link from 'next/link';
import { MfgCard, MfgSectionHeader } from '@/components/manufacturing/manufacturing-ui';

export type MfgOrgGuideFaqItem = {
  id: string;
  question: string;
  answerEn: string;
  answerTe?: string;
};

export type MfgOrgGuideWebFlowStep = {
  order: number;
  label: string;
  href: string;
  detailEn: string;
  detailTe?: string;
};

export type MfgOrgGuideWebFlow = {
  id: string;
  title: string;
  titleTe?: string;
  steps: MfgOrgGuideWebFlowStep[];
};

type Props = {
  faqTitle?: string;
  faq?: MfgOrgGuideFaqItem[];
  webFlows?: MfgOrgGuideWebFlow[];
  compact?: boolean;
};

export function MfgMultiEntityGuide({ faqTitle, faq, webFlows, compact }: Props) {
  const hasFaq = (faq?.length ?? 0) > 0;
  const hasFlows = (webFlows?.length ?? 0) > 0;
  if (!hasFaq && !hasFlows) return null;

  return (
    <section className="space-y-4">
      {hasFaq ? (
        <div className="space-y-2">
          <MfgSectionHeader
            title={faqTitle ?? 'Multi-company stock & sales — FAQ'}
            hint="English + Telugu — main company, child company, branch requests"
          />
          <div className={compact ? 'space-y-2' : 'space-y-3'}>
            {faq!.map((item) => (
              <MfgCard key={item.id} padding="sm" className="border-stone-200">
                <p className="font-semibold text-stone-900 text-sm">{item.question}</p>
                <p className="mt-1.5 text-sm text-stone-700">{item.answerEn}</p>
                {item.answerTe ? (
                  <p className="mt-1.5 text-sm text-stone-600 border-t border-stone-100 pt-2">{item.answerTe}</p>
                ) : null}
              </MfgCard>
            ))}
          </div>
        </div>
      ) : null}

      {hasFlows
        ? webFlows!.map((flow) => (
            <div key={flow.id} className="space-y-2">
              <MfgSectionHeader title={flow.title} hint={flow.titleTe} />
              <ol className="space-y-2">
                {flow.steps.map((s) => (
                  <li key={s.order}>
                    <MfgCard padding="sm" className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-stone-900">
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-900 text-xs mr-2">
                            {s.order}
                          </span>
                          {s.label}
                        </p>
                        <p className="mt-1 text-sm text-stone-700 pl-8">{s.detailEn}</p>
                        {s.detailTe ? (
                          <p className="mt-1 text-sm text-stone-600 pl-8">{s.detailTe}</p>
                        ) : null}
                      </div>
                      <Link
                        href={s.href}
                        className="shrink-0 text-xs font-semibold text-emerald-800 hover:underline"
                      >
                        Open →
                      </Link>
                    </MfgCard>
                  </li>
                ))}
              </ol>
            </div>
          ))
        : null}
    </section>
  );
}
