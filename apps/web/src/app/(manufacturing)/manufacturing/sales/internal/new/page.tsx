'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import NewSaleDesktopPage from '../../new/new-sale-desktop';

export default function InternalGroupSalePage() {
  return (
    <>
      <div className="lg:hidden mb-4">
        <Link
          href="/manufacturing/sales/internal"
          className="inline-flex items-center gap-1 text-sm font-medium text-emerald-800"
        >
          <ChevronLeft size={18} />
          Child company bills
        </Link>
        <h1 className="text-lg font-bold text-stone-900 mt-2">Internal sale (child company)</h1>
        <p className="text-xs text-stone-500">Invoice + credit on manufacturing company books</p>
      </div>
      <NewSaleDesktopPage internalGroupSales />
    </>
  );
}
