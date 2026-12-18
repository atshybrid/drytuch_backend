'use client';

import { ReactNode } from 'react';

/** Shared Gumasta portal backdrop — brand art visible on the left, clean panel on the right. */
export function PortalShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#1a120c] text-[#f4efe6]">
      {/* Brand artwork — full bleed on mobile top, left half on desktop */}
      <div
        className="pointer-events-none absolute inset-0 lg:right-1/2"
        aria-hidden
      >
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: "url('/brand/gumasta-erp.jpg')" }}
        />
        <div className="absolute inset-0 bg-linear-to-b from-[#1a120c]/30 via-[#1a120c]/10 to-[#1a120c]/70 lg:bg-linear-to-r lg:from-transparent lg:via-[#1a120c]/20 lg:to-[#1a120c]/90" />
      </div>

      {/* Right panel base — cream workspace */}
      <div
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 bg-[#f7f0e4] lg:block"
        aria-hidden
      />

      {/* Mobile: cream content area below fold */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 top-[42vh] bg-[#f7f0e4] lg:hidden"
        aria-hidden
      />

      <div className="relative z-10">{children}</div>
    </div>
  );
}
