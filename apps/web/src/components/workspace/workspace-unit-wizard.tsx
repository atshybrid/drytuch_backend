'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, ImagePlus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';
import { workspaceMediaUrl } from '@/lib/workspace-media';
import { SafeImage } from '@/components/ui/safe-image';
import {
  WorkspaceBtn,
  WorkspaceCard,
  WorkspaceField,
  WorkspaceInput,
  WorkspaceStatusBadge,
} from '@/components/workspace/workspace-ui';
import { unitTypeLabel, WORKSPACE_UNIT_TYPES, WORKSPACE_FURNISHING } from '@/lib/workspace-masters';
import { formatInr } from '@/lib/utils';
import {
  buildGstEntitiesFromSettings,
  formatGstEntityLabel,
} from '@/lib/workspace-gst-entities';
import {
  createEmptyAmenities,
  countEnabledAmenities,
  parseUnitAmenities,
  serializeUnitAmenities,
  summarizeUnitAmenities,
  type UnitAmenitiesData,
} from '@/lib/workspace-unit-amenities';
import { WorkspaceUnitAmenitiesEditor } from '@/components/workspace/workspace-unit-amenities-editor';

const SELECT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900';

export type UnitFormState = {
  buildingId: string;
  unitNo: string;
  floor: string;
  unitType: string;
  areaSft: string;
  rentBillingMode: string;
  rentPerSft: string;
  rentMonthlyLumpsum: string;
  gstPercentOverride: string;
  billingGstin: string;
  maintenanceMode: string;
  maintenancePerSft: string;
  maintenanceLumpsum: string;
  powerBillingMode: string;
  powerUnitRate: string;
  powerMonthlyFlat: string;
  meterNo: string;
  meterOpeningReading: string;
  meterLastClosingReading: string;
  rentGstTreatment: string;
  maintenanceGstTreatment: string;
  furnishing: string;
  seatCount: string;
  status: string;
  notes: string;
  images: string[];
  amenities: UnitAmenitiesData;
};

export const EMPTY_UNIT_FORM: UnitFormState = {
  buildingId: '',
  unitNo: '',
  floor: '1',
  unitType: 'PRIVATE_OFFICE',
  areaSft: '',
  rentBillingMode: 'PER_SFT',
  rentPerSft: '',
  rentMonthlyLumpsum: '',
  gstPercentOverride: '',
  billingGstin: '',
  maintenanceMode: 'PER_SFT',
  maintenancePerSft: '5',
  maintenanceLumpsum: '',
  powerBillingMode: 'PER_UNIT',
  powerUnitRate: '12',
  powerMonthlyFlat: '0',
  meterNo: '',
  meterOpeningReading: '',
  meterLastClosingReading: '',
  rentGstTreatment: 'EXCLUSIVE',
  maintenanceGstTreatment: 'EXCLUSIVE',
  furnishing: 'UNFURNISHED',
  seatCount: '',
  status: 'VACANT',
  notes: '',
  images: [],
  amenities: createEmptyAmenities(),
};

const GST_TREATMENT_OPTS = [
  { value: 'EXCLUSIVE', label: 'Excluding GST', hint: 'GST added on invoice' },
  { value: 'INCLUSIVE', label: 'Including GST', hint: 'Amount already has GST' },
] as const;

function switchRentBillingMode(
  form: UnitFormState,
  mode: 'PER_SFT' | 'MONTHLY_FLAT',
): Partial<UnitFormState> {
  if (mode === 'MONTHLY_FLAT') {
    const sft = Number(form.areaSft) || 0;
    const perSft = Number(form.rentPerSft) || 0;
    const lumpsum = Number(form.rentMonthlyLumpsum) || 0;
    if (!lumpsum && perSft > 0) {
      const calc = sft > 0 ? perSft * sft : 0;
      if (calc > 500000 || sft === 0) {
        return {
          rentBillingMode: mode,
          rentMonthlyLumpsum: String(perSft),
          rentPerSft: '',
        };
      }
      return {
        rentBillingMode: mode,
        rentMonthlyLumpsum: String(Math.round(calc)),
        rentPerSft: '',
      };
    }
  }
  return { rentBillingMode: mode };
}

const STEPS = ['Building & floor', 'Office details', 'Rent & charges', 'Review'];

