'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Layers, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  WorkspaceBtn,
  WorkspaceCard,
  WorkspaceEmpty,
  WorkspacePageHeader,
  WorkspaceStatGrid,
} from '@/components/workspace/workspace-ui';
import { WorkspaceUnitCard } from '@/components/workspace/workspace-unit-card';
import { WorkspaceSetupStepper } from '@/components/workspace/workspace-setup-stepper';
import {
  WorkspaceUnitWizard,
  type UnitFormState,
  EMPTY_UNIT_FORM,
} from '@/components/workspace/workspace-unit-wizard';
import {
  WorkspaceBuildingWizard,
  type BuildingFormState,
  EMPTY_BUILDING_FORM,
} from '@/components/workspace/workspace-building-wizard';
import {
  parseUnitAmenities,
  serializeUnitAmenities,
} from '@/lib/workspace-unit-amenities';
import { workspaceApi } from '@/lib/api/workspace';
import { ApiError } from '@/lib/api/client';

type Building = {
  id: string;
  name: string;
  floors?: number;
  city?: string;
  address?: string;
  state?: string;
  pincode?: string;
  ownershipType?: string;
  landlordName?: string;
  landlordGstin?: string;
  landlordMonthlyRent?: number;
  landlordGstPercent?: number;
  landlordIssuesGstInvoice?: boolean;
};

function buildingFormToApi(form: BuildingFormState) {
  return {
    name: form.name.trim(),
    address: form.address.trim() || undefined,
    city: form.city.trim() || undefined,
    state: form.state.trim() || undefined,
    pincode: form.pincode.trim() || undefined,
    floors: Number(form.floors) || 1,
    ownershipType: form.ownershipType,
    landlordName: form.landlordName.trim() || undefined,
    landlordGstin: form.landlordGstin.trim() || undefined,
    landlordMonthlyRent: Number(form.landlordMonthlyRent) || 0,
    landlordGstPercent: Number(form.landlordGstPercent) || 18,
    landlordIssuesGstInvoice: form.landlordIssuesGstInvoice,
  };
}
type Unit = {
  id: string;
  unitNo: string;
  floor: number;
  unitType: string;
  areaSft: number;
  status: string;
  furnishing?: string;
  seatCount?: number | null;
  rentPerSft: number;
  rentBillingMode?: string;
  rentMonthlyLumpsum?: number;
  gstPercentOverride?: number | null;
  billingGstin?: string | null;
  maintenanceMode: string;
  maintenancePerSft: number;
  maintenanceLumpsum: number;
  powerBillingMode: string;
  powerUnitRate: number;
  powerMonthlyFlat: number;
  meterNo?: string;
  notes?: string;
  images?: string[];
  amenities?: Record<string, unknown>;
  building?: { id: string; name: string };
  estMonthlyBill?: number;
};

function unitToForm(u: Unit): UnitFormState {
  return {
    buildingId: u.building?.id ?? '',
    unitNo: u.unitNo,
    floor: String(u.floor),
    unitType: u.unitType,
    areaSft: String(u.areaSft),
    rentBillingMode: u.rentBillingMode ?? 'PER_SFT',
    rentPerSft: String(u.rentPerSft),
    rentMonthlyLumpsum: String(u.rentMonthlyLumpsum ?? ''),
    gstPercentOverride: u.gstPercentOverride != null ? String(u.gstPercentOverride) : '',
    billingGstin: u.billingGstin ?? '',
    maintenanceMode: u.maintenanceMode,
    maintenancePerSft: String(u.maintenancePerSft),
    maintenanceLumpsum: String(u.maintenanceLumpsum),
    powerBillingMode: u.powerBillingMode,
    powerUnitRate: String(u.powerUnitRate),
    powerMonthlyFlat: String(u.powerMonthlyFlat),
    meterNo: u.meterNo ?? '',
    meterOpeningReading:
      (u as Unit & { meterOpeningReading?: number | null }).meterOpeningReading != null
        ? String((u as Unit & { meterOpeningReading?: number }).meterOpeningReading)
        : '',
    meterLastClosingReading:
      (u as Unit & { meterLastClosingReading?: number | null }).meterLastClosingReading != null
        ? String((u as Unit & { meterLastClosingReading?: number }).meterLastClosingReading)
        : '',
    rentGstTreatment:
      (u as Unit & { rentGstTreatment?: string }).rentGstTreatment ?? 'EXCLUSIVE',
    maintenanceGstTreatment:
      (u as Unit & { maintenanceGstTreatment?: string }).maintenanceGstTreatment ?? 'EXCLUSIVE',
    furnishing: (u as Unit & { furnishing?: string }).furnishing ?? 'UNFURNISHED',
    seatCount:
      (u as Unit & { seatCount?: number | null }).seatCount != null
        ? String((u as Unit & { seatCount?: number }).seatCount)
        : '',
    status: u.status,
    notes: u.notes ?? '',
    images: Array.isArray(u.images) ? u.images : [],
    amenities: parseUnitAmenities(u.amenities),
  };
}

