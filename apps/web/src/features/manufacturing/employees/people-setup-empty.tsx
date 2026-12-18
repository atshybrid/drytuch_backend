'use client';

import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MfgBtn, MfgCard } from '@/components/manufacturing/manufacturing-ui';

const TEAM_BLUEPRINT: Array<{ department: string; designations: string[] }> = [
  { department: 'Retail Operations', designations: ['Branch Manager', 'Counter Sales', 'Sales Assistant'] },
  { department: 'Sales & Marketing', designations: ['Field Sales Executive', 'Marketing Executive', 'Area Supervisor'] },
  { department: 'Human Resources', designations: ['HR Manager', 'HR Executive'] },
  { department: 'Accounts & Finance', designations: ['Accountant', 'Accounts Assistant'] },
  { department: 'Plant & Production', designations: ['Plant Manager', 'Store Keeper', 'QC Inspector'] },
];

export function PeopleSetupEmpty() {
  const qc = useQueryClient();
  const seed = useMutation({
    mutationFn: async () => {
      for (const block of TEAM_BLUEPRINT) {
        const deptRes = await manufacturingApi.createHrmDepartment({ name: block.department });
        const deptId = (deptRes as { department?: { id: string } })?.department?.id;
        for (const name of block.designations) {
          await manufacturingApi.createHrmDesignation({ name, departmentId: deptId });
        }
      }
    },
    onSuccess: () => {
      toast.success('Teams ready — add your first employee');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-depts'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-desigs'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Setup failed (may already exist)'),
  });

  return (
    <MfgCard className="border-dashed border-2 border-emerald-200 bg-emerald-50/30 p-6 space-y-4">
      <div>
        <h3 className="text-lg font-bold text-stone-900">Start your people list</h3>
        <p className="text-sm text-stone-600 mt-1 max-w-2xl">
          No employees in this company yet. One click creates departments & designations (branch manager, biller, HR,
          plant…). Then <strong>Add employee</strong> — designation picks the login role, incentive, OT & leave package
          automatically.
        </p>
      </div>
      <ol className="grid gap-2 sm:grid-cols-3 text-sm">
        <li className="rounded-xl bg-white border border-stone-200 p-3">
          <span className="font-bold text-emerald-800">1.</span> Create teams
        </li>
        <li className="rounded-xl bg-white border border-stone-200 p-3">
          <span className="font-bold text-emerald-800">2.</span> Add employee (designation → role)
        </li>
        <li className="rounded-xl bg-white border border-stone-200 p-3">
          <span className="font-bold text-emerald-800">3.</span> ID card & mobile MPIN
        </li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <MfgBtn onClick={() => seed.mutate()} disabled={seed.isPending}>
          {seed.isPending ? 'Creating teams…' : 'Create default teams (one click)'}
        </MfgBtn>
        <Link href="/manufacturing/hrm/employees/new">
          <MfgBtn variant="secondary">Add first employee</MfgBtn>
        </Link>
        <Link href="/manufacturing/hrm/settings">
          <MfgBtn variant="secondary">HR settings</MfgBtn>
        </Link>
      </div>
    </MfgCard>
  );
}
