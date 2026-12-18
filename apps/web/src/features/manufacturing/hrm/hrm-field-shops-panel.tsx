'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { SelectOption } from '@/lib/forms/form-types';
import { MfgBtn, MfgCard, MfgField, MfgInput, MfgSelect } from '@/components/manufacturing/manufacturing-ui';

type AssignedEmployee = {
  employeeId: string;
  fullName: string;
  employeeCode: string;
  isPrimary: boolean;
  fromDate: string;
};

type Site = {
  id: string;
  code: string;
  name: string;
  siteType: string;
  isActive?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusM?: number | null;
  address?: string | null;
  businessPartnerId?: string | null;
  businessPartner?: { id: string; code: string; displayName: string } | null;
  assignedEmployees?: AssignedEmployee[];
};

const EMPTY_FORM = {
  businessPartnerId: '',
  code: '',
  name: '',
  siteType: 'STALL',
  latitude: '',
  longitude: '',
  geofenceRadiusM: '120',
  address: '',
};

type DealerPartner = {
  id: string;
  code: string;
  displayName: string;
  mfgFinance?: { dealerKind?: 'DEALER' | 'DISTRIBUTOR' | null };
  billingAddress?: {
    addressLine1?: string;
    city?: string | null;
    district?: string | null;
    pincode?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
};

export function HrmFieldShopsPanel({
  canManage,
  variant = 'hr',
}: {
  canManage: boolean;
  variant?: 'hr' | 'field';
}) {
  const qc = useQueryClient();
  const invalidateShops = () => {
    qc.invalidateQueries({ queryKey: ['mfg-hrm-work-sites'] });
    qc.invalidateQueries({ queryKey: ['mfg-hrm-work-sites-field'] });
    qc.invalidateQueries({ queryKey: ['mfg-field-routes'] });
  };
  const sitesQ = useQuery({
    queryKey: ['mfg-hrm-work-sites'],
    queryFn: () => manufacturingApi.hrmWorkSites(false),
  });
  const empQ = useQuery({
    queryKey: ['mfg-employees'],
    queryFn: () => manufacturingApi.employees(false),
  });
  const [partnerSearch, setPartnerSearch] = useState('');
  const debouncedPartnerSearch = useDebouncedValue(partnerSearch, 280);
  const partnersQ = useQuery({
    queryKey: ['mfg-partners', 'field-shops', debouncedPartnerSearch],
    queryFn: () =>
      manufacturingApi.partners({
        group: 'customers',
        activeOnly: true,
        search: debouncedPartnerSearch.trim() || undefined,
      }),
    enabled: canManage,
  });

  const sites = (sitesQ.data as { sites?: Site[] })?.sites ?? [];
  const employees = (empQ.data?.employees ?? []) as Array<{
    id: string;
    fullName: string;
    employeeCode: string;
    workPlacement?: string | null;
    employeeType?: string | null;
    isFieldStaff?: boolean;
  }>;

  const dealerPartners = useMemo(() => {
    const rows = (partnersQ.data?.partners ?? []) as DealerPartner[];
    return rows.filter((p) => {
      const kind = p.mfgFinance?.dealerKind;
      return kind === 'DEALER' || kind === 'DISTRIBUTOR';
    });
  }, [partnersQ.data]);

  const partnerOptions: SelectOption[] = useMemo(
    () =>
      dealerPartners.map((p) => ({
        value: p.id,
        label: p.displayName,
        description: `${p.code} · ${p.mfgFinance?.dealerKind ?? 'B2B'}`,
      })),
    [dealerPartners],
  );

  const fieldEmployees = useMemo(() => {
    const field = employees.filter(
      (e) =>
        e.workPlacement === 'FIELD' ||
        e.isFieldStaff === true ||
        e.employeeType === 'FIELD_SALES',
    );
    return field.length ? field : employees;
  }, [employees]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [assign, setAssign] = useState({
    workSiteId: '',
    employeeId: '',
    fromDate: new Date().toISOString().slice(0, 10),
  });

  const applyPartnerToForm = async (partnerId: string) => {
    if (!partnerId) {
      setForm((f) => ({ ...f, businessPartnerId: '' }));
      return;
    }
    const cached = dealerPartners.find((p) => p.id === partnerId);
    try {
      const detail = await manufacturingApi.getPartner(partnerId);
      const partner = (detail as { partner?: DealerPartner }).partner ?? cached;
      if (!partner) return;
      const addr = partner.billingAddress;
      const addressLine = addr
        ? [addr.addressLine1, addr.city, addr.district, addr.pincode].filter(Boolean).join(', ')
        : '';
      setForm((f) => ({
        ...f,
        businessPartnerId: partnerId,
        code: partner.code.slice(0, 30),
        name: partner.displayName.slice(0, 150),
        address: addressLine || f.address,
        latitude:
          addr?.latitude != null ? String(addr.latitude) : f.latitude,
        longitude:
          addr?.longitude != null ? String(addr.longitude) : f.longitude,
      }));
      toast.success('Filled from partner — adjust GPS at shop if needed');
    } catch {
      if (cached) {
        setForm((f) => ({
          ...f,
          businessPartnerId: partnerId,
          code: cached.code.slice(0, 30),
          name: cached.displayName.slice(0, 150),
        }));
      }
    }
  };

  const captureGps = () => {
    if (!navigator.geolocation) {
      toast.error('GPS not available in this browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({
          ...f,
          latitude: String(pos.coords.latitude),
          longitude: String(pos.coords.longitude),
        }));
        toast.success('Shop location captured — set radius and save');
      },
      () => toast.error('Allow location access to pin this shop'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const startEdit = (s: Site) => {
    setEditingId(s.id);
    setForm({
      businessPartnerId: s.businessPartnerId ?? '',
      code: s.code,
      name: s.name,
      siteType: s.siteType,
      latitude: s.latitude != null ? String(s.latitude) : '',
      longitude: s.longitude != null ? String(s.longitude) : '',
      geofenceRadiusM: s.geofenceRadiusM != null ? String(s.geofenceRadiusM) : '120',
      address: s.address ?? '',
    });
    toast.message('Editing shop — save or cancel');
  };

  const saveSite = useMutation({
    mutationFn: () => {
      const body = {
        businessPartnerId: form.businessPartnerId.trim() || undefined,
        code: form.code.trim(),
        name: form.name.trim(),
        siteType: form.siteType,
        latitude: form.latitude.trim() ? Number(form.latitude) : undefined,
        longitude: form.longitude.trim() ? Number(form.longitude) : undefined,
        geofenceRadiusM: Number(form.geofenceRadiusM) || 120,
        address: form.address.trim() || undefined,
      };
      if (editingId) {
        return manufacturingApi.updateHrmWorkSite(editingId, body);
      }
      return manufacturingApi.createHrmWorkSite(body);
    },
    onSuccess: () => {
      toast.success(editingId ? 'Shop updated' : 'Shop / visit GPS saved');
      resetForm();
      invalidateShops();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const retireSite = useMutation({
    mutationFn: (id: string) => manufacturingApi.retireHrmWorkSite(id),
    onSuccess: () => {
      toast.success('Shop removed from active routes (retired)');
      if (editingId) resetForm();
      invalidateShops();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Delete failed'),
  });

  const reactivateSite = useMutation({
    mutationFn: (id: string) => manufacturingApi.updateHrmWorkSite(id, { isActive: true }),
    onSuccess: () => {
      toast.success('Shop reactivated');
      invalidateShops();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Reactivate failed'),
  });

  const assignSite = useMutation({
    mutationFn: () =>
      manufacturingApi.assignHrmWorkSite(assign.workSiteId, {
        employeeId: assign.employeeId,
        fromDate: assign.fromDate,
        isPrimary: true,
      }),
    onSuccess: () => {
      toast.success('Field employee linked to this shop');
      setAssign((a) => ({ ...a, employeeId: '' }));
      invalidateShops();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Assign failed'),
  });

  const canSaveShop =
    Boolean(form.businessPartnerId) || (form.code.trim().length > 0 && form.name.trim().length > 0);

  return (
    <MfgCard className="space-y-4">
      <div>
        <h3 className="font-semibold text-stone-900">
          {variant === 'field'
            ? 'Dealers, distributors & visit shops'
            : 'Field & marketing — shops & visit GPS'}
        </h3>
        <p className="text-sm text-stone-500 mt-1">
          {variant === 'field' ? (
            <>
              Customer list for field routes and mobile visits. Link each shop to a{' '}
              <strong>dealer or distributor</strong> from{' '}
              <Link href="/manufacturing/partners" className="font-semibold text-emerald-800 underline">
                Partners
              </Link>
              , set GPS + radius, then pick shops in <strong>Sales routes</strong> below.
            </>
          ) : (
            <>
              For <strong>sales / marketing</strong> staff (not outlet billers). Pick a{' '}
              <strong>dealer or distributor</strong> from{' '}
              <Link href="/manufacturing/partners" className="font-semibold text-emerald-800 underline">
                Trade → Partners
              </Link>{' '}
              — shop code & name auto-fill. Then GPS + radius for mobile <strong>Visit</strong> punch.
            </>
          )}
        </p>
        {variant === 'hr' ? (
          <p className="text-xs text-stone-500 mt-2">
            <strong>Outlet billers / counter staff:</strong> link employee to retail outlet under{' '}
            <Link href="/manufacturing/hrm/employees" className="font-semibold text-emerald-800 underline">
              People → Edit employee → Outlet
            </Link>
            , and turn <strong>Face ON</strong> in HR settings outlet table above.
          </p>
        ) : null}
      </div>

      {canManage ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-3">
              <MfgField label="Dealer / distributor (from Partners)">
                <WebSearchSelect
                  id="fieldShopPartner"
                  value={form.businessPartnerId}
                  onChange={(id) => void applyPartnerToForm(id)}
                  options={partnerOptions}
                  placeholder="Search dealer or distributor…"
                  searchPlaceholder="Name, code, mobile…"
                  loading={partnersQ.isFetching}
                  onSearch={setPartnerSearch}
                />
              </MfgField>
              {!dealerPartners.length && !partnersQ.isLoading ? (
                <p className="text-xs text-amber-800 mt-1">
                  No dealers/distributors yet — add B2B customers in Partners and set type Dealer or Distributor in
                  finance profile.
                </p>
              ) : null}
            </div>
            <MfgField label="Shop code">
              <MfgInput
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="Auto from partner or SHOP-NH-01"
              />
            </MfgField>
            <MfgField label="Shop name">
              <MfgInput
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ravi Stores, NH Road"
              />
            </MfgField>
            <MfgField label="Type">
              <MfgSelect value={form.siteType} onChange={(e) => setForm({ ...form, siteType: e.target.value })}>
                <option value="STALL">Retail shop / stall</option>
                <option value="EVENT">Event / promotion</option>
                <option value="OFFICE">Area office</option>
                <option value="WAREHOUSE">Depot</option>
                <option value="FACTORY">Factory</option>
              </MfgSelect>
            </MfgField>
            <MfgField label="Radius (meters)">
              <MfgInput
                type="number"
                value={form.geofenceRadiusM}
                onChange={(e) => setForm({ ...form, geofenceRadiusM: e.target.value })}
              />
            </MfgField>
            <MfgField label="Latitude">
              <MfgInput value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} />
            </MfgField>
            <MfgField label="Longitude">
              <MfgInput value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} />
            </MfgField>
            <div className="sm:col-span-2 lg:col-span-3">
              <MfgField label="Address (optional)">
                <MfgInput value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </MfgField>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <MfgBtn type="button" variant="secondary" onClick={captureGps}>Capture GPS at shop</MfgBtn>
            {editingId ? (
              <MfgBtn type="button" variant="secondary" onClick={resetForm}>Cancel edit</MfgBtn>
            ) : null}
            <MfgBtn
              onClick={() => saveSite.mutate()}
              disabled={!canSaveShop || saveSite.isPending}
            >
              {editingId ? 'Update shop' : 'Save shop'}
            </MfgBtn>
          </div>

          <div className="border-t border-stone-100 pt-4 grid gap-3 sm:grid-cols-3 items-end">
            <MfgField label="Link field employee to shop">
              <MfgSelect value={assign.workSiteId} onChange={(e) => setAssign({ ...assign, workSiteId: e.target.value })}>
                <option value="">Select shop</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgField label="Employee (field / sales)">
              <MfgSelect value={assign.employeeId} onChange={(e) => setAssign({ ...assign, employeeId: e.target.value })}>
                <option value="">Select</option>
                {fieldEmployees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </MfgSelect>
            </MfgField>
            <MfgBtn
              onClick={() => assignSite.mutate()}
              disabled={!assign.workSiteId || !assign.employeeId || assignSite.isPending}
            >
              Link employee
            </MfgBtn>
          </div>
        </>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-2xs uppercase text-stone-500 border-b">
              <th className="py-2 pr-3">Shop</th>
              <th className="py-2 pr-3">Partner</th>
              <th className="py-2 pr-3">Linked employees</th>
              <th className="py-2 pr-3">GPS</th>
              <th className="py-2 pr-3">Radius</th>
              {canManage ? <th className="py-2 pr-3">Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {sites.map((s) => (
              <tr
                key={s.id}
                className={`border-b border-stone-50 align-top ${s.isActive === false ? 'opacity-60' : ''}`}
              >
                <td className="py-2 pr-3 font-medium">
                  {s.name} <span className="text-stone-400 text-xs">({s.code})</span>
                  {s.isActive === false ? (
                    <span className="ml-1 text-2xs uppercase text-amber-700">retired</span>
                  ) : null}
                </td>
                <td className="py-2 pr-3 text-xs">
                  {s.businessPartner
                    ? `${s.businessPartner.displayName} (${s.businessPartner.code})`
                    : '—'}
                </td>
                <td className="py-2 pr-3 text-xs text-stone-700">
                  {s.assignedEmployees?.length
                    ? s.assignedEmployees.map((a) => (
                        <span key={a.employeeId} className="block">
                          {a.fullName} ({a.employeeCode})
                          {a.isPrimary ? ' · primary' : ''}
                        </span>
                      ))
                    : '—'}
                </td>
                <td className="py-2 pr-3 text-xs">
                  {s.latitude != null && s.longitude != null ? `${s.latitude}, ${s.longitude}` : '—'}
                </td>
                <td className="py-2 pr-3">{s.geofenceRadiusM != null ? `${s.geofenceRadiusM} m` : '—'}</td>
                {canManage ? (
                  <td className="py-2 pr-3">
                    <div className="flex flex-wrap gap-1">
                      {s.isActive !== false ? (
                        <>
                          <MfgBtn type="button" size="sm" variant="secondary" onClick={() => startEdit(s)}>
                            Edit
                          </MfgBtn>
                          <MfgBtn
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={retireSite.isPending}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Remove "${s.name}" from active field routes? You can reactivate later.`,
                                )
                              ) {
                                retireSite.mutate(s.id);
                              }
                            }}
                          >
                            Delete
                          </MfgBtn>
                        </>
                      ) : (
                        <MfgBtn
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={reactivateSite.isPending}
                          onClick={() => reactivateSite.mutate(s.id)}
                        >
                          Reactivate
                        </MfgBtn>
                      )}
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
            {!sites.length ? (
              <tr>
                <td colSpan={canManage ? 6 : 5} className="py-4 text-center text-stone-500">
                  No shops yet — pick a dealer/distributor and save visit GPS.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </MfgCard>
  );
}
