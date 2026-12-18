'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Banknote,
  ClipboardList,
  Package,
  Receipt,
  Settings,
  Store,
  Users,
} from 'lucide-react';
import { MobileShell } from '@/components/mobile/MobileShell';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { formatInr } from '@/lib/utils';
import { MfgPageLoader } from '@/components/manufacturing/manufacturing-ui';

const TYPE_LABEL: Record<string, string> = {
  DIRECT: 'Direct outlet',
  CHANNEL_PARTNER: 'Partner outlet',
  MOVING: 'Moving stall',
};

export default function MobileBranchHubPage() {
  const { id } = useParams<{ id: string }>();

  const q = useQuery({
    queryKey: ['mfg-retail-branch', id],
    queryFn: () => manufacturingApi.getRetailBranch(id),
  });

  const branch = q.data?.branch as Record<string, unknown> | undefined;
  const profile = (branch?.branchProfile ?? {}) as Record<string, unknown>;
  const stock = (branch?.stockSummary ?? {}) as Record<string, unknown>;
  const displayName = String(profile.displayName || branch?.name || 'Branch');

  const tiles = [
    {
      href: `/m/manufacturing/branches/${id}/sale`,
      label: 'Counter sale',
      desc: 'Bill & 80mm print',
      icon: Receipt,
      primary: true,
    },
    {
      href: `/m/manufacturing/branches/${id}/stock-request`,
      label: 'Request stock',
      desc: 'Ask HQ for FG',
      icon: Package,
    },
    {
      href: `/manufacturing/branches/${id}/expenses`,
      label: 'Expenses',
      desc: 'Submit & track',
      icon: Banknote,
    },
    {
      href: `/m/manufacturing/branches/${id}/audits`,
      label: 'Stock audit',
      desc: 'Physical count',
      icon: ClipboardList,
    },
    {
      href: `/manufacturing/branches/${id}`,
      label: 'Team',
      desc: 'Staff & attendance',
      icon: Users,
    },
    {
      href: `/manufacturing/branches/${id}/settings`,
      label: 'Settings',
      desc: 'GST, logo, invoice',
      icon: Settings,
    },
  ];

  if (branch?.branchType === 'MOVING') {
    tiles.splice(4, 0, {
      href: `/m/manufacturing/branches/${id}/day-close`,
      label: 'Day close',
      desc: 'Stall end of day',
      icon: Store,
    });
  }

  return (
    <MobileShell title={displayName} subtitle={TYPE_LABEL[String(branch?.branchType)] ?? 'Branch'} backHref="/m/manufacturing/branches">
      {q.isLoading ? (
        <MfgPageLoader label="Loading…" />
      ) : (
        <div className="p-4 space-y-4">
          <div className="rounded-2xl bg-gradient-to-br from-emerald-800 to-emerald-950 text-white p-4 shadow-lg">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
                <Store size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold truncate">{displayName}</p>
                <p className="text-sm text-emerald-100/90">{String(branch?.code ?? '')}</p>
                {profile.gstin ? (
                  <p className="text-xs text-emerald-100/80 mt-1">GSTIN {String(profile.gstin)}</p>
                ) : null}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-center">
              <div className="rounded-xl bg-white/10 px-3 py-2">
                <p className="text-xs text-emerald-100/80">MTD sales</p>
                <p className="font-semibold tabular-nums">{formatInr(Number(branch?.monthSales ?? 0))}</p>
              </div>
              <div className="rounded-xl bg-white/10 px-3 py-2">
                <p className="text-xs text-emerald-100/80">Stock units</p>
                <p className="font-semibold tabular-nums">{Number(stock.totalQty ?? 0)}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {tiles.map((t) => {
              const Icon = t.icon;
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  className={`rounded-2xl border p-4 flex flex-col gap-2 min-h-[108px] ${
                    t.primary
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                      : 'border-stone-200 bg-white text-stone-900'
                  }`}
                >
                  <Icon size={20} className={t.primary ? 'text-emerald-800' : 'text-stone-600'} />
                  <div>
                    <p className="font-semibold text-sm">{t.label}</p>
                    <p className="text-xs text-stone-500">{t.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </MobileShell>
  );
}
