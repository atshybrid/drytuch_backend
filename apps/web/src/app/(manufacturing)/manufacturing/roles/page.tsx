'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { MfgCard, MfgPageHeader, MfgResponsiveTable } from '@/components/manufacturing/manufacturing-ui';

type Role = {
  code: string;
  name: string;
  description: string;
  permissions: string[];
  approvalLevel?: string | null;
  demoLogin?: { mobile: string; mpin: string } | null;
};

const PERM_GROUPS: Array<{ prefix: string; label: string }> = [
  { prefix: 'manufacture.warehouse', label: 'Warehouse & transfers' },
  { prefix: 'manufacture.hrm', label: 'HRM' },
  { prefix: 'manufacture.sales', label: 'Sales' },
  { prefix: 'manufacture.po', label: 'Procurement' },
  { prefix: 'manufacture.gate', label: 'Gate pass' },
  { prefix: 'manufacture.expense', label: 'Expenses' },
];

function groupPermissions(perms: string[]) {
  if (perms.includes('*')) return [{ label: 'Full access', items: ['*'] }];
  const grouped = PERM_GROUPS.map((g) => ({
    label: g.label,
    items: perms.filter((p) => p.startsWith(g.prefix)),
  })).filter((g) => g.items.length);
  const other = perms.filter((p) => !PERM_GROUPS.some((g) => p.startsWith(g.prefix)));
  if (other.length) grouped.push({ label: 'Other', items: other });
  return grouped;
}

export default function ManufacturingRolesPage() {
  const rolesQ = useQuery({ queryKey: ['mfg-roles'], queryFn: manufacturingApi.mfgRoles });
  const roles = (rolesQ.data?.roles ?? []) as Role[];

  const warehouseRoles = useMemo(
    () => roles.filter((r) => r.permissions.some((p) => p.startsWith('manufacture.warehouse'))),
    [roles],
  );

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Admin"
        title="Roles & access"
        subtitle="Manufacturing RBAC — warehouse, HRM, sales, procurement. Assign roles on employee form."
      />

      <MfgCard className="bg-emerald-50/40 border-emerald-200 text-sm text-stone-700">
        <p className="font-semibold text-emerald-900">Warehouse roles (multi-state)</p>
        <ul className="mt-2 list-disc list-inside space-y-1">
          <li><strong>Store Keeper</strong> — dispatch & receive transfers at assigned godown</li>
          <li><strong>Warehouse Supervisor</strong> — GST profiles, approve transfers, all locations</li>
          <li><strong>Plant Manager / Owner</strong> — full warehouse module</li>
        </ul>
        <p className="mt-2 text-xs text-stone-500">
          On HR → Employees, set primary warehouse + duty (Keeper / Supervisor / Receiver / Dispatcher) to scope access.
        </p>
      </MfgCard>

      {warehouseRoles.length ? (
        <MfgCard padding="sm" className="overflow-hidden p-0">
          <div className="px-4 py-3 border-b bg-stone-50">
            <p className="font-semibold text-stone-800">Warehouse-enabled roles</p>
          </div>
          <MfgResponsiveTable className="rounded-none border-0 shadow-none">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Warehouse permissions</th>
                </tr>
              </thead>
              <tbody>
                {warehouseRoles.map((r) => (
                  <tr key={r.code} className="border-b border-stone-100">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{r.name}</p>
                      <p className="text-xs font-mono text-emerald-700">{r.code}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {r.permissions
                          .filter((p) => p.startsWith('manufacture.warehouse'))
                          .map((p) => (
                            <span
                              key={p}
                              className="rounded-md bg-emerald-50 px-2 py-0.5 text-2xs border border-emerald-200 text-emerald-800"
                            >
                              {p.replace('manufacture.warehouse.', '')}
                            </span>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </MfgResponsiveTable>
        </MfgCard>
      ) : null}

      <MfgCard padding="sm" className="overflow-hidden p-0">
        <MfgResponsiveTable className="rounded-none border-0 shadow-none">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-emerald-50 border-b border-emerald-100 text-left text-xs uppercase tracking-wide text-emerald-800">
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Approval</th>
                <th className="px-4 py-3 font-semibold">Demo login</th>
                <th className="px-4 py-3 font-semibold">MPIN</th>
              </tr>
            </thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r.code} className="border-b border-stone-100 hover:bg-emerald-50/30">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-stone-900">{r.name}</p>
                    <p className="text-xs font-mono text-emerald-700">{r.code}</p>
                    <p className="text-xs text-stone-500 mt-0.5">{r.description}</p>
                  </td>
                  <td className="px-4 py-3 text-stone-600">{r.approvalLevel ?? '—'}</td>
                  <td className="px-4 py-3 font-mono font-medium text-emerald-900">
                    {r.demoLogin?.mobile ?? '—'}
                  </td>
                  <td className="px-4 py-3 font-mono text-stone-600">{r.demoLogin?.mpin ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </MfgResponsiveTable>
      </MfgCard>

      <div className="grid gap-4 md:grid-cols-2">
        {roles.map((r) => {
          const groups = groupPermissions(r.permissions);
          return (
            <MfgCard key={r.code} className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-stone-900">{r.name}</p>
                  <p className="text-xs font-mono text-emerald-700">{r.code}</p>
                </div>
                {r.approvalLevel ? (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-2xs font-bold text-emerald-800">
                    {r.approvalLevel}
                  </span>
                ) : null}
              </div>
              <p className="text-sm text-stone-600">{r.description}</p>
              {groups.map((g) => (
                <div key={g.label}>
                  <p className="text-2xs font-bold uppercase tracking-wide text-stone-500 mb-1">{g.label}</p>
                  <div className="flex flex-wrap gap-1">
                    {g.items.map((p) => (
                      <span
                        key={p}
                        className="rounded-md bg-emerald-50 px-2 py-0.5 text-2xs font-medium text-emerald-800 border border-emerald-200"
                      >
                        {p === '*' ? 'all permissions' : p.replace(/^manufacture\./, '')}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </MfgCard>
          );
        })}
      </div>
    </div>
  );
}
