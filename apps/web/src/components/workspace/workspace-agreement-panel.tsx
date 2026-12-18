'use client';

import { WorkspaceBtn, WorkspaceField, WorkspaceTextarea } from '@/components/workspace/workspace-ui';
import {
  DEFAULT_LEASE_TEMPLATE_HINT,
  LEASE_TEMPLATE_VARIABLES,
} from '@/lib/workspace-agreement-vars';

export function WorkspaceAgreementPanel({
  value,
  onChange,
  onResetDefault,
}: {
  value: string;
  onChange: (v: string) => void;
  onResetDefault?: () => void;
}) {
  function insertVar(key: string) {
    onChange(`${value}{{${key}}}`);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-blue-200 bg-blue-50/80 p-4 text-sm text-blue-950">
        <p className="font-semibold">Agreement format</p>
        <p className="mt-1 text-blue-900/90">
          Set one template for all new leases. Placeholders fill automatically with office, tenant,
          rent, CAM, GST and dates when you create or regenerate a lease.
        </p>
      </div>

      <WorkspaceField label="Template (HTML)" hint={DEFAULT_LEASE_TEMPLATE_HINT}>
        <WorkspaceTextarea
          rows={16}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="font-mono text-xs leading-relaxed"
          placeholder="<h2>Office Lease</h2>&#10;<p>Tenant: {{lesseeLabel}}...</p>"
        />
      </WorkspaceField>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Click to insert
        </p>
        <div className="flex flex-wrap gap-1.5">
          {LEASE_TEMPLATE_VARIABLES.map((v) => (
            <button
              key={v.key}
              type="button"
              title={v.label}
              onClick={() => insertVar(v.key)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50"
            >
              {`{{${v.key}}}`}
            </button>
          ))}
        </div>
      </div>

      {onResetDefault ? (
        <WorkspaceBtn type="button" variant="secondary" onClick={onResetDefault}>
          Clear custom template (use built-in default)
        </WorkspaceBtn>
      ) : null}
    </div>
  );
}
