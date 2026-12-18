'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import { BranchOperationsDesk } from '@/features/manufacturing/branches/branch-operations-desk';

export default function BranchOperationsPage() {
  const { id } = useParams<{ id: string }>();

  return (
    <div className="space-y-4 pb-10 max-w-2xl">
      <Link
        href={`/manufacturing/branches/${id}`}
        className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900"
      >
        <ArrowLeft size={16} />
        Branch home
      </Link>
      <MfgPageHeader title="Tools & hygiene" subtitle="Servicing, cleaning & compliance logs" />
      <BranchOperationsDesk retailBranchId={id} />
    </div>
  );
}
