'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, MapPin, Receipt, Store } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { formatInr } from '@/lib/utils';
import { MfgCard, MfgLoadingPanel } from '@/components/manufacturing/manufacturing-ui';

const ROLE_LABEL: Record<string, string> = {
  MANAGER: 'Branch manager',
  SALES: 'Sales',
  ASSISTANT: 'Assistant',
};

type BranchRow = {
  id: string;
  name: string;
  code: string;
  city?: string | null;
  state?: string | null;
  monthSales?: number;
  monthBillCount?: number;
  myStaffRole?: string;
  branchProfile?: { displayName?: string };
};

export default function BranchManagerHomePage() {
  const router = useRouter();

  const q = useQuery({
    queryKey: ['mfg-my-retail-branches'],
    queryFn: manufacturingApi.myRetailBranches,
  });

  const branches = (q.data?.branches ?? []) as BranchRow[];

  useEffect(() => {
    if (!q.isSuccess || branches.length !== 1) return;
    router.replace(`/manufacturing/branches/${branches[0].id}`);
  }, [q.isSuccess, branches, router]);

  if (q.isLoading) return <MfgLoadingPanel label="Loading your branches…" />;

  if (q.isError) {
    const msg =
      q.error instanceof ApiError
        ? q.error.message
        : 'Could not load branches. Check your login and try again.';
    return (
      <MfgCard className="text-center py-10 space-y-2">
        <p className="text-sm text-stone-600">{msg}</p>
        <p className="text-xs text-stone-500">
          If this persists, restart API: <code className="font-mono">make dev</code>
        </p>
      </MfgCard>
    );
  }

  if (!branches.length) {
    return (
      <MfgCard className="text-center py-10 space-y-3">
        <Store className="mx-auto text-emerald-700" size={36} />
        <h1 className="text-lg font-bold text-stone-900">No branch assigned yet</h1>
        <p className="text-sm text-stone-600 max-w-sm mx-auto">
          Ask company HR to add you as branch staff (Manager / Sales) and approve your assignment.
        </p>
      </MfgCard>
    );
  }

  if (branches.length === 1) {
    return <MfgLoadingPanel label="Opening your branch…" />;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-stone-900">Your branches</h1>
        <p className="text-sm text-stone-600 mt-1">Pick a branch to open counter sales, stock & expenses.</p>
      </div>

      <ul className="space-y-3">
        {branches.map((b) => {
          const label = String(b.branchProfile?.displayName || b.name);
          const location = [b.city, b.state].filter(Boolean).join(', ');
          return (
            <li key={b.id}>
              <Link href={`/manufacturing/branches/${b.id}`}>
                <MfgCard
                  padding="md"
                  className="flex items-center gap-4 hover:border-emerald-300 hover:shadow-md transition group"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                    <Store size={22} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-stone-900 truncate">{label}</p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {b.code}
                      {b.myStaffRole ? ` · ${ROLE_LABEL[b.myStaffRole] ?? b.myStaffRole}` : ''}
                    </p>
                    {location ? (
                      <p className="text-xs text-stone-500 flex items-center gap-1 mt-1">
                        <MapPin size={12} /> {location}
                      </p>
                    ) : null}
                    <p className="text-xs text-emerald-800 mt-2 flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Receipt size={12} /> MTD {formatInr(Number(b.monthSales ?? 0))}
                      </span>
                      <span>{Number(b.monthBillCount ?? 0)} bills</span>
                    </p>
                  </div>
                  <ChevronRight
                    size={20}
                    className="shrink-0 text-stone-400 group-hover:text-emerald-700"
                  />
                </MfgCard>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
