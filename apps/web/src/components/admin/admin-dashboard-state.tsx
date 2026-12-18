'use client';

import type { ReactNode } from 'react';

export function AdminDashboardState({
  loading,
  error,
  onRetry,
  children,
}: {
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  children: ReactNode;
}) {
  if (loading) {
    return (
      <div className="nc-panel flex min-h-[240px] flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--nc-ochre)] border-t-transparent" />
        <p className="text-sm text-[var(--nc-ink-soft)]">Loading dashboard…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="nc-panel max-w-lg border-[var(--nc-red)]/30 bg-[var(--nc-red-bg)]">
        <h2 className="text-lg font-bold text-[var(--nc-ink)]" style={{ fontFamily: 'var(--font-archivo)' }}>
          Couldn&apos;t load dashboard
        </h2>
        <p className="mt-2 text-sm text-[var(--nc-ink-soft)]">{error.message}</p>
        <ul className="mt-3 list-inside list-disc text-xs text-[var(--nc-ink-soft)]">
          <li>Confirm API is running (`pnpm dev:api`)</li>
          <li>Sign out and sign in again after role changes</li>
          <li>Check `NEXT_PUBLIC_STORE_SLUG=nishcrafts` for Nish Crafts</li>
        </ul>
        <button
          type="button"
          className="mt-5 rounded-xl px-5 py-2.5 text-sm font-bold text-[#181614]"
          style={{ background: 'var(--nc-ochre)' }}
          onClick={onRetry}
        >
          Try again
        </button>
      </div>
    );
  }

  return <>{children}</>;
}
