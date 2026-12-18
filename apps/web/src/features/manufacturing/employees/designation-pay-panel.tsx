'use client';

import Link from 'next/link';
import { compensationFromDesignation, formatRoleCode } from '../hrm/designation-compensation-presets';
import { MfgBtn } from '@/components/manufacturing/manufacturing-ui';

type Props = {
  designationLabel: string;
  departmentLabel?: string;
  roleCode?: string;
  roleName?: string;
  workPlacement?: string;
  retailBranchId?: string;
  onApplyWageType?: (wageType: string) => void;
};

export function DesignationPayPanel({
  designationLabel,
  departmentLabel,
  roleCode,
  roleName,
  workPlacement,
  retailBranchId,
  onApplyWageType,
}: Props) {
  if (!designationLabel.trim()) return null;

  const profile = compensationFromDesignation(designationLabel, departmentLabel, {
    retailBranchId,
    workPlacement,
  });

  return (
    <div className="col-span-full rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 to-white p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-emerald-950">Designation package (auto)</p>
          <p className="text-xs text-emerald-900/80 mt-0.5">
            Role: <strong>{roleName || formatRoleCode(roleCode)}</strong> — change designation or quick-pick above to
            adjust login role.
          </p>
        </div>
        {profile.wageType && onApplyWageType ? (
          <MfgBtn
            type="button"
            variant="secondary"
            className="text-xs py-1.5 h-auto"
            onClick={() => onApplyWageType(profile.wageType!)}
          >
            Use {profile.wageType === 'MONTHLY' ? 'monthly' : 'daily'} pay type
          </MfgBtn>
        ) : null}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-violet-200 bg-white px-3 py-2">
          <p className="text-[10px] font-bold uppercase text-violet-700">Incentive</p>
          <p className="text-xs text-stone-700 mt-1 leading-snug">{profile.incentive}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white px-3 py-2">
          <p className="text-[10px] font-bold uppercase text-amber-800">OT</p>
          <p className="text-xs text-stone-700 mt-1 leading-snug">{profile.ot}</p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-white px-3 py-2">
          <p className="text-[10px] font-bold uppercase text-sky-800">Leave</p>
          <p className="text-xs text-stone-700 mt-1 leading-snug">{profile.leave}</p>
        </div>
      </div>
      {profile.wageHint ? <p className="text-xs text-stone-500">{profile.wageHint}</p> : null}
      <div className="flex flex-wrap gap-3 text-xs font-semibold">
        {profile.setupLinks.map((l) => (
          <Link key={l.href} href={l.href} className="text-emerald-800 hover:underline">
            {l.label} →
          </Link>
        ))}
      </div>
    </div>
  );
}
