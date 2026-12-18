'use client';

import { useQuery } from '@tanstack/react-query';
import { salonApi } from '@/lib/api/salon';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { SalonCard, SalonFieldLabel } from '@/components/salon/salon-ui';

type StaffStat = {
  id: string;
  name: string;
  role: string;
  color?: string | null;
  commissionPct: number;
  today: {
    services: number;
    visitServices: number;
    revenue: number;
    commission: number;
    tips: number;
  };
  earningsToday: number;
};

export function BillingTherapistBoard({ compact }: { compact?: boolean }) {
  const { data, isLoading } = useQuery({
    queryKey: ['salon-staff-daily'],
    queryFn: () => salonApi.staffDailyStats(),
    refetchInterval: 60000,
  });

  const staff = (data?.staff ?? []) as StaffStat[];

  if (compact) {
    return (
      <div className="rounded-xl border border-[#1F4D3A]/10 bg-white/90 p-2">
        <p className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-[#5C6B63]">
          Therapist today
        </p>
        {isLoading && <p className="text-xs text-[#5C6B63]">Loading…</p>}
        <div className="flex gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden">
          {staff.map((s) => (
            <div
              key={s.id}
              className="shrink-0 rounded-lg border border-[#1F4D3A]/10 bg-[#F7F3EC]/80 px-2.5 py-1.5"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: s.color ?? '#1F4D3A' }}
                />
                <span className="text-xs font-semibold text-[#1A2420]">{s.name}</span>
              </div>
              <p className="mt-0.5 text-2xs text-[#5C6B63]">
                {s.today.services} svc · {formatInr(s.earningsToday)}
              </p>
            </div>
          ))}
        </div>
        {!isLoading && staff.length === 0 && (
          <p className="text-xs text-[#5C6B63]">No staff data</p>
        )}
      </div>
    );
  }

  return (
    <SalonCard className="space-y-3">
      <div>
        <SalonFieldLabel>Therapist today</SalonFieldLabel>
        <p className="text-xs text-[#5C6B63]">
          Services · commission · tips · daily earnings
        </p>
      </div>
      {isLoading && <p className="text-sm text-[#5C6B63]">Loading…</p>}
      <ul className="space-y-2">
        {staff.map((s) => (
          <li
            key={s.id}
            className={cn(
              'rounded-xl border border-[#1F4D3A]/10 bg-[#F7F3EC]/80 text-sm',
              compact ? 'p-2' : 'p-3',
            )}
          >
            <div className="flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: s.color ?? '#1F4D3A' }}
              />
              <span className="font-semibold text-[#1A2420]">{s.name}</span>
              <span className="text-2xs uppercase text-[#5C6B63]">{s.role}</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-[#5C6B63]">
              <span>{s.today.services} billed</span>
              <span>{s.today.visitServices} in room</span>
              <span>Rev {formatInr(s.today.revenue)}</span>
              <span>{s.commissionPct}% comm {formatInr(s.today.commission)}</span>
              <span>Tips {formatInr(s.today.tips)}</span>
              <span className="font-semibold text-[#1F4D3A]">
                Today {formatInr(s.earningsToday)}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {!isLoading && staff.length === 0 && (
        <p className="text-sm text-[#5C6B63]">No staff — add in Settings / seed</p>
      )}
    </SalonCard>
  );
}
