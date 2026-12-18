'use client';

import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  compensationFromDesignation,
  formatRoleCode,
} from '../hrm/designation-compensation-presets';
import { defaultsFromDesignationLabel } from '../hrm/designation-role-presets';

export function PeopleDesignationMatrix() {
  const desigQ = useQuery({
    queryKey: ['mfg-hrm-desigs'],
    queryFn: () => manufacturingApi.hrmDesignations(),
  });
  const designations =
    (desigQ.data as { designations?: Array<{ id: string; name: string; department?: { name: string } }> })
      ?.designations ?? [];

  if (!designations.length) return null;

  return (
    <details className="rounded-2xl border border-stone-200 bg-white shadow-sm overflow-hidden">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50">
        Designation → role, incentive, OT & leave (reference)
      </summary>
      <div className="overflow-x-auto border-t border-stone-100">
        <table className="w-full text-xs">
          <thead className="bg-stone-50 text-stone-600">
            <tr>
              <th className="text-left px-3 py-2 font-bold">Designation</th>
              <th className="text-left px-3 py-2 font-bold">Suggested role</th>
              <th className="text-left px-3 py-2 font-bold">Incentive</th>
              <th className="text-left px-3 py-2 font-bold">OT</th>
              <th className="text-left px-3 py-2 font-bold">Leave</th>
            </tr>
          </thead>
          <tbody>
            {designations.map((d) => {
              const dept = d.department?.name;
              const role = defaultsFromDesignationLabel(d.name, dept);
              const pay = compensationFromDesignation(d.name, dept, {
                workPlacement: role?.workPlacement,
              });
              return (
                <tr key={d.id} className="border-t border-stone-100">
                  <td className="px-3 py-2 font-medium text-stone-900">
                    {d.name}
                    {dept ? <span className="block text-stone-500 font-normal">{dept}</span> : null}
                  </td>
                  <td className="px-3 py-2 text-stone-700 capitalize">
                    {role ? formatRoleCode(role.roleCode) : 'Custom'}
                  </td>
                  <td className="px-3 py-2 text-stone-600 max-w-[200px]">{pay.incentive}</td>
                  <td className="px-3 py-2 text-stone-600 max-w-[160px]">{pay.ot}</td>
                  <td className="px-3 py-2 text-stone-600 max-w-[160px]">{pay.leave}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
