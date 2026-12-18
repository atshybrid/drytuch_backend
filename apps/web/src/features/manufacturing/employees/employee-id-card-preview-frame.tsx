'use client';

import { useEffect, useMemo, useState } from 'react';
import { injectPrintPreviewToolbar } from '@/lib/mfg-print-preview';

type Props = {
  html: string;
  layout?: string;
  className?: string;
  title?: string;
};

/** Renders server ID card HTML (front + back) with print toolbar styling. */
export function EmployeeIdCardPreviewFrame({ html, layout, className, title = 'ID card preview' }: Props) {
  const srcDoc = useMemo(() => injectPrintPreviewToolbar(html, layout), [html, layout]);
  const [height, setHeight] = useState(720);

  useEffect(() => {
    const onResize = () => setHeight(Math.min(920, Math.max(480, window.innerHeight - 220)));
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!html) {
    return (
      <div className={`rounded-xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-sm text-stone-500 ${className ?? ''}`}>
        Preview not available
      </div>
    );
  }

  return (
    <iframe
      title={title}
      srcDoc={srcDoc}
      className={`w-full rounded-xl border border-stone-200 bg-white shadow-inner ${className ?? ''}`}
      style={{ height, minHeight: 480 }}
      sandbox="allow-scripts allow-same-origin"
    />
  );
}

export const ID_CARD_COLOR_PRESETS: ReadonlyArray<[string, string]> = [
  ['#0b3d28', '#f59e0b'],
  ['#0f3d6e', '#f59e0b'],
  ['#0b6b4f', '#facc15'],
  ['#7c1d3f', '#f472b6'],
  ['#1f2937', '#22d3ee'],
  ['#5b21b6', '#fb923c'],
  ['#b91c1c', '#fde68a'],
];
