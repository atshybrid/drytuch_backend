'use client';

import { Plus, Trash2 } from 'lucide-react';
import {
  AMENITY_CATEGORY_LABELS,
  type AmenityCategory,
  amenityCatalogEntry,
  type UnitAmenitiesData,
  type UnitAmenityDefinition,
  type UnitAmenityEntry,
  type UnitCustomAmenity,
  WORKSPACE_UNIT_AMENITY_CATALOG,
} from '@/lib/workspace-unit-amenities';
import { WorkspaceField, WorkspaceInput } from '@/components/workspace/workspace-ui';

const CATEGORY_ORDER: AmenityCategory[] = [
  'parking',
  'access',
  'services',
  'infrastructure',
  'business',
];

function updateEntry(
  data: UnitAmenitiesData,
  key: string,
  patch: Partial<{ enabled: boolean; quantity?: number; location?: string; notes?: string }>,
): UnitAmenitiesData {
  const prev = amenityCatalogEntry(data, key);
  return {
    ...data,
    [key]: { ...prev, ...patch },
  };
}

function AmenityRow({
  def,
  entry,
  onChange,
}: {
  def: UnitAmenityDefinition;
  entry?: UnitAmenityEntry;
  onChange: (patch: Partial<{ enabled: boolean; quantity?: number; location?: string; notes?: string }>) => void;
}) {
  const enabled = entry?.enabled ?? false;

  return (
    <div
      className={`rounded-xl border p-3 transition ${
        enabled ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-white'
      }`}
    >
      <label className="flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) =>
            onChange({
              enabled: e.target.checked,
              quantity: e.target.checked ? entry?.quantity : undefined,
              location: e.target.checked ? entry?.location : undefined,
              notes: e.target.checked ? entry?.notes : undefined,
            })
          }
          className="h-4 w-4 rounded border-slate-300 text-blue-900 focus:ring-blue-500"
        />
        <span className="text-sm font-semibold text-slate-900">{def.label}</span>
        {!enabled && (
          <span className="text-xs text-slate-400">Not included</span>
        )}
      </label>

      {enabled && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {def.hasQuantity && (
            <WorkspaceField label={def.quantityLabel ?? 'Quantity'}>
              <WorkspaceInput
                type="number"
                min={0}
                step={def.quantityLabel?.includes('Hours') ? 1 : 1}
                placeholder={def.quantityPlaceholder ?? '0'}
                value={entry?.quantity != null ? String(entry.quantity) : ''}
                onChange={(e) =>
                  onChange({
                    quantity: e.target.value.trim() ? Number(e.target.value) : undefined,
                  })
                }
              />
            </WorkspaceField>
          )}
          {def.hasLocation && (
            <WorkspaceField label={def.locationLabel ?? 'Location'}>
              <WorkspaceInput
                placeholder={def.locationPlaceholder ?? 'Where'}
                value={entry?.location ?? ''}
                onChange={(e) => onChange({ location: e.target.value })}
              />
            </WorkspaceField>
          )}
          {def.hasNotes && (
            <div className={def.hasQuantity && def.hasLocation ? 'sm:col-span-2' : ''}>
              <WorkspaceField label="Details">
                <WorkspaceInput
                  placeholder={def.notesPlaceholder ?? 'Optional notes'}
                  value={entry?.notes ?? ''}
                  onChange={(e) => onChange({ notes: e.target.value })}
                />
              </WorkspaceField>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function WorkspaceUnitAmenitiesEditor({
  value,
  onChange,
}: {
  value: UnitAmenitiesData;
  onChange: (v: UnitAmenitiesData) => void;
}) {
  const custom = value.custom ?? [];

  function setCustom(rows: UnitCustomAmenity[]) {
    onChange({ ...value, custom: rows });
  }

  return (
    <div className="space-y-5">
      {CATEGORY_ORDER.map((cat) => {
        const defs = WORKSPACE_UNIT_AMENITY_CATALOG.filter((d) => d.category === cat);
        if (!defs.length) return null;
        return (
          <div key={cat}>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              {AMENITY_CATEGORY_LABELS[cat]}
            </p>
            <div className="space-y-2">
              {defs.map((def) => (
                <AmenityRow
                  key={def.key}
                  def={def}
                  entry={amenityCatalogEntry(value, def.key)}
                  onChange={(patch) => onChange(updateEntry(value, def.key, patch))}
                />
              ))}
            </div>
          </div>
        );
      })}

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          Custom inclusions
        </p>
        <p className="mb-3 text-xs text-slate-500">
          Anything else bundled with this office — gym, terrace, signage rights, etc.
        </p>
        <div className="space-y-2">
          {custom.map((row, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-white p-3"
            >
              <div className="flex gap-2">
                <input
                  type="checkbox"
                  checked={row.enabled}
                  onChange={(e) => {
                    const next = [...custom];
                    next[idx] = { ...row, enabled: e.target.checked };
                    setCustom(next);
                  }}
                  className="mt-2 h-4 w-4 shrink-0 rounded border-slate-300"
                />
                <div className="grid flex-1 gap-2 sm:grid-cols-2">
                  <WorkspaceInput
                    placeholder="Amenity name"
                    value={row.label}
                    onChange={(e) => {
                      const next = [...custom];
                      next[idx] = { ...row, label: e.target.value };
                      setCustom(next);
                    }}
                  />
                  <WorkspaceInput
                    type="number"
                    min={0}
                    placeholder="Qty (optional)"
                    value={row.quantity != null ? String(row.quantity) : ''}
                    onChange={(e) => {
                      const next = [...custom];
                      next[idx] = {
                        ...row,
                        quantity: e.target.value.trim() ? Number(e.target.value) : undefined,
                      };
                      setCustom(next);
                    }}
                  />
                  <WorkspaceInput
                    placeholder="Location (optional)"
                    value={row.location ?? ''}
                    onChange={(e) => {
                      const next = [...custom];
                      next[idx] = { ...row, location: e.target.value };
                      setCustom(next);
                    }}
                  />
                  <WorkspaceInput
                    placeholder="Notes (optional)"
                    value={row.notes ?? ''}
                    onChange={(e) => {
                      const next = [...custom];
                      next[idx] = { ...row, notes: e.target.value };
                      setCustom(next);
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setCustom(custom.filter((_, i) => i !== idx))}
                  className="mt-1 rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  aria-label="Remove"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            setCustom([
              ...custom,
              { label: '', enabled: true, quantity: undefined, location: '', notes: '' },
            ])
          }
          className="mt-2 flex items-center gap-1.5 text-sm font-medium text-blue-900 hover:underline"
        >
          <Plus size={16} />
          Add custom inclusion
        </button>
      </div>
    </div>
  );
}
