'use client';

import { ManufacturingMoreSections } from '@/components/manufacturing/manufacturing-more-sections';

export default function ManufacturingMorePage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-lg font-bold text-stone-900">All modules</h1>
        <p className="mt-0.5 text-sm text-stone-500">Plant · Trade · Accounts · HRM — grouped by desk</p>
      </header>
      <ManufacturingMoreSections />
    </div>
  );
}
