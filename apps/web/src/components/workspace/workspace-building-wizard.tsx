'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { Building2, MapPin, X } from 'lucide-react';
import {
  WorkspaceBtn,
  WorkspaceField,
  WorkspaceInput,
} from '@/components/workspace/workspace-ui';
import { INDIAN_STATES } from '@/lib/indian-states';

const SELECT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm';

export type BuildingFormState = {
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  floors: string;
  ownershipType: 'OWNED' | 'LEASED';
  landlordName: string;
  landlordGstin: string;
  landlordMonthlyRent: string;
  landlordGstPercent: string;
  landlordIssuesGstInvoice: boolean;
};

export const EMPTY_BUILDING_FORM: BuildingFormState = {
  name: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  floors: '1',
  ownershipType: 'OWNED',
  landlordName: '',
  landlordGstin: '',
  landlordMonthlyRent: '',
  landlordGstPercent: '18',
  landlordIssuesGstInvoice: true,
};

export function WorkspaceBuildingWizard({
  open,
  onClose,
  initial,
  editId,
  onSubmit,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  initial?: Partial<BuildingFormState>;
  editId?: string | null;
  onSubmit: (form: BuildingFormState) => void;
  pending?: boolean;
}) {
  const [form, setForm] = useState<BuildingFormState>({ ...EMPTY_BUILDING_FORM, ...initial });
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      setForm({ ...EMPTY_BUILDING_FORM, ...initial });
    }
    wasOpen.current = open;
  }, [open, initial]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <form
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl ring-1 ring-slate-200/80 sm:rounded-3xl"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!form.name.trim()) return;
          onSubmit(form);
        }}
      >
        <div className="relative overflow-hidden border-b border-slate-100 px-5 py-5">
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-800" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/20">
                <Building2 size={22} />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-blue-200/90">
                  {editId ? 'Update building' : 'New building / block'}
                </p>
                <h2 className="text-lg font-bold text-white">
                  {editId ? 'Edit tower details' : 'Add tower or block'}
                </h2>
                <p className="mt-0.5 text-sm text-blue-100/80">
                  Floors, address & city — offices are added inside each building.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-5">
          <WorkspaceField label="Building / tower name" hint="e.g. My Home Tycoon, Tower A">
            <WorkspaceInput
              required
              placeholder="Business center name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </WorkspaceField>
          <div className="grid gap-3 sm:grid-cols-2">
            <WorkspaceField label="Total floors">
              <WorkspaceInput
                type="number"
                min={1}
                max={99}
                value={form.floors}
                onChange={(e) => setForm({ ...form, floors: e.target.value })}
              />
            </WorkspaceField>
            <WorkspaceField label="Pincode">
              <WorkspaceInput
                value={form.pincode}
                onChange={(e) => setForm({ ...form, pincode: e.target.value })}
              />
            </WorkspaceField>
          </div>
          <WorkspaceField label="Street address" hint="Plot, area, landmark">
            <WorkspaceInput
              placeholder="Full address for agreements"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </WorkspaceField>
          <div className="grid gap-3 sm:grid-cols-2">
            <WorkspaceField label="City">
              <WorkspaceInput
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </WorkspaceField>
            <WorkspaceField label="State">
              <select
                className={SELECT_CLASS}
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
              >
                <option value="">Select state</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </WorkspaceField>
          </div>
          <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-4 space-y-3">
            <p className="text-sm font-semibold text-amber-950">Ownership &amp; landlord</p>
            <WorkspaceField label="Property ownership">
              <select
                className={SELECT_CLASS}
                value={form.ownershipType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    ownershipType: e.target.value as 'OWNED' | 'LEASED',
                  })
                }
              >
                <option value="OWNED">We own this building</option>
                <option value="LEASED">Leased from landlord</option>
              </select>
            </WorkspaceField>
            {form.ownershipType === 'LEASED' && (
              <>
                <WorkspaceField label="Landlord name">
                  <WorkspaceInput
                    value={form.landlordName}
                    onChange={(e) => setForm({ ...form, landlordName: e.target.value })}
                  />
                </WorkspaceField>
                <div className="grid gap-3 sm:grid-cols-2">
                  <WorkspaceField label="Landlord GSTIN">
                    <WorkspaceInput
                      value={form.landlordGstin}
                      onChange={(e) =>
                        setForm({ ...form, landlordGstin: e.target.value.toUpperCase() })
                      }
                    />
                  </WorkspaceField>
                  <WorkspaceField label="Monthly rent (base ₹)">
                    <WorkspaceInput
                      type="number"
                      min={0}
                      value={form.landlordMonthlyRent}
                      onChange={(e) => setForm({ ...form, landlordMonthlyRent: e.target.value })}
                    />
                  </WorkspaceField>
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.landlordIssuesGstInvoice}
                    onChange={(e) =>
                      setForm({ ...form, landlordIssuesGstInvoice: e.target.checked })
                    }
                    className="rounded border-slate-300"
                  />
                  Landlord issues GST invoice (we claim ITC)
                </label>
                {!form.landlordIssuesGstInvoice && (
                  <p className="text-xs text-amber-900">
                    If landlord pays GST themselves, rent is net — no input credit on our books.
                  </p>
                )}
              </>
            )}
          </div>
          <div className="flex items-start gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600">
            <MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />
            <p>After saving, use <strong>Add office</strong> to create units on each floor with rent & GST.</p>
          </div>
        </div>

        <div className="flex gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-4">
          <WorkspaceBtn type="button" variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </WorkspaceBtn>
          <WorkspaceBtn type="submit" className="flex-1" disabled={pending || !form.name.trim()}>
            {pending ? 'Saving…' : editId ? 'Update building' : 'Save building'}
          </WorkspaceBtn>
        </div>
      </form>
    </div>
  );
}