function formToPayload(form: UnitFormState) {
  return {
    buildingId: form.buildingId,
    unitNo: form.unitNo.trim(),
    floor: Number(form.floor),
    unitType: form.unitType,
    areaSft: Number(form.areaSft),
    rentBillingMode: form.rentBillingMode,
    rentPerSft: Number(form.rentPerSft),
    rentMonthlyLumpsum: Number(form.rentMonthlyLumpsum),
    gstPercentOverride: form.gstPercentOverride.trim()
      ? Number(form.gstPercentOverride)
      : null,
    billingGstin: form.billingGstin.trim() || null,
    maintenanceMode: form.maintenanceMode,
    maintenancePerSft: Number(form.maintenancePerSft),
    maintenanceLumpsum: Number(form.maintenanceLumpsum),
    powerBillingMode: form.powerBillingMode,
    powerUnitRate: Number(form.powerUnitRate),
    powerMonthlyFlat: Number(form.powerMonthlyFlat),
    meterNo: form.meterNo || undefined,
    meterOpeningReading: form.meterOpeningReading.trim()
      ? Number(form.meterOpeningReading)
      : null,
    meterLastClosingReading: form.meterLastClosingReading.trim()
      ? Number(form.meterLastClosingReading)
      : null,
    rentGstTreatment: form.rentGstTreatment,
    maintenanceGstTreatment: form.maintenanceGstTreatment,
    furnishing: form.furnishing,
    seatCount: form.seatCount.trim() ? Number(form.seatCount) : null,
    notes: form.notes || undefined,
    images: form.images,
    amenities: serializeUnitAmenities(form.amenities),
    status: form.status,
  };
}

