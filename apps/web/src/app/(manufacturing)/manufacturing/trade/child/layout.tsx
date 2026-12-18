'use client';

import { Suspense } from 'react';
import { ChildDeskNav } from '@/features/manufacturing/trade-depot/child-desk-nav';

export default function ChildCompanyDeskLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <Suspense fallback={null}>
        <ChildDeskNav />
      </Suspense>
      {children}
    </div>
  );
}
