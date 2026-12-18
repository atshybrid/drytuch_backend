'use client';

import { MfgCommandCenter } from '@/features/manufacturing/dashboard/mfg-command-center';

export default function ManufacturingDashboardPage() {
  return (
    <div className="-mx-3 w-[calc(100%+1.5rem)] max-w-none overflow-x-hidden sm:mx-0 sm:w-full">
      <div className="rounded-none bg-stone-100/80 p-2 sm:rounded-3xl sm:p-3 md:p-4">
        <MfgCommandCenter />
      </div>
    </div>
  );
}
