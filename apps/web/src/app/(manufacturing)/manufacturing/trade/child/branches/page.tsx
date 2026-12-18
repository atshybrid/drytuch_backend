'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BranchStockRequestsDesk } from '@/features/manufacturing/branches/branch-stock-requests-desk';
import { BranchStockReturnsDesk } from '@/features/manufacturing/branches/branch-stock-returns-desk';
import { BranchSaleReturnsDesk } from '@/features/manufacturing/branches/branch-sale-returns-desk';

type Tab = 'requests' | 'returns' | 'sale-returns';

export default function ChildBranchesRequestsPage() {
  const [tab, setTab] = useState<Tab>('requests');

  return (
    <div className="space-y-4">
      <p className="text-sm text-stone-600 leading-relaxed max-w-3xl">
        Outlet <strong>requests</strong> live here — approve and send from your{' '}
        <Link href="/manufacturing/trade/child/stock" className="font-semibold text-emerald-800 underline">
          company depot stock
        </Link>
        . Factory orders are only for pieces your depot does not have yet.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('requests')}
          className={`rounded-full px-4 py-2 text-sm font-semibold ${
            tab === 'requests' ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Stock requests
        </button>
        <button
          type="button"
          onClick={() => setTab('returns')}
          className={`rounded-full px-4 py-2 text-sm font-semibold ${
            tab === 'returns' ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Stock returns
        </button>
        <button
          type="button"
          onClick={() => setTab('sale-returns')}
          className={`rounded-full px-4 py-2 text-sm font-semibold ${
            tab === 'sale-returns' ? 'bg-emerald-800 text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          Sale returns
        </button>
      </div>
      {tab === 'requests' ? (
        <BranchStockRequestsDesk variant="child-depot" />
      ) : tab === 'returns' ? (
        <BranchStockReturnsDesk variant="child-depot" />
      ) : (
        <BranchSaleReturnsDesk variant="child-depot" />
      )}
    </div>
  );
}
