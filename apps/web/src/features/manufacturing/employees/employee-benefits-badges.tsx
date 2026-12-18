'use client';

import Link from 'next/link';
import { compensationFromDesignation } from '../hrm/designation-compensation-presets';
import { cn } from '@/lib/utils';

type Props = {
  designationName?: string | null;
  departmentName?: string | null;
  retailBranchId?: string | null;
  workPlacement?: string | null;
  compact?: boolean;
  className?: string;
};

export function EmployeeBenefitsBadges({
  designationName,
  departmentName,
  retailBranchId,
  workPlacement,
  compact,
  className,
}: Props) {
  const profile = compensationFromDesignation(designationName ?? '', departmentName ?? undefined, {
    retailBranchId: retailBranchId ?? undefined,
    workPlacement: workPlacement ?? undefined,
  });

  const items = [
    {
      key: 'inc',
      short: 'Inc',
      title: 'Incentive',
      text: profile.incentive,
      color:
        'bg-violet-100/70 text-violet-900 border-violet-200/80 backdrop-blur-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]',
    },
    {
      key: 'ot',
      short: 'OT',
      title: 'Overtime',
      text: profile.ot,
      color:
        'bg-amber-100/70 text-amber-950 border-amber-200/80 backdrop-blur-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]',
    },
    {
      key: 'lv',
      short: 'Leave',
      title: 'Leave',
      text: profile.leave,
      color:
        'bg-sky-100/70 text-sky-950 border-sky-200/80 backdrop-blur-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]',
    },
  ];

  if (compact) {
    return (
      <div className={cn('flex flex-wrap gap-1', className)}>
        {items.map((it) => (
          <span
            key={it.key}
            title={`${it.title}: ${it.text}`}
            className={cn('rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide', it.color)}
          >
            {it.short}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className={cn('space-y-1.5 text-xs', className)}>
      {items.map((it) => (
        <p key={it.key} className="text-stone-600 leading-snug">
          <span className={cn('inline-block rounded px-1 py-0.5 font-bold mr-1 border', it.color)}>{it.short}</span>
          {it.text}
        </p>
      ))}
      <div className="flex flex-wrap gap-2 pt-1">
        {profile.setupLinks.slice(0, 2).map((l) => (
          <Link key={l.href} href={l.href} className="font-semibold text-emerald-800 hover:underline">
            {l.label} →
          </Link>
        ))}
      </div>
    </div>
  );
}