function estMonthly(form: UnitFormState) {
  const sft = Number(form.areaSft) || 0;
  const rent =
    form.rentBillingMode === 'MONTHLY_FLAT'
      ? Number(form.rentMonthlyLumpsum) || 0
      : sft * (Number(form.rentPerSft) || 0);
  const cam =
    form.maintenanceMode === 'LUMPSUM'
      ? Number(form.maintenanceLumpsum) || 0
      : sft * (Number(form.maintenancePerSft) || 0);
  const power =
    form.powerBillingMode === 'MONTHLY_FLAT' ? Number(form.powerMonthlyFlat) || 0 : 0;
  return { rent, cam, power, total: rent + cam + power };
}

export function WorkspaceUnitWizard({
  open,
  onClose,
  buildings,
  initial,
  editId,
  onSubmit,
  pending,
  onCreateBuilding,
  createBuildingPending,
  startOnBuilding,
}: {
  open: boolean;
  onClose: () => void;
  buildings: Array<{ id: string; name: string; floors?: number; city?: string }>;
  initial?: Partial<UnitFormState>;
  editId?: string | null;
  onSubmit: (form: UnitFormState) => void;
  pending?: boolean;
  onCreateBuilding?: (
    b: {
      name: string;
      address: string;
      city: string;
      state: string;
      pincode: string;
      floors: string;
    },
    done: (buildingId: string) => void,
  ) => void;
  createBuildingPending?: boolean;
  /** Open directly on new-building form */
  startOnBuilding?: boolean;
}) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<UnitFormState>({ ...EMPTY_UNIT_FORM, ...initial });
  const [newBuilding, setNewBuilding] = useState({
    name: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    floors: '1',
  });
  const [showNewBuilding, setShowNewBuilding] = useState(false);
  const wasOpen = useRef(false);
  const photoRef = useRef<HTMLInputElement>(null);

  const settingsQ = useQuery({
    queryKey: ['workspace-settings'],
    queryFn: workspaceApi.settings,
    enabled: open,
  });

  const gstEntities = useMemo(() => {
    const s = settingsQ.data?.settings as {
      propertyName?: string | null;
      state?: string | null;
      gstin?: string | null;
      legalName?: string | null;
      gstRegistrations?: Array<{
        id?: string;
        state: string;
        gstin: string;
        legalName?: string;
      }> | null;
    } | undefined;
    if (!s) return [];
    return buildGstEntitiesFromSettings({
      propertyName: s.propertyName,
      state: s.state,
      gstin: s.gstin,
      legalName: s.legalName,
      gstRegistrations: s.gstRegistrations,
    });
  }, [settingsQ.data]);

  const gstEntityPick = form.billingGstin.trim();
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      setStep(0);
      setForm({ ...EMPTY_UNIT_FORM, buildingId: buildings[0]?.id ?? '', ...initial });
      setShowNewBuilding(startOnBuilding || buildings.length === 0);
      setNewBuilding({
        name: '',
        address: '',
        city: '',
        state: '',
        pincode: '',
        floors: '1',
      });
    }
    wasOpen.current = open;
  }, [open, initial, buildings, startOnBuilding]);

  const selectedBuilding = buildings.find((b) => b.id === form.buildingId);
  const floorOptions = useMemo(() => {
    const max = selectedBuilding?.floors ?? 1;
    return Array.from({ length: max }, (_, i) => i + 1);
  }, [selectedBuilding]);

  const estimate = estMonthly(form);

  async function uploadPhotos(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!list.length) {
      toast.error('Select image files (JPEG, PNG, WebP)');
      return;
    }
    if (form.images.length + list.length > 8) {
      toast.error('Max 8 photos per unit');
      return;
    }
    setUploadingPhotos(true);
    try {
      const res = await workspaceApi.uploadUnitImages(list);
      const urls = res.urls ?? [];
      if (!urls.length) throw new Error('No URL returned');
      setForm((f) => ({ ...f, images: [...f.images, ...urls] }));
      toast.success(`${urls.length} photo(s) added`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setUploadingPhotos(false);
      if (photoRef.current) photoRef.current.value = '';
    }
  }

  if (!open) return null;

  function persistNewBuilding(advance: boolean) {
    if (!newBuilding.name.trim()) {
      toast.error('Building name is required');
      return;
    }
    if (!onCreateBuilding) {
      toast.error('Cannot create building');
      return;
    }
    onCreateBuilding(newBuilding, (id) => {
      setForm((f) => ({ ...f, buildingId: id, floor: '1' }));
      setShowNewBuilding(false);
      if (advance) setStep(1);
    });
  }

  function next() {
    if (step === 0 && !form.buildingId) {
      if (showNewBuilding && newBuilding.name.trim()) {
        persistNewBuilding(true);
        return;
      }
      toast.error('Select or create a building');
      return;
    }
    if (step === 1 && (!form.unitNo.trim() || !form.areaSft)) {
      toast.error('Unit number and area (SFT) are required');
      return;
    }
    if (step === 2) {
      const rentOk =
        form.rentBillingMode === 'MONTHLY_FLAT'
          ? Number(form.rentMonthlyLumpsum) > 0
          : Number(form.rentPerSft) > 0 && Number(form.areaSft) > 0;
      if (!rentOk) {
        toast.error(
          form.rentBillingMode === 'MONTHLY_FLAT'
            ? 'Enter monthly rent (₹)'
            : 'Enter rent per SFT and carpet area',
        );
        return;
      }
      const camOk =
        form.maintenanceMode === 'LUMPSUM'
          ? Number(form.maintenanceLumpsum) > 0
          : Number(form.maintenancePerSft) > 0;
      if (!camOk) {
        toast.error('Monthly maintenance (CAM) amount is required');
        return;
      }
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSubmit(form);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <form
        className="flex max-h-[95dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onSubmit={step === STEPS.length - 1 ? handleSubmit : (e) => { e.preventDefault(); next(); }}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-800/70">
              {editId ? 'Edit office unit' : 'Add office unit'} · Step {step + 1}/{STEPS.length}
            </p>
            <h2 className="text-lg font-bold text-slate-900">{STEPS[step]}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        <div className="flex gap-1 px-5 pt-3">
          {STEPS.map((_, i) => (
            <div
              key={STEPS[i]}
              className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-blue-900' : 'bg-slate-200'}`}
            />
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {step === 0 && (
            <div className="space-y-4">
              {!showNewBuilding && buildings.length > 0 ? (
                <>
                  <WorkspaceField label="Building / block" hint="Select tower or block">
                    <select
                      required
                      value={form.buildingId}
                      onChange={(e) => setForm({ ...form, buildingId: e.target.value, floor: '1' })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    >
                      {buildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                          {b.city ? ` · ${b.city}` : ''} ({b.floors ?? 1} floors)
                        </option>
                      ))}
                    </select>
                  </WorkspaceField>
                  <WorkspaceField label="Floor" hint="Pick floor within this building">
                    <select
                      value={form.floor}
                      onChange={(e) => setForm({ ...form, floor: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                    >
                      {floorOptions.map((f) => (
                        <option key={f} value={String(f)}>
                          Floor {f}
                        </option>
                      ))}
                    </select>
                  </WorkspaceField>
                  <button
                    type="button"
                    className="text-sm font-medium text-blue-900 underline"
                    onClick={() => setShowNewBuilding(true)}
                  >
                    + Add new building
                  </button>
                </>
              ) : (
                <WorkspaceCard className="space-y-3">
                  <p className="font-semibold text-slate-800">New building / block</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <WorkspaceField label="Building name">
                      <WorkspaceInput
                        required
                        placeholder="Tower A — Business Center"
                        value={newBuilding.name}
                        onChange={(e) => setNewBuilding({ ...newBuilding, name: e.target.value })}
                      />
                    </WorkspaceField>
                    <WorkspaceField label="Total floors">
                      <WorkspaceInput
                        type="number"
                        min={1}
                        value={newBuilding.floors}
                        onChange={(e) => setNewBuilding({ ...newBuilding, floors: e.target.value })}
                      />
                    </WorkspaceField>
                    <div className="sm:col-span-2">
                      <WorkspaceField label="Address">
                        <WorkspaceInput
                          placeholder="Plot, area, landmark"
                          value={newBuilding.address}
                          onChange={(e) => setNewBuilding({ ...newBuilding, address: e.target.value })}
                        />
                      </WorkspaceField>
                    </div>
                    <WorkspaceField label="City">
                      <WorkspaceInput
                        value={newBuilding.city}
                        onChange={(e) => setNewBuilding({ ...newBuilding, city: e.target.value })}
                      />
                    </WorkspaceField>
                    <WorkspaceField label="State">
                      <WorkspaceInput
                        value={newBuilding.state}
                        onChange={(e) => setNewBuilding({ ...newBuilding, state: e.target.value })}
                      />
                    </WorkspaceField>
                  </div>
                  <WorkspaceBtn
                    type="button"
                    disabled={createBuildingPending || !newBuilding.name.trim()}
                    onClick={() => persistNewBuilding(true)}
                  >
                    {createBuildingPending ? 'Creating…' : 'Save building & continue'}
                  </WorkspaceBtn>
                  {buildings.length > 0 ? (
                    <button
                      type="button"
                      className="text-sm text-slate-500 underline"
                      onClick={() => setShowNewBuilding(false)}
                    >
                      Use existing building
                    </button>
                  ) : null}
                </WorkspaceCard>
              )}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              {selectedBuilding && (
                <div className="rounded-2xl bg-gradient-to-r from-slate-900 to-blue-950 p-4 text-white shadow-lg">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-200/90">Location</p>
                  <p className="mt-1 text-lg font-bold">{selectedBuilding.name}</p>
                  <p className="text-sm text-blue-100/80">
                    {selectedBuilding.city ? `${selectedBuilding.city} · ` : ''}
                    Pick floor & office number below
                  </p>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <WorkspaceField label="Building">
                  <select
                    className={SELECT_CLASS}
                    value={form.buildingId}
                    onChange={(e) => setForm({ ...form, buildingId: e.target.value, floor: '1' })}
                  >
                    {buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </WorkspaceField>
                <WorkspaceField label="Floor number">
                  <select
                    className={SELECT_CLASS}
                    value={form.floor}
                    onChange={(e) => setForm({ ...form, floor: e.target.value })}
                  >
                    {floorOptions.map((f) => (
                      <option key={f} value={String(f)}>Floor {f}</option>
                    ))}
                  </select>
                </WorkspaceField>
                <WorkspaceField label="Office / unit no" hint="e.g. 101, A-12">
                  <WorkspaceInput
                    required
                    autoFocus
                    placeholder="101"
                    value={form.unitNo}
                    onChange={(e) => setForm({ ...form, unitNo: e.target.value })}
                  />
                </WorkspaceField>
              </div>

              <WorkspaceField label="Space type — private vs open">
                <div className="grid gap-2 sm:grid-cols-2">
                  {WORKSPACE_UNIT_TYPES.map((t) => {
                    const Icon = t.icon;
                    const selected = form.unitType === t.value;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setForm({ ...form, unitType: t.value })}
                        className={`flex items-start gap-3 rounded-2xl border p-3 text-left transition shadow-sm ${
                          selected
                            ? 'border-blue-900 bg-blue-50 ring-2 ring-blue-900/25'
                            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${t.color}`}>
                          <Icon size={20} />
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-slate-900">{t.label}</span>
                          <span className="mt-0.5 block text-xs leading-snug text-slate-500">{t.desc}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </WorkspaceField>

              <div className="grid gap-3 sm:grid-cols-2">
                <WorkspaceField label="Carpet area (SFT)" hint="Billable square feet">
                  <WorkspaceInput
                    required
                    type="number"
                    min={1}
                    value={form.areaSft}
                    onChange={(e) => setForm({ ...form, areaSft: e.target.value })}
                  />
                </WorkspaceField>
                <WorkspaceField label="Listing status">
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className={SELECT_CLASS}
                  >
                    <option value="VACANT">Vacant — ready to lease</option>
                    <option value="RESERVED">Reserved</option>
                    <option value="MAINTENANCE">Under maintenance</option>
                    <option value="OCCUPIED">Occupied</option>
                  </select>
                </WorkspaceField>
              </div>

              <div className="rounded-2xl border border-violet-200 bg-violet-50/40 p-4">
                <p className="text-sm font-semibold text-violet-950">Furnishing & seating</p>
                <p className="mb-3 text-xs text-violet-900/75">Shown on public listing & lease agreements</p>
                <div className="flex flex-wrap gap-2">
                  {WORKSPACE_FURNISHING.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          furnishing: f.value,
                          seatCount: f.value === 'UNFURNISHED' ? '' : form.seatCount,
                        })
                      }
                      className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                        form.furnishing === f.value
                          ? 'bg-violet-900 text-white shadow-md'
                          : 'bg-white text-violet-900 ring-1 ring-violet-200 hover:bg-violet-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {form.furnishing !== 'UNFURNISHED' && (
                  <div className="mt-3">
                    <WorkspaceField label="Seating capacity" hint="How many seats / workstations included?">
                      <WorkspaceInput
                        type="number"
                        min={1}
                        max={500}
                        placeholder="e.g. 6"
                        value={form.seatCount}
                        onChange={(e) => setForm({ ...form, seatCount: e.target.value })}
                      />
                    </WorkspaceField>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4">
                <p className="text-sm font-semibold text-emerald-950">Amenities & inclusions</p>
                <p className="mb-4 text-xs text-emerald-900/75">
                  What comes with this office — parking slots & location, Wi‑Fi, meeting hours, etc.
                  Shown on public listing and lease summary.
                </p>
                <WorkspaceUnitAmenitiesEditor
                  value={form.amenities}
                  onChange={(amenities) => setForm({ ...form, amenities })}
                />
                {countEnabledAmenities(form.amenities) > 0 && (
                  <p className="mt-3 text-xs font-medium text-emerald-800">
                    {countEnabledAmenities(form.amenities)} inclusion(s) selected
                  </p>
                )}
              </div>

              <WorkspaceField label="Notes" hint="Facing, view, fit-out extras">
                <WorkspaceInput
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </WorkspaceField>

              <WorkspaceField label="Office photos" hint="Up to 8 — shown on listing & office card. Tap to preview full size.">
                <input
                  ref={photoRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => uploadPhotos(e.target.files)}
                />
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {form.images.map((url) => (
                    <div
                      key={url}
                      className="group relative aspect-[4/3] overflow-hidden rounded-xl ring-1 ring-slate-200"
                    >
                      <SafeImage
                        src={workspaceMediaUrl(url)}
                        alt="Office"
                        fill
                        className="object-cover transition group-hover:scale-105"
                      />
                      <button
                        type="button"
                        className="absolute right-1.5 top-1.5 rounded-lg bg-black/60 p-1.5 text-white opacity-90 hover:bg-red-600"
                        onClick={() =>
                          setForm((f) => ({ ...f, images: f.images.filter((u) => u !== url) }))
                        }
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                  {form.images.length < 8 && (
                    <button
                      type="button"
                      disabled={uploadingPhotos}
                      onClick={() => photoRef.current?.click()}
                      className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500 transition hover:border-blue-300 hover:bg-blue-50/50"
                    >
                      <ImagePlus size={22} className="text-slate-400" />
                      {uploadingPhotos ? 'Uploading…' : 'Add photo'}
                    </button>
                  )}
                </div>
              </WorkspaceField>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="mb-1 text-sm font-semibold text-slate-800">Monthly rent</p>
                <p className="mb-3 text-xs text-slate-500">Per SFT or fixed monthly amount</p>
                <div className="flex gap-2">
                  {(['PER_SFT', 'MONTHLY_FLAT'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setForm({ ...form, ...switchRentBillingMode(form, m) })}
                      className={`flex-1 rounded-xl px-3 py-2 text-sm font-medium ${
                        form.rentBillingMode === m
                          ? 'bg-blue-900 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {m === 'PER_SFT' ? 'Per SFT (₹)' : 'Monthly flat (₹)'}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {GST_TREATMENT_OPTS.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => setForm({ ...form, rentGstTreatment: g.value })}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        form.rentGstTreatment === g.value
                          ? 'bg-blue-900 text-white'
                          : 'bg-white text-slate-600 ring-1 ring-slate-200'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {GST_TREATMENT_OPTS.find((g) => g.value === form.rentGstTreatment)?.hint}
                </p>
                {form.rentBillingMode === 'MONTHLY_FLAT' ? (
                  <div className="mt-3">
                    <WorkspaceField label="Monthly rent (₹)" hint="Fixed rent per month">
                      <WorkspaceInput
                        required
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        placeholder="e.g. 65000"
                        value={form.rentMonthlyLumpsum}
                        onChange={(e) => setForm({ ...form, rentMonthlyLumpsum: e.target.value })}
                      />
                    </WorkspaceField>
                    {Number(form.rentMonthlyLumpsum) > 0 && (
                      <p className="mt-1 text-xs font-medium text-slate-700">
                        = {formatInr(Number(form.rentMonthlyLumpsum))} / month
                        {form.rentGstTreatment === 'INCLUSIVE' ? ' (incl. GST)' : ' (+ GST on invoice)'}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-3">
                    <WorkspaceField label="Rent per SFT (₹/month)" hint="Not total rent — rate × SFT">
                      <WorkspaceInput
                        required
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        placeholder="e.g. 50"
                        value={form.rentPerSft}
                        onChange={(e) => setForm({ ...form, rentPerSft: e.target.value })}
                      />
                    </WorkspaceField>
                    {Number(form.areaSft) > 0 && Number(form.rentPerSft) > 0 && (
                      <p className="mt-1 text-xs font-medium text-slate-700">
                        {Number(form.areaSft)} SFT × {formatInr(Number(form.rentPerSft))} ={' '}
                        {formatInr(Number(form.areaSft) * Number(form.rentPerSft))} / month
                        {form.rentGstTreatment === 'INCLUSIVE' ? ' (incl. GST)' : ' (+ GST)'}
                      </p>
                    )}
                    {Number(form.areaSft) > 0 &&
                      Number(form.rentPerSft) > 0 &&
                      Number(form.areaSft) * Number(form.rentPerSft) > 500000 && (
                        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          High total — if rent is a fixed monthly amount, switch to{' '}
                          <strong>Monthly flat (₹)</strong> and enter e.g. 65000.
                        </p>
                      )}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="mb-1 text-sm font-semibold text-slate-800">Monthly maintenance (CAM)</p>
                <p className="mb-3 text-xs text-slate-500">Common area / upkeep charge billed every month</p>
                <div className="flex gap-2">
                  {(['LUMPSUM', 'PER_SFT'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setForm({ ...form, maintenanceMode: m })}
                      className={`flex-1 rounded-xl px-3 py-2 text-sm font-medium ${
                        form.maintenanceMode === m
                          ? 'bg-blue-900 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {m === 'LUMPSUM' ? 'Monthly flat (₹)' : 'Per SFT (₹)'}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {GST_TREATMENT_OPTS.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => setForm({ ...form, maintenanceGstTreatment: g.value })}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        form.maintenanceGstTreatment === g.value
                          ? 'bg-blue-900 text-white'
                          : 'bg-white text-slate-600 ring-1 ring-slate-200'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
                {form.maintenanceMode === 'LUMPSUM' ? (
                  <div className="mt-3">
                    <WorkspaceField label="Monthly maintenance (₹)" hint="Fixed CAM per month">
                      <WorkspaceInput
                        required
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        placeholder="e.g. 5000"
                        value={form.maintenanceLumpsum}
                        onChange={(e) => setForm({ ...form, maintenanceLumpsum: e.target.value })}
                      />
                    </WorkspaceField>
                  </div>
                ) : (
                  <div className="mt-3">
                    <WorkspaceField label="CAM rate (₹/SFT per month)">
                      <WorkspaceInput
                        required
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        value={form.maintenancePerSft}
                        onChange={(e) => setForm({ ...form, maintenancePerSft: e.target.value })}
                      />
                    </WorkspaceField>
                    {Number(form.areaSft) > 0 && Number(form.maintenancePerSft) > 0 && (
                      <p className="mt-1 text-xs font-medium text-slate-700">
                        {Number(form.areaSft)} SFT × ₹{form.maintenancePerSft} ={' '}
                        {formatInr(Number(form.areaSft) * Number(form.maintenancePerSft))} / month
                        {form.maintenanceGstTreatment === 'INCLUSIVE' ? ' (incl. GST)' : ' (+ GST)'}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="mb-3 text-sm font-semibold text-slate-800">Power / electricity</p>
                <div className="flex gap-2">
                  {(['PER_UNIT', 'MONTHLY_FLAT'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setForm({ ...form, powerBillingMode: m })}
                      className={`flex-1 rounded-xl px-3 py-2 text-sm font-medium ${
                        form.powerBillingMode === m
                          ? 'bg-blue-900 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {m === 'PER_UNIT' ? 'Meter (per unit)' : 'Monthly flat'}
                    </button>
                  ))}
                </div>
                {form.powerBillingMode === 'PER_UNIT' ? (
                  <div className="mt-3 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <WorkspaceField label="Rate per unit (₹/kWh)">
                        <WorkspaceInput
                          type="number"
                          min={0}
                          step="0.01"
                          inputMode="decimal"
                          value={form.powerUnitRate}
                          onChange={(e) => setForm({ ...form, powerUnitRate: e.target.value })}
                        />
                      </WorkspaceField>
                      <WorkspaceField label="Meter number">
                        <WorkspaceInput
                          value={form.meterNo}
                          onChange={(e) => setForm({ ...form, meterNo: e.target.value })}
                        />
                      </WorkspaceField>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="mb-2 text-xs font-semibold text-slate-700">Meter readings (kWh)</p>
                      <p className="mb-3 text-xs text-slate-500">
                        Last month closing becomes this month&apos;s opening. Enter on Billing when
                        generating invoices — or set baseline here.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <WorkspaceField label="Last month closing" hint="Previous bill closing reading">
                          <WorkspaceInput
                            type="number"
                            min={0}
                            step="0.01"
                            inputMode="decimal"
                            placeholder="e.g. 1200"
                            value={form.meterLastClosingReading}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                meterLastClosingReading: e.target.value,
                                meterOpeningReading:
                                  form.meterOpeningReading || e.target.value,
                              })
                            }
                          />
                        </WorkspaceField>
                        <WorkspaceField label="Current opening" hint="Usually = last closing">
                          <WorkspaceInput
                            type="number"
                            min={0}
                            step="0.01"
                            inputMode="decimal"
                            placeholder="Same as last closing"
                            value={form.meterOpeningReading}
                            onChange={(e) => setForm({ ...form, meterOpeningReading: e.target.value })}
                          />
                        </WorkspaceField>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3">
                    <WorkspaceField label="Monthly power charge (₹)">
                      <WorkspaceInput
                        type="number"
                        min={0}
                        value={form.powerMonthlyFlat}
                        onChange={(e) => setForm({ ...form, powerMonthlyFlat: e.target.value })}
                      />
                    </WorkspaceField>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                <p className="text-sm font-semibold text-amber-950">GST for this office</p>
                <p className="mb-3 text-xs text-amber-900/80">
                  Required when multiple legal entities share the same state — pick which GSTIN &
                  legal name prints on this office&apos;s invoices.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <WorkspaceField
                    label="Invoice entity"
                    hint={gstEntities.length ? 'Legal name + GSTIN from Settings' : 'Set up in Settings → Billing'}
                  >
                    {gstEntities.length > 0 ? (
                      <select
                        className={SELECT_CLASS}
                        value={gstEntityPick}
                        onChange={(e) => setForm({ ...form, billingGstin: e.target.value })}
                      >
                        <option value="">Auto (tenant state / primary)</option>
                        {gstEntities.map((e) => (
                          <option key={e.id} value={e.gstin}>
                            {formatGstEntityLabel(e)}
                            {e.isPrimary ? ' (primary)' : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <WorkspaceInput
                        placeholder="e.g. 36AABCU9603R1ZM"
                        value={form.billingGstin}
                        onChange={(e) => setForm({ ...form, billingGstin: e.target.value.toUpperCase() })}
                      />
                    )}
                  </WorkspaceField>
                  <WorkspaceField label="GST rate (%)" hint="Blank = use property default">
                    <WorkspaceInput
                      type="number"
                      min={0}
                      max={28}
                      step="0.01"
                      inputMode="decimal"
                      placeholder="e.g. 18"
                      value={form.gstPercentOverride}
                      onChange={(e) => setForm({ ...form, gstPercentOverride: e.target.value })}
                    />
                  </WorkspaceField>
                </div>
              </div>

              <WorkspaceCard className="border-emerald-200 bg-emerald-50/50">
                <p className="text-xs font-semibold uppercase text-emerald-800">
                  Estimated monthly (rent + CAM, excl. meter)
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-900">{formatInr(estimate.total)}</p>
                <p className="mt-1 text-sm text-emerald-800">
                  Rent {formatInr(estimate.rent)} + CAM {formatInr(estimate.cam)}
                  {estimate.power > 0 ? ` + Power ${formatInr(estimate.power)}` : ''}
                </p>
                <p className="mt-1 text-xs text-emerald-700/80">
                  Amounts as entered ({form.rentGstTreatment === 'INCLUSIVE' ? 'rent incl. GST' : 'rent + GST'} ·{' '}
                  {form.maintenanceGstTreatment === 'INCLUSIVE' ? 'CAM incl. GST' : 'CAM + GST'})
                </p>
              </WorkspaceCard>
            </div>
          )}

          {step === 3 && (
            <WorkspaceCard className="space-y-4">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Building</dt>
                  <dd className="font-semibold">{selectedBuilding?.name ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Floor · Unit</dt>
                  <dd className="font-semibold">
                    F{form.floor} · {form.unitNo}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Type · Area</dt>
                  <dd className="font-semibold">
                    {unitTypeLabel(form.unitType)} · {form.areaSft} SFT
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Status</dt>
                  <dd>
                    <WorkspaceStatusBadge status={form.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Monthly maintenance</dt>
                  <dd className="font-semibold">
                    {form.maintenanceMode === 'LUMPSUM'
                      ? `${formatInr(Number(form.maintenanceLumpsum))} flat`
                      : `${formatInr(Number(form.maintenancePerSft))}/SFT (${formatInr(estimate.cam)}/mo)`}
                  </dd>
                </div>
                {form.images.length > 0 && (
                  <div className="sm:col-span-2">
                    <dt className="text-slate-500">Photos</dt>
                    <dd className="mt-1 flex flex-wrap gap-2">
                      {form.images.map((url) => (
                        <div
                          key={url}
                          className="relative h-14 w-14 overflow-hidden rounded-lg ring-1 ring-slate-200"
                        >
                          <SafeImage src={workspaceMediaUrl(url)} alt="Unit" fill className="object-cover" />
                        </div>
                      ))}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-slate-500">GST on invoices</dt>
                  <dd className="font-semibold">
                    {form.billingGstin.trim()
                      ? form.billingGstin
                      : 'Property default GSTIN'}
                    {form.gstPercentOverride.trim()
                      ? ` · ${form.gstPercentOverride}%`
                      : ' · default rate'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Monthly rent</dt>
                  <dd className="font-semibold">
                    {form.rentBillingMode === 'MONTHLY_FLAT'
                      ? `${formatInr(Number(form.rentMonthlyLumpsum))} flat`
                      : `${formatInr(Number(form.rentPerSft))}/SFT (${formatInr(estimate.rent)}/mo)`}
                  </dd>
                </div>
                {countEnabledAmenities(form.amenities) > 0 && (
                  <div className="sm:col-span-2">
                    <dt className="text-slate-500">Inclusions</dt>
                    <dd className="mt-1 flex flex-wrap gap-1.5">
                      {summarizeUnitAmenities(form.amenities, 8).map((line) => (
                        <span
                          key={line}
                          className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                        >
                          {line}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
              <div className="rounded-xl bg-blue-50 p-4 text-sm text-blue-900">
                <p className="font-semibold">Next steps after save</p>
                <ol className="mt-2 list-inside list-decimal space-y-1 text-blue-800">
                  <li>
                    Add tenant (lessee) in{' '}
                    <Link href="/workspace/lessees" className="underline">
                      Tenants
                    </Link>
                  </li>
                  <li>
                    Create lease linking tenant + this unit in{' '}
                    <Link href="/workspace/leases" className="underline">
                      Leases
                    </Link>
                  </li>
                  <li>
                    Generate GST invoice in{' '}
                    <Link href="/workspace/billing" className="underline">
                      Billing
                    </Link>
                  </li>
                </ol>
              </div>
            </WorkspaceCard>
          )}
        </div>

        <div className="flex gap-2 border-t border-slate-100 px-5 py-4">
          {step > 0 ? (
            <WorkspaceBtn type="button" variant="secondary" onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft size={16} /> Back
            </WorkspaceBtn>
          ) : (
            <WorkspaceBtn type="button" variant="secondary" onClick={onClose}>
              Cancel
            </WorkspaceBtn>
          )}
          {step < STEPS.length - 1 ? (
            <WorkspaceBtn type="submit" className="ml-auto flex-1 sm:flex-none">
              Continue <ArrowRight size={16} />
            </WorkspaceBtn>
          ) : (
            <WorkspaceBtn type="submit" disabled={pending} className="ml-auto flex-1 sm:flex-none">
              {pending ? 'Saving…' : editId ? 'Update unit' : 'Save unit'}
              <Check size={16} />
            </WorkspaceBtn>
          )}
        </div>
      </form>
    </div>
  );
}
