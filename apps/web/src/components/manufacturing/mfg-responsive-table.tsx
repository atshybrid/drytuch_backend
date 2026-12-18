'use client';

import { useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

function applyStackLabels(root: HTMLElement | null) {
  if (!root) return;

  root.querySelectorAll('table').forEach((table) => {
    const headerRow = table.querySelector('thead tr');
    if (!headerRow) return;

    const labels = Array.from(headerRow.querySelectorAll('th')).map((th) => {
      if (th.querySelector('input[type="checkbox"]')) return '';
      return th.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    });

    table.querySelectorAll('tbody tr').forEach((tr) => {
      const colspanCell = tr.querySelector('td[colspan]');
      if (colspanCell) {
        colspanCell.classList.add('mfg-td-full');
        colspanCell.removeAttribute('data-label');
        return;
      }

      Array.from(tr.querySelectorAll(':scope > td')).forEach((td, i) => {
        if (td.classList.contains('mfg-td-checkbox') || td.classList.contains('mfg-td-actions')) {
          return;
        }

        const onlyCheckbox =
          td.querySelector('input[type="checkbox"]') &&
          !td.textContent?.replace(/\s/g, '').length;
        if (onlyCheckbox) {
          td.classList.add('mfg-td-checkbox');
          td.removeAttribute('data-label');
          return;
        }

        const label = labels[i];
        if (label) td.setAttribute('data-label', label);

        const isLast = i === tr.children.length - 1;
        if (isLast && td.querySelector('button, a')) {
          td.classList.add('mfg-td-actions');
        }
      });
    });
  });
}

/** Wraps tables — auto card/stack layout below `lg` using thead labels. */
export function MfgResponsiveTable({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;

    applyStackLabels(root);
    const observer = new MutationObserver(() => applyStackLabels(root));
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        'mfg-stack-table rounded-xl border border-stone-200/80 bg-white lg:overflow-x-auto',
        className,
      )}
    >
      {children}
    </div>
  );
}
