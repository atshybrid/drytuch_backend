'use client';

import { GumastaBusinessAgent } from '@/features/manufacturing/agent/gumasta-business-agent';

export default function ManufacturingAgentPage() {
  return (
    <div className="-mx-3 w-[calc(100%+1.5rem)] max-w-none sm:mx-0 sm:w-full">
      <div className="rounded-none bg-stone-100/80 p-2 sm:rounded-3xl sm:p-3 md:p-4">
        <GumastaBusinessAgent />
      </div>
    </div>
  );
}
