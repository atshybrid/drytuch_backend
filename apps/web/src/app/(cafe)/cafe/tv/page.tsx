'use client';

import dynamic from 'next/dynamic';

const CafeTvClient = dynamic(() => import('./tv-client'), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-dvh items-center justify-center bg-stone-950 text-amber-400">
      Loading TV display…
    </div>
  ),
});

export default function CafeTvPage() {
  return <CafeTvClient />;
}
