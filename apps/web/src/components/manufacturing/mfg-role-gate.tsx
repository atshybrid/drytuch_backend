'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MfgCard } from '@/components/manufacturing/manufacturing-ui';

/** Redirect when the current role lacks access (finance pages, income, etc.) */
export function MfgRoleGate({
  allowed,
  redirectTo = '/manufacturing',
  children,
}: {
  allowed: boolean;
  redirectTo?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();

  useEffect(() => {
    if (!allowed) router.replace(redirectTo);
  }, [allowed, redirectTo, router]);

  if (!allowed) {
    return (
      <MfgCard padding="sm" className="text-sm text-stone-600">
        You don&apos;t have access to this section.
      </MfgCard>
    );
  }

  return <>{children}</>;
}
