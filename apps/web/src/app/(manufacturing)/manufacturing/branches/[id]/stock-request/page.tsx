'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BranchStockRequestForm } from '@/features/manufacturing/branches/branch-stock-request-form';
import { useMobileViewport } from '@/lib/use-mobile-viewport';

export default function BranchStockRequestPage() {
  const { id } = useParams<{ id: string }>();
  const mobileLayout = useMobileViewport();

  return (
    <div className="space-y-4">
      {mobileLayout && (
        <div className="flex items-center gap-3">
          <Link
            href={`/manufacturing/branches/${id}/stock`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-stone-200 active:bg-stone-50"
            aria-label="Back to stock"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-stone-900">New stock request</h1>
            <p className="text-xs text-stone-500">HQ will approve & dispatch</p>
          </div>
        </div>
      )}
      <BranchStockRequestForm branchId={id} />
    </div>
  );
}
