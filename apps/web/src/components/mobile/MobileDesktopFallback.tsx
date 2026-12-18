'use client';

import Link from 'next/link';

export function MobileDesktopFallback({
  title,
  description,
  desktopHref,
}: {
  title: string;
  description: string;
  desktopHref: string;
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
      <h2 className="text-lg font-bold text-stone-900">{title}</h2>
      <p className="text-sm text-stone-600">{description}</p>
      <Link
        href={desktopHref}
        className="inline-flex min-h-11 items-center rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white"
      >
        Open desktop module
      </Link>
    </div>
  );
}
