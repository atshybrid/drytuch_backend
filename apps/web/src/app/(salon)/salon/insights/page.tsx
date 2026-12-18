'use client';

import { useQuery } from '@tanstack/react-query';
import { salonApi } from '@/lib/api/salon';
import { formatInr } from '@/lib/utils';

export default function SalonInsightsPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['salon-insights'],
    queryFn: () =>
      salonApi.insights() as Promise<{
        periodDays?: number;
        newClients?: number;
        topServices?: Array<{ name: string; qty: number; revenue: number }>;
        staffPerformance?: Array<{ name: string; revenue: number }>;
      }>,
    retry: 1,
  });

  const errMsg =
    error instanceof Error ? error.message : isError ? 'Could not load business insights' : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl text-[#1F4D3A]">
            Business tools
          </h1>
          <p className="mt-1 text-sm text-[#5C6B63]">
            Last {data?.periodDays ?? 30} days — top services & staff performance
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="rounded-xl border border-[#1F4D3A]/20 px-4 py-2 text-sm text-[#1F4D3A]"
        >
          Refresh
        </button>
      </div>

      {errMsg && (
        <div className="rounded-[1.5rem] border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900">
          <p className="font-medium">Business insights unavailable</p>
          <p className="mt-1 text-red-800">{errMsg}</p>
          <p className="mt-2 text-xs text-red-700">
            Ensure API is running and you have paid invoices in the last 30 days.
          </p>
        </div>
      )}

      <div className="rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 px-5 py-4">
        <p className="text-xs uppercase tracking-wide text-[#8B6B4A]">New clients</p>
        <p className="mt-1 font-[family-name:var(--font-display)] text-4xl text-[#1F4D3A]">
          {isLoading ? '…' : (data?.newClients ?? 0)}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 p-5">
          <h2 className="font-[family-name:var(--font-display)] text-xl text-[#1F4D3A]">
            Top services
          </h2>
          <ul className="mt-4 space-y-3">
            {(data?.topServices ?? []).map((s, i) => (
              <li key={`${s.name}-${i}`} className="flex justify-between text-sm">
                <span>
                  {s.name} · {s.qty} sold
                </span>
                <span className="font-medium">{formatInr(s.revenue)}</span>
              </li>
            ))}
            {!isLoading && !errMsg && !(data?.topServices ?? []).length && (
              <li className="text-sm text-[#5C6B63]">Bill some services to see insights</li>
            )}
          </ul>
        </section>
        <section className="rounded-[1.5rem] border border-[#1F4D3A]/10 bg-white/80 p-5">
          <h2 className="font-[family-name:var(--font-display)] text-xl text-[#1F4D3A]">
            Staff performance
          </h2>
          <ul className="mt-4 space-y-3">
            {(data?.staffPerformance ?? []).map((s, i) => (
              <li key={`${s.name}-${i}`} className="flex justify-between text-sm">
                <span>{s.name}</span>
                <span className="font-medium">{formatInr(s.revenue)}</span>
              </li>
            ))}
            {!isLoading && !errMsg && !(data?.staffPerformance ?? []).length && (
              <li className="text-sm text-[#5C6B63]">Assign staff on invoices to track</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
