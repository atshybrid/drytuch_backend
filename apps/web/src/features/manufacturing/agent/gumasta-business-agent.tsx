'use client';

import { useMemo, useRef, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  AgentDeskHero,
  AgentLiveSidePanel,
  AgentReplyVisual,
  agentReplyHeadline,
  type AgentDeskSnapshot,
} from './agent-reply-visual';
import {
  AgentCashExamResultCard,
  type AgentCashExamPayload,
} from './agent-cash-exam-result';
import {
  AgentBranchPaymentSalesCard,
  type AgentBranchPaymentSalesPayload,
} from './agent-branch-payment-sales-result';
import { downloadCsv } from '@/lib/csv-export';
import { useMfgAgentVoice } from './use-mfg-agent-voice';
import './gumasta-agent.css';

const CHIPS = [
  'Today all branches sales and net profit',
  '20115-kesava today cash upi card sales',
  'Cash examination — branch cash vs physical',
  'Branch wise discount report today',
  'Child company wise list',
  'Lowest sales branches today',
  'GST collected and what to file',
  'Gross profit and expenses summary',
];

type ChatMessage = { role: 'user' | 'assistant'; content: string };
type AgentSession = {
  pendingSlot?: 'period' | 'metric' | 'scope' | 'cash_exam';
  draftQuestion?: string;
  cashExam?: Record<string, unknown>;
};

type AssistantTurn = {
  role: 'assistant';
  content: string;
  answerFull: string;
  focus: string;
  needsClarification?: boolean;
  desk?: AgentDeskSnapshot;
  cashExam?: AgentCashExamPayload;
  branchPaymentSales?: AgentBranchPaymentSalesPayload;
};

type Turn = ChatMessage | AssistantTurn;

function isAssistantTurn(m: Turn): m is AssistantTurn {
  return m.role === 'assistant' && 'focus' in m;
}

function parseDesk(raw: Record<string, unknown> | undefined): AgentDeskSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  return raw as AgentDeskSnapshot;
}

