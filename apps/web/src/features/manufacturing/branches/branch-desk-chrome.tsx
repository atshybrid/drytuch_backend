'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { LogOut, Store } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { logoutToPortal } from '@/lib/portal-routing';
import { ChangeMpinSheet } from '@/components/mobile/ChangeMpinSheet';
import { getMfgMpinMustChange, isMobileViewport } from '@/lib/mfg-auth';
import { branchDeskHomePath } from '@/features/manufacturing/branches/branch-permissions';
import { useMobileViewport } from '@/lib/use-mobile-viewport';
import { cn } from '@/lib/utils';
import { MfgAgentFab } from '@/features/manufacturing/agent/mfg-agent-fab';

export function BranchDeskChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const mobile = useMobileViewport();
  const [mpinSheetOpen, setMpinSheetOpen] = useState(() => getMfgMpinMustChange() && isMobileViewport());

  const settingsQ = useQuery({
    queryKey: ['mfg-settings'],
    queryFn: manufacturingApi.settings,
    staleTime: 120_000,
  });

  const brandName = String(settingsQ.data?.settings?.businessName ?? 'Vedic Hivery');
  const onHome = pathname.startsWith(branchDeskHomePath());
  const inBranchOps = /\/manufacturing\/branches\/[0-9a-f-]{36}/i.test(pathname);
  const hideChromeHeader = inBranchOps && mobile;

  return (
    <div className="min-h-dvh bg-gradient-to-b from-emerald-50/80 to-stone-50 text-stone-900">
      {!hideChromeHeader && (
        <header
          className={cn(
            'sticky top-0 z-20 border-b border-emerald-900/10 bg-emerald-950 text-white shadow-md pt-safe',
            inBranchOps && 'hidden lg:block',
          )}
        >
          <div
            className={cn(
              'mx-auto flex items-center justify-between gap-3 px-4 py-3',
              inBranchOps ? 'max-w-6xl' : 'max-w-3xl lg:max-w-6xl',
            )}
          >
            <Link href={branchDeskHomePath()} className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700">
                <Store size={20} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{brandName}</p>
                <p className="truncate text-2xs text-emerald-100/80">
                  {onHome ? 'Branch manager desk' : inBranchOps ? 'Branch desk' : 'Branch operations'}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => logoutToPortal('manufacturing')}
              className="flex h-10 items-center gap-2 rounded-xl bg-white/10 px-3 text-sm font-medium hover:bg-white/15"
            >
              <LogOut size={16} aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </header>
      )}

      <main
        className={cn(
          'mx-auto',
          inBranchOps
            ? 'max-w-6xl px-0 py-0 lg:px-6 lg:py-6'
            : 'max-w-3xl px-4 py-5 pb-8 lg:max-w-6xl lg:px-6',
        )}
      >
        {children}
      </main>

      <MfgAgentFab />

      <ChangeMpinSheet open={mpinSheetOpen} forced onComplete={() => setMpinSheetOpen(false)} />
    </div>
  );
}
