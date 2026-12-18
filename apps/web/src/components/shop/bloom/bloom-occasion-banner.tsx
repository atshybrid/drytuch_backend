'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { activeOccasions, nextOccurrence, type Occasion } from '@/lib/occasions';

/** Home-page strip for the next occasion, shown only in the weeks before it. */
export function BloomOccasionBanner() {
  const [o, setO] = useState<{ occ: Occasion; days: number } | null>(null);
  useEffect(() => {
    const occ = activeOccasions()[0];
    if (occ) setO({ occ, days: nextOccurrence(occ).daysLeft });
  }, []);
  if (!o) return null;
  return (
    <section className="mx-auto mt-10 max-w-6xl px-4 md:px-8">
      <Link href={`/gifts/${o.occ.slug}`} className="bloom-occ-banner">
        <span>
          <span className="block text-xs font-semibold text-white/80">
            {o.days === 0 ? 'Today' : `${o.days} ${o.days === 1 ? 'day' : 'days'} to go`}
          </span>
          <span className="bloom-display block text-[1.25rem] leading-tight text-white">
            {o.occ.name} bouquets
          </span>
        </span>
        <span className="bloom-btn is-light !h-10 shrink-0 !px-4 text-sm">See picks</span>
      </Link>
    </section>
  );
}