export function GumastaBusinessAgent() {
  const qc = useQueryClient();
  const [question, setQuestion] = useState('');
  const [legalEntityId, setLegalEntityId] = useState('');
  const [messages, setMessages] = useState<Turn[]>([]);
  const [session, setSession] = useState<AgentSession>({});
  const [replyOptions, setReplyOptions] = useState<string[]>(CHIPS);
  const [lastFocus, setLastFocus] = useState('overview');
  const [voiceReply, setVoiceReply] = useState(true);
  const [replyLang, setReplyLang] = useState<'te' | 'en'>('te');
  const scrollRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<(q: string) => void>(() => {});
  const voice = useMfgAgentVoice({
    recognitionLang: replyLang === 'te' ? 'te-IN' : 'en-IN',
    onFinalTranscript: (text) => {
      setQuestion(text);
      submitRef.current(text);
    },
    onInterim: (text) => setQuestion(text),
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const entitiesQ = useQuery({
    queryKey: ['mfg-org-legal-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
    staleTime: 300_000,
  });

  const deskQ = useQuery({
    queryKey: ['mfg-agent-desk', legalEntityId],
    queryFn: () => manufacturingApi.agentDesk({ legalEntityId: legalEntityId || undefined }),
    staleTime: 60_000,
  });

  const askM = useMutation({
    mutationFn: (payload: { text: string; history: ChatMessage[]; sess: AgentSession }) =>
      manufacturingApi.agentAsk({
        question: payload.text,
        legalEntityId: legalEntityId || undefined,
        language: replyLang,
        messages: payload.history,
        session: Object.keys(payload.sess).length ? payload.sess : undefined,
      }),
    onSuccess: (data, vars) => {
      const focus = String(data.focus ?? 'overview');
      const needsClarification = Boolean(data.needsClarification);
      const desk = parseDesk(data.desk as Record<string, unknown> | undefined);
      const cashExam = data.cashExam as AgentCashExamPayload | undefined;
      const branchPaymentSales = data.branchPaymentSales as AgentBranchPaymentSalesPayload | undefined;
      const answer = String(data.answer ?? '');
      const headline = needsClarification
        ? answer.split('\n')[0]
        : cashExam || branchPaymentSales
          ? answer.split('\n')[0]
          : answer.split('\n')[0] || (desk ? agentReplyHeadline(focus, desk) : '');

      setMessages((prev) => [
        ...prev,
        { role: 'user', content: vars.text },
        {
          role: 'assistant',
          content: headline,
          answerFull: answer,
          focus,
          needsClarification,
          desk: needsClarification || cashExam || branchPaymentSales ? undefined : desk,
          cashExam,
          branchPaymentSales,
        },
      ]);
      setLastFocus(focus);
      setSession((data.session as AgentSession) ?? {});
      setReplyOptions((data.replyOptions as string[])?.length ? (data.replyOptions as string[]) : CHIPS);
      if (data.desk) {
        qc.setQueryData(['mfg-agent-desk', legalEntityId], data.desk);
      }
      setQuestion('');
      if (voiceReply && answer && !needsClarification) {
        const tts =
          typeof data.ttsHeadline === 'string' && data.ttsHeadline.trim()
            ? data.ttsHeadline
            : answer.split('\n')[0];
        voice.speak(tts);
      }
    },
  });

  const desk = useMemo(() => parseDesk(deskQ.data as Record<string, unknown> | undefined), [deskQ.data]);

  const showDeskChrome = useMemo(() => {
    const last = [...messages].reverse().find((m) => isAssistantTurn(m) && !m.needsClarification);
    if (last && isAssistantTurn(last) && (last.cashExam || last.branchPaymentSales)) return false;
    return true;
  }, [messages]);

  const entityOptions = useMemo(() => {
    return (entitiesQ.data?.legalEntities ?? []) as Array<{
      id: string;
      legalName: string;
      isPrimary?: boolean;
    }>;
  }, [entitiesQ.data]);

  const historyForApi = useMemo((): ChatMessage[] => {
    return messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));
  }, [messages]);

  const submit = (q: string) => {
    const text = q.trim();
    if (!text || askM.isPending) return;
    askM.mutate({ text, history: historyForApi, sess: session });
  };
  submitRef.current = submit;

  const exportCsv = async () => {
    const from = desk?.period?.from;
    const to = desk?.period?.to;
    const res = await manufacturingApi.agentExportDeskCsv({
      from,
      to,
      legalEntityId: legalEntityId || undefined,
    });
    downloadCsv(res.csv, res.filename);
  };

  return (
    <div className="ga-shell mx-auto max-w-6xl space-y-5 p-2 sm:p-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">Gumasta business agent</h1>
        <p className="text-sm text-stone-600">
          తెలుగు / English — ఒక సారి ఒక topic (హాజరు, sales, GST, **cash examination**…). Cash dispute: “Cash examination kesava” → staff list + mobile → physical ₹ → verdict + PDF link.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs font-semibold uppercase text-stone-500">Answer language</label>
        <select
          className="h-10 rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium shadow-sm"
          value={replyLang}
          onChange={(e) => setReplyLang(e.target.value as 'te' | 'en')}
        >
          <option value="te">తెలుగు (voice + AI)</option>
          <option value="en">English</option>
        </select>
        <label className="text-xs font-semibold uppercase text-stone-500">GST company</label>
        <select
          className="h-10 rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium shadow-sm"
          value={legalEntityId}
          onChange={(e) => {
            setLegalEntityId(e.target.value);
            setMessages([]);
            setSession({});
          }}
        >
          <option value="">All child companies</option>
          {entityOptions.map((e) => (
            <option key={e.id} value={e.id}>
              {e.legalName}{e.isPrimary ? ' (primary)' : ''}
            </option>
          ))}
        </select>
        {desk ? (
          <>
            <button
              type="button"
              onClick={() => exportCsv().catch(() => undefined)}
              className="h-10 rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-800 shadow-sm hover:bg-stone-50"
            >
              Download CSV
            </button>
            <button
              type="button"
              onClick={() =>
                manufacturingApi
                  .agentOpenDeskReport({
                    from: desk.period?.from,
                    to: desk.period?.to,
                    legalEntityId: legalEntityId || undefined,
                  })
                  .catch(() => undefined)
              }
              className="h-10 rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-800 shadow-sm hover:bg-stone-50"
            >
              PDF report
            </button>
            <label className="flex items-center gap-2 text-xs text-stone-600">
              <input
                type="checkbox"
                checked={voiceReply}
                onChange={(e) => setVoiceReply(e.target.checked)}
              />
              Voice reply
            </label>
          </>
        ) : null}
      </div>

      {desk && showDeskChrome ? <AgentDeskHero desk={desk} /> : null}

      <div className={showDeskChrome ? 'grid gap-6 lg:grid-cols-5' : 'grid gap-6'}>
        <div className={showDeskChrome ? 'space-y-4 lg:col-span-3' : 'space-y-4'}>
          <div
            ref={scrollRef}
            className="max-h-[min(520px,58vh)] space-y-4 overflow-y-auto rounded-2xl border border-stone-200 bg-[var(--ga-bg)] p-4"
          >
            {messages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-left text-sm text-stone-700">
                <p className="font-semibold text-stone-900">Examples (any style works)</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-stone-600">
                  <li>today all sale enta</li>
                  <li>eeroju sales enti</li>
                  <li>GST collected today</li>
                  <li>lowest sales branches</li>
                  <li>child company wise list</li>
                  <li>net profit and expenses</li>
                </ul>
              </div>
            ) : (
              messages.map((m, i) =>
                m.role === 'user' ? (
                  <div key={i} className="ga-chat-user">{m.content}</div>
                ) : isAssistantTurn(m) ? (
                  <div key={i} className="ga-chat-assist">
                    {m.branchPaymentSales ? (
                      <AgentBranchPaymentSalesCard data={m.branchPaymentSales} />
                    ) : m.cashExam ? (
                      <AgentCashExamResultCard data={m.cashExam} telugu={replyLang === 'te'} />
                    ) : m.needsClarification ? (
                      <p className="ga-chat-assist-text">{m.answerFull}</p>
                    ) : (
                      <>
                        <div className="ga-answer-text mb-2 whitespace-pre-wrap rounded-xl border border-emerald-100 bg-white px-3 py-2.5 text-sm leading-relaxed text-stone-800 shadow-sm">
                          {m.answerFull}
                        </div>
                        <AgentReplyVisual
                          focus={m.focus}
                          desk={m.desk}
                          needsClarification={m.needsClarification}
                          answer={m.answerFull}
                        />
                      </>
                    )}
                  </div>
                ) : null,
              )
            )}
            {askM.isPending ? (
              <p className="text-xs text-stone-500 animate-pulse">Loading live numbers…</p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            {replyOptions.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => submit(c)}
                disabled={askM.isPending}
                className="rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 shadow-sm hover:bg-emerald-50 disabled:opacity-50"
              >
                {c}
              </button>
            ))}
          </div>

          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit(question);
            }}
          >
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="తెలుగు లేదా English — ఉదా: ఈరోజు హాజరు"
              lang={replyLang === 'te' ? 'te' : 'en'}
              className="min-w-0 flex-1 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm shadow-sm"
            />
            {voice.supported ? (
              <button
                type="button"
                onClick={() => (voice.listening ? voice.stop() : voice.start())}
                disabled={askM.isPending}
                className={`rounded-2xl border px-4 py-3 text-sm font-semibold shadow-sm disabled:opacity-50 ${
                  voice.listening
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-stone-200 bg-white text-stone-800'
                }`}
                aria-label={voice.listening ? 'Stop listening' : 'Speak question'}
              >
                {voice.listening ? 'Stop' : 'Mic'}
              </button>
            ) : null}
            <button
              type="submit"
              disabled={askM.isPending}
              className="rounded-2xl bg-[var(--ga-dock)] px-5 py-3 text-sm font-semibold text-white shadow-md disabled:opacity-50"
            >
              Send
            </button>
          </form>

          {voice.voiceError ? (
            <p className="text-sm text-amber-800">{voice.voiceError}</p>
          ) : null}
          {askM.isError ? (
            <p className="text-sm text-red-700">
              {askM.error instanceof ApiError ? askM.error.message : 'Could not get answer'}
            </p>
          ) : null}
          {deskQ.isError ? (
            <p className="text-sm text-red-700">
              {deskQ.error instanceof ApiError ? deskQ.error.message : 'Could not load desk'}
              <button
                type="button"
                className="ml-2 font-semibold underline"
                onClick={() => deskQ.refetch()}
              >
                Retry
              </button>
            </p>
          ) : null}
        </div>

        <div className={showDeskChrome ? 'hidden lg:block lg:col-span-2' : 'hidden'}>
          {desk ? (
            <AgentLiveSidePanel desk={desk} />
          ) : deskQ.isError ? (
            <div className="ga-panel p-6 text-center text-sm text-red-700">
              Desk unavailable — start API: <code className="text-xs">pnpm dev:api</code>
            </div>
          ) : (
            <div className="ga-panel p-6 text-center text-sm text-stone-500">Loading desk…</div>
          )}
        </div>
      </div>

      {desk && showDeskChrome && lastFocus !== 'clarify_metric' && lastFocus !== 'clarify_period' ? (
        <section className="lg:hidden">
          <AgentLiveSidePanel desk={desk} />
        </section>
      ) : null}
    </div>
  );
}
