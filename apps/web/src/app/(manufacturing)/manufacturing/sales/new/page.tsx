'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { SalesMobileForm } from '@/features/manufacturing/sales/sales-mobile-form';
import NewSaleDesktopPage from './new-sale-desktop';

export default function NewSalePage() {
  return (
    <>
      <div className="lg:hidden">
        <header className="mb-4 flex items-center gap-2">
          <Link
            href="/manufacturing/sales"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 text-stone-600"
            aria-label="Back to sales"
          >
            <ChevronLeft size={20} />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-stone-900">New sale</h1>
            <p className="text-2xs text-stone-500">Step-by-step invoice</p>
          </div>
        </header>
        <SalesMobileForm basePath="/manufacturing" />
      </div>
      <div className="hidden lg:block">
        <NewSaleDesktopPage />
      </div>
    </>
  );
}
