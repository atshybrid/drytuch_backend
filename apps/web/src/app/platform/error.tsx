'use client';

import Link from 'next/link';

export default function PlatformError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#efe6d6] px-4 text-center">
      <p className="text-sm font-semibold uppercase tracking-wider text-[#b08d3c]">Gumasta</p>
      <h1 className="mt-2 font-display text-2xl text-[#3d2a1a]">Something went wrong</h1>
      <p className="mt-2 max-w-md text-sm text-[#6b5a4a]">
        {error.message || 'Page failed to load. Try again or use sign in.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-[#3d2a1a] px-5 py-2.5 text-sm font-semibold text-[#f4efe6]"
        >
          Retry
        </button>
        <Link
          href="/login"
          className="rounded-full border border-[#3d2a1a]/20 px-5 py-2.5 text-sm font-semibold text-[#3d2a1a]"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
