'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, X } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import { cn, formatInr } from '@/lib/utils';

const PERIODS = [
  [7, 'Last 7 days'],
  [30, 'Last 30 days'],
  [90, 'Last 90 days'],
] as const;

/** Ready-to-paste tracking parameters for each ad platform. */
const LINK_TEMPLATES = [
  {
    name: 'Google Ads',
    where: 'Campaign → Settings → Campaign URL options → Final URL suffix',
    value: 'utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_term={keyword}',
  },
  {
    name: 'Meta (Facebook / Instagram) ads',
    where: 'Ad → Destination → Tracking → URL parameters',
    value:
      'utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}',
  },
  {
    name: 'Instagram bio / WhatsApp status',
    where: 'Paste after your shop link, e.g. nishcrafts.in/?…',
    value: 'utm_source=instagram&utm_medium=bio&utm_campaign=profile',
  },
];

function copy(text: string) {
  void navigator.clipboard
    .writeText(text)
    .then(() => toast.success('Copied'))
    .catch(() => toast.error('Could not copy'));
}

export default function AdminMarketingPage() {
  const [days, setDays] = useState<number>(30);
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-marketing', days],
    queryFn: () => adminApi.marketing(days),
  });
  const { data: settingsRes } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => adminApi.settings(),
  });
  const s = settingsRes?.settings ?? {};
  const has = (k: string) => {
    const v = String(s[k] ?? '').trim();
    return v.length > 0 && v !== 'null';
  };
  const checks = [
    ['Google Analytics 4', has('googleAnalyticsId'), 'Visits, add-to-cart and purchases'],
    ['Google Ads conversion', has('googleAdsId') && has('googleAdsPurchaseLabel'), 'Counts sales from Google ads'],
    ['Meta Pixel', has('metaPixelId'), 'Facebook / Instagram ad tracking in the browser'],
    ['Meta Conversions API', has('metaAccessToken'), 'Purchases sent from the server, even with ad blockers'],
  ] as const;

  const tracked = data?.totals.tracked ?? 0;
  const total = data?.totals.orders ?? 0;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1
          className="text-[1.75rem] font-bold leading-tight text-[var(--nc-ink)]"
          style={{ fontFamily: 'var(--font-archivo)' }}
        >
          Marketing
        </h1>
        <p className="text-sm text-muted">Which ads and channels bring your orders.</p>
      </div>

      <div className="adm-chips flex flex-wrap gap-2" role="tablist" aria-label="Period">
        {PERIODS.map(([d, label]) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={days === d}
            onClick={() => setDays(d)}
            className={cn(
              'shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold',
              days === d
                ? 'border-[var(--nc-ochre)] bg-[var(--nc-ochre)] text-[var(--nc-ink)]'
                : 'border-[var(--nc-line)] bg-[var(--nc-panel)]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : error ? (
        <p className="text-sm text-danger">
          {error instanceof ApiError ? error.message : 'Could not load the marketing report'}
        </p>
      ) : data ? (
        <>
          <div className="rounded-2xl bg-[var(--nc-ink)] p-4 text-[var(--nc-paper)]">
            <p className="text-sm opacity-75">Sales (cancelled orders left out)</p>
            <p
              className="text-[2rem] font-bold leading-tight tabular-nums"
              style={{ fontFamily: 'var(--font-archivo)' }}
            >
              {formatInr(data.totals.revenue)}
            </p>
            <p className="mt-1 text-sm opacity-80">
              {total} order{total === 1 ? '' : 's'} · source known for {tracked} of {total}
            </p>
          </div>

          <section className="space-y-2">
            <h2 className="text-base font-semibold">By channel</h2>
            <ul className="adm-group">
              {data.byChannel.length === 0 ? (
                <li className="px-4 py-8 text-center text-sm text-muted">No orders in this period.</li>
              ) : null}
              {data.byChannel.map((r) => (
                <li key={r.channel} className="adm-row">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.channel}</span>
                    <span className="block text-[0.72rem] text-[var(--nc-ink-soft)]">
                      {r.orders} order{r.orders === 1 ? '' : 's'}
                      {r.cancelled ? ` · ${r.cancelled} cancelled` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatInr(r.revenue)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold">By campaign</h2>
            <ul className="adm-group">
              {data.byCampaign.length === 0 ? (
                <li className="px-4 py-6 text-center text-sm text-muted">
                  No campaign-tagged orders yet. Add the tracking parameters below to your ads.
                </li>
              ) : null}
              {data.byCampaign.map((r) => (
                <li key={`${r.channel}|${r.source}|${r.medium}|${r.campaign}`} className="adm-row">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.campaign}</span>
                    <span className="block truncate text-[0.72rem] text-[var(--nc-ink-soft)]">
                      {r.channel} · {r.source}
                      {r.medium ? ` / ${r.medium}` : ''} · {r.orders} order{r.orders === 1 ? '' : 's'}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatInr(r.revenue)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold">Recent orders</h2>
            <ul className="adm-group">
              {data.recent.map((o) => (
                <li key={o.orderNumber} className="adm-row">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{o.orderNumber}</span>
                    <span className="block truncate text-[0.72rem] text-[var(--nc-ink-soft)]">
                      {o.channel}
                      {o.campaign ? ` · ${o.campaign}` : ''}
                      {o.keyword ? ` · “${o.keyword}”` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span
                      className={cn(
                        'block font-semibold tabular-nums',
                        o.status === 'CANCELLED' && 'text-[var(--nc-ink-soft)] line-through',
                      )}
                    >
                      {formatInr(o.total)}
                    </span>
                    <span className="block text-[0.72rem] text-[var(--nc-ink-soft)]">
                      {new Date(o.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted">
              Orders placed before tracking was switched on show as “Direct / unknown”.
            </p>
          </section>
        </>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Tracking status</h2>
        <ul className="adm-group">
          {checks.map(([name, ok, hint]) => (
            <li key={name} className="adm-row">
              <span
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full',
                  ok ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800',
                )}
                aria-label={ok ? 'Set up' : 'Not set up'}
              >
                {ok ? <Check size={15} /> : <X size={15} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{name}</span>
                <span className="block text-[0.72rem] text-[var(--nc-ink-soft)]">{hint}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">
          Add the missing IDs in{' '}
          <Link href="/admin/settings" className="font-semibold underline">
            Settings
          </Link>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Ad link tracking</h2>
        <p className="text-sm text-muted">
          Paste these into each ad so its orders show up by campaign above.
        </p>
        <ul className="adm-group">
          {LINK_TEMPLATES.map((t) => (
            <li key={t.name} className="adm-row items-start">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{t.name}</span>
                <span className="block text-[0.72rem] text-[var(--nc-ink-soft)]">{t.where}</span>
                <code className="mt-1 block break-all text-[0.72rem]">{t.value}</code>
              </span>
              <button
                type="button"
                onClick={() => copy(t.value)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--nc-line)] px-3 py-1.5 text-xs font-semibold"
              >
                <Copy size={13} /> Copy
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
