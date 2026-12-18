'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MessageCircle } from 'lucide-react';
import { getMfgPermissions, mfgCan } from '@/lib/mfg-permissions';
import { cn } from '@/lib/utils';

export function mfgCanUseAgent(permissions = getMfgPermissions()) {
  return (
    mfgCan('manufacture.reports', permissions) ||
    mfgCan('manufacture.manage', permissions) ||
    mfgCan('manufacture.read', permissions)
  );
}

/** Fixed bottom-right entry to Gumasta business agent (web manufacturing shell). */
export function MfgAgentFab({ className }: { className?: string }) {
  const pathname = usePathname() ?? '';

  if (!mfgCanUseAgent()) return null;
  if (pathname.startsWith('/manufacturing/agent')) return null;
  if (pathname.startsWith('/manufacturing/login') || pathname.startsWith('/manufacturing/public/')) {
    return null;
  }

  return (
    <Link
      href="/manufacturing/agent"
      className={cn(
        'fixed z-40 flex items-center gap-2 rounded-full bg-emerald-800 text-white shadow-lg shadow-emerald-950/25',
        'ring-2 ring-white/90 transition hover:bg-emerald-900 active:scale-[0.97]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2',
        'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-4 lg:bottom-6 lg:right-6',
        'min-h-12 px-4 py-3',
        className,
      )}
      aria-label="Ask Gumasta agent"
    >
      <MessageCircle size={22} strokeWidth={2.25} aria-hidden />
      <span className="hidden text-sm font-semibold tracking-tight sm:inline">Ask Gumasta agent</span>
      <span className="text-sm font-semibold tracking-tight sm:hidden">Agent</span>
    </Link>
  );
}