export default function WorkspaceUnitsPage() {
  const qc = useQueryClient();
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [wizardOpen, setWizardOpen] = useState(false);
  const [buildingWizardOpen, setBuildingWizardOpen] = useState(false);
  const [editUnit, setEditUnit] = useState<Unit | null>(null);
  const [editBuilding, setEditBuilding] = useState<Building | null>(null);

  const buildingsQ = useQuery({
    queryKey: ['workspace-buildings'],
    queryFn: workspaceApi.buildings,
  });

  const unitsQ = useQuery({
    queryKey: ['workspace-units', selectedBuildingId],
    queryFn: () => workspaceApi.units(selectedBuildingId || undefined),
  });

  const buildings = (buildingsQ.data?.buildings ?? []) as Building[];
  const units = (unitsQ.data?.units ?? []) as Unit[];

  const stats = useMemo(() => {
    const vacant = units.filter((u) => u.status === 'VACANT').length;
    const occupied = units.filter((u) => u.status === 'OCCUPIED').length;
    const totalSft = units.reduce((s, u) => s + Number(u.areaSft), 0);
    const occPct = units.length ? Math.round((occupied / units.length) * 100) : 0;
    return { vacant, occupied, totalSft, occPct, total: units.length };
  }, [units]);

  const unitsByFloor = useMemo(() => {
    const map = new Map<number, Unit[]>();
    for (const u of units) {
      const list = map.get(u.floor) ?? [];
      list.push(u);
      map.set(u.floor, list);
    }
    return [...map.entries()].sort(([a], [b]) => a - b);
  }, [units]);

  const createBuilding = useMutation({
    mutationFn: (form: BuildingFormState) => workspaceApi.createBuilding(buildingFormToApi(form)),
  });

  const updateBuilding = useMutation({
    mutationFn: ({ id, form }: { id: string; form: BuildingFormState }) =>
      workspaceApi.updateBuilding(id, buildingFormToApi(form)),
    onSuccess: () => {
      toast.success('Building updated');
      setBuildingWizardOpen(false);
      setEditBuilding(null);
      qc.invalidateQueries({ queryKey: ['workspace-buildings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const saveUnit = useMutation({
    mutationFn: ({ form, id }: { form: UnitFormState; id?: string | null }) =>
      id
        ? workspaceApi.updateUnit(id, formToPayload(form))
        : workspaceApi.createUnit(formToPayload(form)),
    onSuccess: () => {
      toast.success(editUnit ? 'Unit updated' : 'Office unit saved');
      setWizardOpen(false);
      setEditUnit(null);
      qc.invalidateQueries({ queryKey: ['workspace-units'] });
      qc.invalidateQueries({ queryKey: ['workspace-dashboard'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const deleteUnit = useMutation({
    mutationFn: (id: string) => workspaceApi.deleteUnit(id),
    onSuccess: () => {
      toast.success('Unit removed');
      qc.invalidateQueries({ queryKey: ['workspace-units'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const buildingList = buildings.map((b) => ({
    id: String(b.id),
    name: String(b.name),
    floors: Number(b.floors ?? 1),
    city: b.city ? String(b.city) : undefined,
  }));

  const selectedBuilding = buildings.find((b) => String(b.id) === selectedBuildingId);

  function openAddBuilding() {
    setEditBuilding(null);
    setBuildingWizardOpen(true);
  }

  function openEditBuilding(b: Building) {
    setEditBuilding(b);
    setBuildingWizardOpen(true);
  }

  function openAddUnit() {
    setEditUnit(null);
    setWizardOpen(true);
  }

  return (
    <div className="space-y-6">
      <WorkspaceSetupStepper />

      <div className="space-y-6">
        <div className="space-y-6 min-w-0">
          <WorkspacePageHeader
            eyebrow="Step 1 · Add offices"
            title="Buildings & offices"
            subtitle="Each office: size, rent, CAM, power & optional GSTIN"
            action={
              <>
                <WorkspaceBtn variant="secondary" onClick={openAddBuilding}>
                  <Building2 size={16} /> Building
                </WorkspaceBtn>
                <WorkspaceBtn disabled={buildings.length === 0} onClick={openAddUnit}>
                  <Plus size={16} /> Add office
                </WorkspaceBtn>
              </>
            }
          />

          {buildings.length > 0 ? (
            <>
              <WorkspaceStatGrid
                items={[
                  { label: 'Total offices', value: String(stats.total), hint: `${stats.totalSft.toLocaleString()} SFT` },
                  { label: 'Vacant', value: String(stats.vacant), tone: stats.vacant ? 'ok' : 'default', hint: 'Ready to lease' },
                  { label: 'Occupied', value: String(stats.occupied), hint: 'Active leases' },
                  { label: 'Occupancy', value: `${stats.occPct}%`, hint: stats.occPct >= 80 ? 'Strong fill rate' : 'Room to grow' },
                ]}
              />
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-linear-to-r from-blue-800 to-blue-500 transition-all"
                  style={{ width: `${stats.occPct}%` }}
                />
              </div>
            </>
          ) : null}

          {buildings.length === 0 ? (
            <WorkspaceEmpty
              title="Start with your first building"
              description="Add Tower / Block name, floors & address. Then add private offices, desks, meeting rooms with SFT pricing."
              action={
                <WorkspaceBtn onClick={openAddBuilding}>
                  <Plus size={16} /> Add building
                </WorkspaceBtn>
              }
            />
          ) : (
            <div className="space-y-4">
              <WorkspaceCard padding="sm" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Buildings
                  </p>
                  <div className="flex gap-2">
                    <WorkspaceBtn variant="secondary" size="sm" onClick={openAddBuilding}>
                      <Building2 size={14} /> New building
                    </WorkspaceBtn>
                    <WorkspaceBtn size="sm" disabled={buildings.length === 0} onClick={openAddUnit}>
                      <Plus size={14} /> Add office
                    </WorkspaceBtn>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedBuildingId('')}
                    className={`rounded-xl px-3 py-2 text-left text-sm font-medium transition ${
                      !selectedBuildingId
                        ? 'bg-blue-900 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Layers size={14} className="mr-1 inline" />
                    All offices
                  </button>
                  {buildings.map((b) => (
                    <div key={b.id} className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setSelectedBuildingId(String(b.id))}
                        className={`max-w-[min(100%,280px)] rounded-xl px-3 py-2 text-left text-sm transition ${
                          selectedBuildingId === String(b.id)
                            ? 'bg-blue-900 text-white shadow-sm'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="block truncate font-semibold">{b.name}</span>
                        <span
                          className={`block truncate text-xs ${
                            selectedBuildingId === String(b.id) ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
                          {b.floors ?? 1} floors{b.city ? ` · ${b.city}` : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        title="Edit building"
                        onClick={() => openEditBuilding(b)}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Pencil size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </WorkspaceCard>

              <div className="min-w-0 space-y-4">
                {selectedBuilding && (
                  <div className="rounded-2xl border border-slate-200 bg-linear-to-r from-slate-50 to-white p-4 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-lg font-bold text-slate-900">{selectedBuilding.name}</p>
                        <p className="text-sm text-slate-600">
                          {selectedBuilding.address || selectedBuilding.city || 'No address'}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          selectedBuilding.ownershipType === 'LEASED'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {selectedBuilding.ownershipType === 'LEASED' ? 'Leased property' : 'Owned'}
                      </span>
                    </div>
                    {selectedBuilding.ownershipType === 'LEASED' && selectedBuilding.landlordName && (
                      <p className="mt-2 text-sm text-slate-700">
                        Landlord: <strong>{selectedBuilding.landlordName}</strong>
                        {selectedBuilding.landlordMonthlyRent
                          ? ` · ₹${Number(selectedBuilding.landlordMonthlyRent).toLocaleString('en-IN')}/mo`
                          : ''}
                        <Link href="/workspace/landlords" className="ml-2 text-blue-800 underline">
                          Manage landlords
                        </Link>
                      </p>
                    )}
                  </div>
                )}

                <p className="px-1 text-sm font-semibold text-slate-700">
                  {units.length} office{units.length === 1 ? '' : 's'} in view
                </p>

                {unitsByFloor.length === 0 ? (
                  <WorkspaceEmpty
                    title="No offices yet"
                    description="Add private office, cabin, desk, or meeting room with rent & CAM details."
                    action={
                      <WorkspaceBtn onClick={openAddUnit}>
                        <Plus size={16} /> Add first office
                      </WorkspaceBtn>
                    }
                  />
                ) : (
                  unitsByFloor.map(([floor, floorUnits]) => (
                    <div key={floor} className="space-y-3">
                      <div className="sticky top-14 z-10 flex items-center justify-between rounded-xl bg-slate-100/95 px-3 py-2 backdrop-blur sm:top-0">
                        <div>
                          <p className="font-bold text-slate-900">Floor {floor}</p>
                          <p className="text-xs text-slate-500">{floorUnits.length} office(s)</p>
                        </div>
                        <p className="text-xs font-medium text-slate-600">
                          {floorUnits.reduce((s, u) => s + Number(u.areaSft), 0).toLocaleString()} SFT
                        </p>
                      </div>
                      <div className="flex flex-col gap-3">
                        {floorUnits.map((u) => (
                          <WorkspaceUnitCard
                            key={u.id}
                            unit={u}
                            hideBuildingName={Boolean(selectedBuildingId)}
                            onEdit={() => {
                              setEditUnit(u);
                              setWizardOpen(true);
                            }}
                            onDelete={() => {
                              if (confirm(`Remove unit ${u.unitNo}?`)) deleteUnit.mutate(u.id);
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ))
                )}

                {stats.vacant > 0 ? (
                  <div className="rounded-2xl border border-emerald-200 bg-linear-to-r from-emerald-50 to-white p-5 shadow-sm">
                    <p className="font-semibold text-emerald-900">
                      {stats.vacant} vacant office(s) — ready for lease
                    </p>
                    <p className="mt-1 text-sm text-emerald-800/90">
                      Next: add tenant profile, then create lease to allocate & start billing.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link href="/workspace/lessees">
                        <WorkspaceBtn size="sm">Step 2 · Add tenant</WorkspaceBtn>
                      </Link>
                      <Link href="/workspace/leases">
                        <WorkspaceBtn size="sm" variant="secondary">
                          Step 3 · Create lease
                        </WorkspaceBtn>
                      </Link>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>

      <WorkspaceUnitWizard
        open={wizardOpen}
        onClose={() => {
          setWizardOpen(false);
          setEditUnit(null);
        }}
        buildings={buildingList}
        initial={
          editUnit
            ? unitToForm(editUnit)
            : {
                ...EMPTY_UNIT_FORM,
                buildingId: selectedBuildingId || buildingList[0]?.id || '',
              }
        }
        editId={editUnit?.id ?? null}
        pending={saveUnit.isPending}
        onSubmit={(form) => saveUnit.mutate({ form, id: editUnit?.id })}
        onCreateBuilding={(b, done) => {
          const form: BuildingFormState = {
            ...EMPTY_BUILDING_FORM,
            name: b.name,
            address: b.address,
            city: b.city,
            state: b.state,
            pincode: b.pincode,
            floors: b.floors,
          };
          createBuilding.mutate(form, {
            onSuccess: (res) => {
              toast.success('Building saved');
              qc.invalidateQueries({ queryKey: ['workspace-buildings'] });
              const id = (res as { building?: { id?: string } }).building?.id;
              if (id) {
                setSelectedBuildingId(String(id));
                done(String(id));
              }
            },
            onError: (e) =>
              toast.error(e instanceof ApiError ? e.message : 'Failed to save building'),
          });
        }}
        createBuildingPending={createBuilding.isPending}
      />

      <WorkspaceBuildingWizard
        open={buildingWizardOpen}
        onClose={() => {
          setBuildingWizardOpen(false);
          setEditBuilding(null);
        }}
        editId={editBuilding?.id ?? null}
        initial={
          editBuilding
            ? {
                name: editBuilding.name,
                address: editBuilding.address ?? '',
                city: editBuilding.city ?? '',
                state: editBuilding.state ?? '',
                pincode: editBuilding.pincode ?? '',
                floors: String(editBuilding.floors ?? 1),
                ownershipType: (editBuilding.ownershipType as 'OWNED' | 'LEASED') ?? 'OWNED',
                landlordName: editBuilding.landlordName ?? '',
                landlordGstin: editBuilding.landlordGstin ?? '',
                landlordMonthlyRent: String(editBuilding.landlordMonthlyRent ?? ''),
                landlordGstPercent: String(editBuilding.landlordGstPercent ?? 18),
                landlordIssuesGstInvoice: editBuilding.landlordIssuesGstInvoice ?? true,
              }
            : EMPTY_BUILDING_FORM
        }
        pending={createBuilding.isPending || updateBuilding.isPending}
        onSubmit={(form) => {
          if (editBuilding?.id) {
            updateBuilding.mutate({ id: editBuilding.id, form });
          } else {
            createBuilding.mutate(form, {
              onSuccess: () => {
                toast.success('Building saved');
                setBuildingWizardOpen(false);
                qc.invalidateQueries({ queryKey: ['workspace-buildings'] });
              },
              onError: (e) =>
                toast.error(e instanceof ApiError ? e.message : 'Failed to save building'),
            });
          }
        }}
      />
    </div>
  );
}
