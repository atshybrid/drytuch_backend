'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Receipt } from 'lucide-react';
import { salonApi } from '@/lib/api/salon';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { BillingClientBar } from '@/components/salon/billing-client-bar';
import {
  BillingVisitPanel,
  type ActiveVisit,
} from '@/components/salon/billing-visit-panel';

type Dash = {
  stats?: {
    todayAppointments?: number;
    upcoming?: number;
    clients?: number;
    services?: number;
    staff?: number;
    todayRevenue?: number;
    monthRevenue?: number;
  };
  todayBoard?: Array<{
    id: string;
    startAt: string;
    status: string;
    client: { name: string; mobile: string };
    service: { name: string; durationMins: number };
    staff?: { name: string; color?: string | null } | null;
  }>;
  recentInvoices?: Array<{
    id: string;
    invoiceNo: string;
    total: number;
    status: string;
    client?: { name: string };
  }>;
};

export default function SalonDashboardPage() {
  const router = useRouter();
  const [clientId, setClientId] = useState('');
  const [activeVisitId, setActiveVisitId] = useState<string | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['salon-dashboard'],
    queryFn: () => salonApi.dashboard() as Promise<Dash>,
  });

  const { data: services } = useQuery({
    queryKey: ['salon-services'],
    queryFn: salonApi.services,
  });

  const { data: staff } = useQuery({
    queryKey: ['salon-staff'],
    queryFn: salonApi.staff,
  });

  const { data: selectedClientData } = useQuery({
    queryKey: ['salon-client', clientId],
    queryFn: () => salonApi.client(clientId),
    enabled: Boolean(clientId),
  });

  const selectedClientName = (selectedClientData?.client as { name?: string } | undefined)?.name;

  const goToBill = useCallback(
    (visit: ActiveVisit) => {
      router.push(`/salon/billing?visitId=${visit.id}&clientId=${visit.client.id}`);
    },
    [router],
  );

  const s = data?.stats;
  const serviceList = (services?.services ?? []).map((svc) => ({
    id: String(svc.id),
    name: String(svc.name),
  }));
  const staffList = (staff?.staff ?? []).map((m) => ({
    id: String(m.id),
    name: String(m.name),
  }));

  return (
    <div className="space-y-6">
      <header className="animate-[fadeUp_0.5s_ease]">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#8B6B4A]">
          Today at the studio
        </p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl tracking-tight text-[#1F4D3A] md:text-4xl">
          Front desk
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#5C6B63] md:text-base">
          Rooms, walk-ins, and service timers here. When service is done, tap{' '}
          <strong className="text-[#1F4D3A]">Final bill →</strong> to open GST checkout.
        </p>
      </header>

      {isError && (
        <p className="rounded-2xl border border-[#A33B3B]/20 bg-[#A33B3B]/8 px-4 py-3 text-sm text-[#7a2a2a]">
          {error instanceof ApiError ? error.message : 'Could not load dashboard'}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Today', value: s?.todayAppointments ?? '—', hint: 'appointments' },
          { label: 'Revenue today', value: s ? formatInr(s.todayRevenue ?? 0) : '—', hint: 'paid' },
          { label: 'This month', value: s ? formatInr(s.monthRevenue ?? 0) : '—', hint: 'billed' },
          { label: 'Clients', value: s?.clients ?? '—', hint: 'in CMS' },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-[1.25rem] border border-[#1F4D3A]/10 bg-white/70 px-4 py-3 backdrop-blur"
          >
            <p className="text-2xs uppercase tracking-wide text-[#5C6B63]">{card.label}</p>
            <p className="mt-1 font-[family-name:var(--font-display)] text-2xl text-[#1F4D3A]">
              {isLoading ? '…' : card.value}
            </p>
            <p className="mt-0.5 text-2xs text-[#8B6B4A]">{card.hint}</p>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl text-[#1F4D3A] md:text-2xl">
              Rooms & walk-ins
            </h2>
            <p className="text-xs text-[#5C6B63]">Search customer → assign room → track service</p>
          </div>
          <Link
            href="/salon/billing"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F4D3A]/15 bg-white px-3 py-2 text-xs font-semibold text-[#1F4D3A] touch-manipulation hover:bg-[#1F4D3A]/5"
          >
            <Receipt size={14} />
            Direct GST bill
          </Link>
        </div>

        <BillingClientBar compact clientId={clientId} onClientChange={setClientId} />

        <BillingVisitPanel
          variant="desk"
          clientId={clientId}
          clientName={selectedClientName}
          onClientChange={setClientId}
          services={serviceList}
          staff={staffList}
          activeVisitId={activeVisitId}
          onVisitChange={(v) => setActiveVisitId(v?.id ?? null)}
          onNavigateToBill={goToBill}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="font-[family-name:var(--font-display)] text-xl text-[#1F4D3A]">
            Today&apos;s board
          </h2>
          <div className="mt-3 space-y-2">
            {(data?.todayBoard ?? []).length === 0 && (
              <p className="rounded-xl border border-dashed border-[#1F4D3A]/20 bg-white/50 px-4 py-6 text-center text-sm text-[#5C6B63]">
                No appointments yet — create a walk-in from Calendar.
              </p>
            )}
            {(data?.todayBoard ?? []).map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1F4D3A]/10 bg-white/80 px-3 py-2.5"
              >
                <div>
                  <p className="text-sm font-medium text-[#1A2420]">{a.client.name}</p>
                  <p className="text-xs text-[#5C6B63]">
                    {a.service.name} · {a.service.durationMins} min
                    {a.staff ? ` · ${a.staff.name}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium text-[#1F4D3A]">
                    {new Date(a.startAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                  <p className="text-2xs uppercase tracking-wide text-[#8B6B4A]">{a.status}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="font-[family-name:var(--font-display)] text-xl text-[#1F4D3A]">
            Recent bills
          </h2>
          <div className="mt-3 divide-y divide-[#1F4D3A]/10 overflow-hidden rounded-xl border border-[#1F4D3A]/10 bg-white/80">
            {(data?.recentInvoices ?? []).map((inv) => (
              <div key={inv.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                <div>
                  <p className="font-medium">{inv.invoiceNo}</p>
                  <p className="text-xs text-[#5C6B63]">{inv.client?.name ?? '—'}</p>
                </div>
                <div className="text-right">
                  <p className="font-medium">{formatInr(inv.total)}</p>
                  <p className="text-2xs text-[#8B6B4A]">{inv.status}</p>
                </div>
              </div>
            ))}
            {!isLoading && !(data?.recentInvoices ?? []).length && (
              <p className="px-4 py-5 text-center text-sm text-[#5C6B63]">No invoices yet</p>
            )}
          </div>
        </section>
      </div>

      <style jsx global>{`
        @keyframes fadeUp {
          from {
            opacity: 0;
            transform: translateY(12px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}
