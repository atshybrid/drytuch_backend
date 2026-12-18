'use client';

import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MfgBtn, MfgCard } from '@/components/manufacturing/manufacturing-ui';

const TEAM_BLUEPRINT: Array<{ department: string; designations: string[] }> = [
  {
    department: 'Retail Operations',
    designations: ['Branch Manager', 'Counter Sales', 'Sales Assistant'],
  },
  {
    department: 'Sales & Marketing',
    designations: ['Field Sales Executive', 'Marketing Executive', 'Area Supervisor'],
  },
  {
    department: 'Human Resources',
    designations: ['HR Manager', 'HR Executive'],
  },
  {
    department: 'Accounts & Finance',
    designations: ['Accountant', 'Accounts Assistant'],
  },
  {
    department: 'Plant & Production',
    designations: ['Plant Manager', 'Store Keeper', 'QC Inspector', 'Production Supervisor'],
  },
  {
    department: 'Procurement',
    designations: ['Procurement Manager', 'Purchase Executive'],
  },
];

export function HrmTeamSetupPanel({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();

  const seed = useMutation({
    mutationFn: async () => {
      for (const block of TEAM_BLUEPRINT) {
        const deptRes = await manufacturingApi.createHrmDepartment({ name: block.department });
        const deptId = (deptRes as { department?: { id: string } })?.department?.id;
        for (const name of block.designations) {
          await manufacturingApi.createHrmDesignation({
            name,
            departmentId: deptId,
          });
        }
      }
    },
    onSuccess: () => {
      toast.success('Departments & designations created — pick them when adding employees');
      qc.invalidateQueries({ queryKey: ['mfg-hrm-depts'] });
      qc.invalidateQueries({ queryKey: ['mfg-hrm-desigs'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Setup failed (may already exist)'),
  });

  return (
    <MfgCard className="space-y-4">
      <div>
        <h3 className="font-semibold text-stone-900">Teams, departments & designations</h3>
        <p className="text-sm text-stone-500 mt-1">
          Designation picks the <strong>job title</strong>. When you choose a designation on the employee form, we
          suggest the right <strong>login role</strong> (manager, biller, marketing, plant, etc.). You can change role
          anytime.
        </p>
      </div>
      <ul className="text-xs text-stone-600 grid sm:grid-cols-2 gap-2">
        {TEAM_BLUEPRINT.map((b) => (
          <li key={b.department} className="rounded-lg bg-stone-50 px-3 py-2">
            <span className="font-semibold text-stone-800">{b.department}</span>
            <span className="block text-stone-500">{b.designations.join(' · ')}</span>
          </li>
        ))}
      </ul>
      {canManage ? (
        <div className="flex flex-wrap gap-2 items-center">
          <MfgBtn onClick={() => seed.mutate()} disabled={seed.isPending}>
            {seed.isPending ? 'Creating…' : 'Create default teams (one click)'}
          </MfgBtn>
          <Link href="/manufacturing/hrm?tab=masters" className="text-sm font-semibold text-emerald-800 underline">
            Or add manually in HR setup
          </Link>
          <Link href="/manufacturing/roles" className="text-sm font-semibold text-emerald-800 underline">
            View all roles & permissions
          </Link>
        </div>
      ) : null}
      <p className="text-xs text-stone-500">
        <strong>Dynamic roles:</strong> custom roles can be added under Admin → Roles (RBAC) with code{' '}
        <code className="bg-stone-100 px-1 rounded">MFG_YOUR_NAME</code> — they appear on the employee form automatically.
      </p>
    </MfgCard>
  );
}
