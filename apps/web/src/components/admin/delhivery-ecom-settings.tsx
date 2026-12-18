'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  CheckCircle2,
  AlertTriangle,
  Truck,
  MapPin,
  Star,
  Trash2,
  Pencil,
  X,
  Download,
  ShieldCheck,
} from 'lucide-react';
import { adminApi } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import { getApiUrl } from '@/lib/api/config';
import { cn } from '@/lib/utils';

type Tier = {
  min: number;
  max: number | null;
  type: string;
  value?: number;
};

type PickupLoc = Record<string, unknown>;

const DEFAULT_TIERS: Tier[] = [
  { min: 0, max: 499.99, type: 'FULL' },
  { min: 500, max: 999.99, type: 'PERCENT', value: 50 },
  { min: 1000, max: null, type: 'FREE' },
];

const EMPTY_LOC = {
  name: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  isDefault: false,
  syncToDelhivery: true,
  existingInDelhivery: false,
};

type Props = {
  /** Show tiered shipping fee editor (Shipping page). Hidden on main Settings. */
  showTiers?: boolean;
  className?: string;
};

export function DelhiveryEcomSettings({ showTiers = false, className }: Props) {
  const qc = useQueryClient();
  const { data: settingsData } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: adminApi.settings,
  });
  const { data: cfg } = useQuery({
    queryKey: ['delhivery-config'],
    queryFn: adminApi.delhiveryConfig,
  });
  const { data: locData, isLoading: locLoading } = useQuery({
    queryKey: ['delhivery-locations'],
    queryFn: adminApi.delhiveryLocations,
  });

  const s = settingsData?.settings ?? {};
  const hasTenantToken = Boolean(s.delhiveryApiToken);
  const hasGlobalToken = Boolean(s.hasGlobalDelhiveryToken);
  const hasToken = Boolean(s.hasDelhiveryToken);

  const [form, setForm] = useState({
    delhiveryEnabled: false,
    delhiveryApiToken: '',
    delhiveryClientName: '',
    delhiveryMode: 'STAGING',
    delhiveryWebhookSecret: '',
    salesChannel: 'HYBRID',
    shippingChargeMode: 'EXCLUDED',
    shippingFee: 49,
    freeShippingMin: 499,
    shippingTiers: DEFAULT_TIERS as Tier[],
  });

  const [locForm, setLocForm] = useState(EMPTY_LOC);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_LOC);

  useEffect(() => {
    if (!settingsData?.settings) return;
    const st = settingsData.settings;
    setForm((f) => ({
      ...f,
      delhiveryEnabled: Boolean(st.delhiveryEnabled),
      delhiveryClientName: String(st.delhiveryClientName ?? ''),
      delhiveryMode: String(st.delhiveryMode ?? 'STAGING'),
      salesChannel: String(st.salesChannel ?? 'HYBRID'),
      shippingChargeMode: String(st.shippingChargeMode ?? 'EXCLUDED'),
      shippingFee: Number(st.shippingFee ?? 49),
      freeShippingMin: Number(st.freeShippingMin ?? 499),
      shippingTiers: Array.isArray(st.shippingTiers)
        ? (st.shippingTiers as Tier[])
        : DEFAULT_TIERS,
      delhiveryApiToken: '',
      delhiveryWebhookSecret: '',
    }));
  }, [settingsData]);

  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        delhiveryEnabled: form.delhiveryEnabled,
        delhiveryClientName: form.delhiveryClientName || null,
        delhiveryMode: form.delhiveryMode,
        salesChannel: form.salesChannel,
        shippingChargeMode: form.shippingChargeMode,
        shippingFee: form.shippingFee,
        freeShippingMin: form.freeShippingMin,
      };
      if (showTiers) body.shippingTiers = form.shippingTiers;
      if (form.delhiveryApiToken.trim()) {
        body.delhiveryApiToken = form.delhiveryApiToken.trim();
      }
      if (form.delhiveryWebhookSecret.trim()) {
        body.delhiveryWebhookSecret = form.delhiveryWebhookSecret.trim();
      }
      return adminApi.updateSettings(body);
    },
    onSuccess: () => {
      toast.success('Delhivery / e-commerce logistics saved');
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
      qc.invalidateQueries({ queryKey: ['delhivery-config'] });
      qc.invalidateQueries({ queryKey: ['store-config'] });
      setForm((f) => ({ ...f, delhiveryApiToken: '', delhiveryWebhookSecret: '' }));
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Save failed'),
  });

  const saveTokenOnly = useMutation({
    mutationFn: () => {
      const token = form.delhiveryApiToken.trim();
      if (!token) throw new Error('Enter a new API token to update');
      return adminApi.updateSettings({ delhiveryApiToken: token });
    },
    onSuccess: (res) => {
      const auto = (res as { delhiveryModeAutoSet?: string; message?: string })
        .delhiveryModeAutoSet;
      toast.success(
        auto
          ? `Token saved · mode set to ${auto}`
          : 'Delhivery API token updated',
      );
      if (auto) {
        setForm((f) => ({ ...f, delhiveryMode: auto }));
      }
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
      qc.invalidateQueries({ queryKey: ['delhivery-config'] });
      setForm((f) => ({ ...f, delhiveryApiToken: '' }));
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Token update failed'),
  });

  const addLoc = useMutation({
    mutationFn: () => adminApi.createDelhiveryLocation(locForm),
    onSuccess: () => {
      toast.success(
        locForm.existingInDelhivery
          ? 'Warehouse registered (already in Delhivery)'
          : 'Pickup location added',
      );
      qc.invalidateQueries({ queryKey: ['delhivery-locations'] });
      setLocForm({ ...EMPTY_LOC, isDefault: false });
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const syncFromDelhivery = useMutation({
    mutationFn: () => adminApi.syncDelhiveryLocations(),
    onSuccess: (res) => {
      toast.info(res.message, { duration: 8000 });
      if (res.imported > 0) toast.success(`Imported ${res.imported} warehouse(s)`);
      qc.invalidateQueries({ queryKey: ['delhivery-locations'] });
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Sync failed'),
  });

  const verifyToken = useMutation({
    mutationFn: () => adminApi.verifyDelhivery(),
    onSuccess: (res) => {
      if (res.valid) {
        toast.success(`Delhivery OK · ${res.mode} · ${res.clientName}`);
        return;
      }
      const worksIn = (res as { worksInMode?: string }).worksInMode;
      if (worksIn) {
        toast.error(
          `Token works in ${worksIn} but mode is ${res.mode}. Switch to ${worksIn} and Save.`,
          { duration: 10000 },
        );
        setForm((f) => ({ ...f, delhiveryMode: worksIn }));
        return;
      }
      toast.error(
        (res as { message?: string }).message ||
          'Token invalid — paste fresh token from Delhivery One',
        { duration: 10000 },
      );
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Verify failed'),
  });

  const updateLoc = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      adminApi.updateDelhiveryLocation(id, body),
    onSuccess: () => {
      toast.success('Pickup location updated');
      qc.invalidateQueries({ queryKey: ['delhivery-locations'] });
      setEditingId(null);
    },
    onError: (e) =>
      toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  function onSave(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  function onAddLoc(e: FormEvent) {
    e.preventDefault();
    addLoc.mutate();
  }

  function startEdit(loc: PickupLoc) {
    setEditingId(String(loc.id));
    setEditForm({
      name: String(loc.name ?? ''),
      phone: String(loc.phone ?? ''),
      address: String(loc.address ?? ''),
      city: String(loc.city ?? ''),
      state: String(loc.state ?? ''),
      pincode: String(loc.pincode ?? ''),
      isDefault: Boolean(loc.isDefault),
      syncToDelhivery: false,
      existingInDelhivery: Boolean(loc.existingInDelhivery),
    });
  }

  function onUpdateLoc(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    updateLoc.mutate({
      id: editingId,
      body: {
        name: editForm.name,
        phone: editForm.phone,
        address: editForm.address,
        city: editForm.city,
        state: editForm.state,
        pincode: editForm.pincode,
        isDefault: editForm.isDefault,
      },
    });
  }

  const locations = (locData?.locations ?? []) as PickupLoc[];
  const defaultLoc = locations.find((l) => l.isDefault);
  const webhookUrl = String(cfg?.webhookUrl || `${getApiUrl()}/api/webhooks/delhivery`);
  const slug = String(s.storeSlug ?? 'store');

  return (
    <div className={cn('space-y-6', className)}>
      <form
        onSubmit={onSave}
        className="space-y-4 rounded-2xl border border-forest/10 bg-white/70 p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold text-forest">
            <Truck size={18} /> Delhivery & e-commerce logistics
          </h2>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
              hasToken && form.delhiveryEnabled
                ? 'bg-leaf/20 text-forest'
                : 'bg-accent/20 text-forest-deep',
            )}
          >
            {hasToken && form.delhiveryEnabled ? (
              <>
                <CheckCircle2 size={14} /> Active
                {form.delhiveryMode === 'PRODUCTION' ? ' · Live' : ' · Staging'}
              </>
            ) : (
              <>
                <AlertTriangle size={14} /> Not ready
              </>
            )}
          </span>
        </div>

        <p className="text-xs text-muted">
          Same flow for every Gumasta e-commerce store — tenant API token, pickup warehouse,
          sales channel, and webhooks. Global fallback: <code>DELHIVERY_API_TOKEN</code> env.
        </p>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.delhiveryEnabled}
            onChange={(e) =>
              setForm((f) => ({ ...f, delhiveryEnabled: e.target.checked }))
            }
          />
          Enable Delhivery shipping for this store
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-muted">
            Sales channel
            <select
              value={form.salesChannel}
              onChange={(e) =>
                setForm((f) => ({ ...f, salesChannel: e.target.value }))
              }
              className="mt-1 w-full rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm"
            >
              <option value="ECOMMERCE">E-commerce only (online orders)</option>
              <option value="PHYSICAL">Physical store only (no online checkout)</option>
              <option value="HYBRID">Hybrid (online + in-store)</option>
            </select>
          </label>
          <label className="text-xs text-muted">
            Delhivery mode
            <select
              value={form.delhiveryMode}
              onChange={(e) =>
                setForm((f) => ({ ...f, delhiveryMode: e.target.value }))
              }
              className="mt-1 w-full rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm"
            >
              <option value="STAGING">Staging (test AWB)</option>
              <option value="PRODUCTION">Production (live shipments)</option>
            </select>
          </label>
          <label className="text-xs text-muted sm:col-span-2">
            Client name (registered with Delhivery)
            <input
              value={form.delhiveryClientName}
              onChange={(e) =>
                setForm((f) => ({ ...f, delhiveryClientName: e.target.value }))
              }
              className="mt-1 w-full rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm"
              placeholder="As on Delhivery One account"
            />
          </label>
        </div>

        <div className="rounded-xl border border-forest/10 bg-meadow/30 p-4 space-y-3">
          <p className="text-sm font-medium text-forest">API token</p>
          <p className="text-xs text-muted">
            {hasTenantToken
              ? 'Tenant token saved in database. Paste a new token below to replace it.'
              : hasGlobalToken
                ? 'Using global env token. Save a tenant token to override.'
                : 'Paste token from Delhivery One → Settings → API Setup.'}
          </p>
          <label className="block text-xs text-muted">
            Delhivery API token{' '}
            {hasToken ? (
              <span className="text-leaf">(saved · leave blank to keep)</span>
            ) : (
              <span className="text-accent">(required for shipping)</span>
            )}
            <input
              type="password"
              value={form.delhiveryApiToken}
              onChange={(e) =>
                setForm((f) => ({ ...f, delhiveryApiToken: e.target.value }))
              }
              placeholder={hasToken ? '•••••••• (unchanged)' : 'Paste API token'}
              className="mt-1 w-full rounded-xl border border-forest/15 bg-white px-3 py-2 text-sm"
              autoComplete="new-password"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!form.delhiveryApiToken.trim() || saveTokenOnly.isPending}
              onClick={() => saveTokenOnly.mutate()}
              className="rounded-xl border border-forest/25 px-3 py-1.5 text-xs font-semibold text-forest disabled:opacity-50"
            >
              {saveTokenOnly.isPending ? 'Updating…' : 'Update token only'}
            </button>
          </div>
        </div>

        <label className="text-xs text-muted block">
          Webhook secret (optional — header <code>x-delhivery-secret</code>)
          <input
            type="password"
            value={form.delhiveryWebhookSecret}
            onChange={(e) =>
              setForm((f) => ({ ...f, delhiveryWebhookSecret: e.target.value }))
            }
            placeholder="Leave blank to keep"
            className="mt-1 w-full rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm"
            autoComplete="new-password"
          />
        </label>

        <p className="rounded-xl bg-meadow/60 px-3 py-2 text-xs text-forest">
          Webhook URL for Delhivery One ({slug}):{' '}
          <code className="break-all">{webhookUrl}</code>
        </p>

        {showTiers ? (
          <>
            <h3 className="pt-2 font-semibold text-forest">Delivery charges</h3>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Charge mode
              <select
                value={form.shippingChargeMode}
                onChange={(e) =>
                  setForm((f) => ({ ...f, shippingChargeMode: e.target.value }))
                }
                className="rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm text-ink"
              >
                <option value="LIVE">Live courier rate — by pincode and parcel weight</option>
                <option value="EXCLUDED">Flat fee — charge at checkout</option>
                <option value="INCLUDED">Included — ₹0 at checkout</option>
              </select>
              {form.shippingChargeMode === 'LIVE' ? (
                <span className="text-caption leading-snug">
                  Checkout asks Delhivery for the real charge from your default pickup pincode to the
                  customer&apos;s pincode, using product weights (0.5 kg if a product has none). The
                  free-shipping rules below still apply. The minimum fee below is always the lowest charge, and is used if Delhivery does not answer.
                </span>
              ) : null}
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-muted">
                {form.shippingChargeMode === 'LIVE' ? 'Minimum shipping fee (₹)' : 'Base shipping fee (₹)'}
                <input
                  type="number"
                  min={0}
                  value={form.shippingFee}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, shippingFee: Number(e.target.value) }))
                  }
                  className="mt-1 w-full rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs text-muted">
                Legacy free-shipping min (fallback)
                <input
                  type="number"
                  min={0}
                  value={form.freeShippingMin}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      freeShippingMin: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm"
                />
              </label>
            </div>
            <TierEditor
              tiers={form.shippingTiers}
              onChange={(shippingTiers) => setForm((f) => ({ ...f, shippingTiers }))}
            />
          </>
        ) : null}

        <button
          type="submit"
          disabled={save.isPending}
          className="rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-sand disabled:opacity-60"
        >
          {save.isPending ? 'Saving…' : 'Save Delhivery settings'}
        </button>
      </form>

      <section className="space-y-4 rounded-2xl border border-forest/10 bg-white/70 p-5">
        <h2 className="flex items-center gap-2 font-semibold text-forest">
          <MapPin size={18} /> Pickup / warehouse addresses
        </h2>
        <p className="text-xs text-muted">
          Name must match Delhivery warehouse exactly (case-sensitive). Default location is
          used when creating AWB from Orders.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!hasToken || verifyToken.isPending}
            onClick={() => verifyToken.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-forest/20 bg-white px-3 py-2 text-xs font-semibold text-forest disabled:opacity-50"
          >
            <ShieldCheck size={14} />
            {verifyToken.isPending ? 'Checking…' : 'Verify API token'}
          </button>
          <button
            type="button"
            disabled={!hasToken || syncFromDelhivery.isPending}
            onClick={() => syncFromDelhivery.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-3 py-2 text-xs font-semibold text-sand disabled:opacity-50"
          >
            <Download size={14} />
            {syncFromDelhivery.isPending ? 'Fetching…' : 'Fetch warehouses from Delhivery'}
          </button>
        </div>
        <p className="text-xs text-amber-900/80 rounded-lg bg-amber-50 px-3 py-2">
          If fetch returns nothing, Delhivery may not expose warehouse list via API. Use{' '}
          <strong>Already registered in Delhivery</strong> below and enter the exact warehouse
          name from Delhivery One dashboard.
        </p>

        {locations.length > 0 ? (
          <label className="text-xs text-muted block max-w-md">
            Default pickup location
            <select
              value={String(defaultLoc?.id ?? '')}
              onChange={(e) => {
                const id = e.target.value;
                if (!id) return;
                adminApi
                  .setDefaultDelhiveryLocation(id)
                  .then(() => {
                    toast.success('Default pickup updated');
                    qc.invalidateQueries({ queryKey: ['delhivery-locations'] });
                  })
                  .catch((err) =>
                    toast.error(err instanceof ApiError ? err.message : 'Failed'),
                  );
              }}
              className="mt-1 w-full rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm"
            >
              <option value="">Select default…</option>
              {locations.map((loc) => (
                <option key={String(loc.id)} value={String(loc.id)}>
                  {String(loc.name)} — {String(loc.city)}, {String(loc.pincode)}
                  {loc.isDefault ? ' (default)' : ''}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <form onSubmit={onAddLoc} className="grid gap-2 sm:grid-cols-2">
          {(
            [
              ['name', 'Warehouse name'],
              ['phone', 'Phone'],
              ['address', 'Address'],
              ['city', 'City'],
              ['state', 'State'],
              ['pincode', 'Pincode'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="text-xs text-muted">
              {label}
              <input
                required
                value={locForm[key]}
                onChange={(e) =>
                  setLocForm((f) => ({ ...f, [key]: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm"
              />
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={locForm.isDefault}
              onChange={(e) =>
                setLocForm((f) => ({ ...f, isDefault: e.target.checked }))
              }
            />
            Set as default location
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={locForm.existingInDelhivery}
              onChange={(e) =>
                setLocForm((f) => ({
                  ...f,
                  existingInDelhivery: e.target.checked,
                  syncToDelhivery: e.target.checked ? false : f.syncToDelhivery,
                }))
              }
            />
            Already registered in Delhivery (SPOC created — use exact name)
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={locForm.syncToDelhivery}
              disabled={locForm.existingInDelhivery}
              onChange={(e) =>
                setLocForm((f) => ({ ...f, syncToDelhivery: e.target.checked }))
              }
            />
            Sync to Delhivery API on create (new warehouse)
          </label>
          <button
            type="submit"
            disabled={addLoc.isPending}
            className="sm:col-span-2 rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-sand disabled:opacity-60"
          >
            {addLoc.isPending ? 'Adding…' : 'Add pickup address'}
          </button>
        </form>

        {locLoading ? (
          <p className="text-sm text-muted">Loading locations…</p>
        ) : (
          <ul className="divide-y divide-forest/10">
            {locations.map((loc) =>
              editingId === String(loc.id) ? (
                <li key={String(loc.id)} className="py-4">
                  <form onSubmit={onUpdateLoc} className="grid gap-2 sm:grid-cols-2">
                    <p className="sm:col-span-2 text-sm font-medium text-forest">
                      Edit pickup address
                    </p>
                    {(
                      [
                        ['name', 'Warehouse name'],
                        ['phone', 'Phone'],
                        ['address', 'Address'],
                        ['city', 'City'],
                        ['state', 'State'],
                        ['pincode', 'Pincode'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="text-xs text-muted">
                        {label}
                        <input
                          required
                          value={editForm[key]}
                          onChange={(e) =>
                            setEditForm((f) => ({ ...f, [key]: e.target.value }))
                          }
                          className="mt-1 w-full rounded-xl border border-forest/15 bg-sand px-3 py-2 text-sm"
                        />
                      </label>
                    ))}
                    <label className="flex items-center gap-2 text-sm sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={editForm.isDefault}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            isDefault: e.target.checked,
                          }))
                        }
                      />
                      Default location
                    </label>
                    <div className="sm:col-span-2 flex gap-2">
                      <button
                        type="submit"
                        disabled={updateLoc.isPending}
                        className="rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-sand"
                      >
                        {updateLoc.isPending ? 'Saving…' : 'Save changes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded-xl border border-forest/20 px-3 py-2 text-sm"
                      >
                        <X size={14} /> Cancel
                      </button>
                    </div>
                  </form>
                </li>
              ) : (
                <li
                  key={String(loc.id)}
                  className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-ink">
                      {String(loc.name)}
                      {loc.isDefault ? (
                        <span className="ml-2 inline-flex items-center gap-0.5 text-xs text-leaf">
                          <Star size={12} /> default
                        </span>
                      ) : null}
                    </p>
                    <p className="text-muted">
                      {String(loc.address)}, {String(loc.city)}, {String(loc.state)}{' '}
                      {String(loc.pincode)}
                    </p>
                    <p className="text-xs text-muted">
                      {loc.phone ? `Ph: ${String(loc.phone)} · ` : ''}
                      {loc.delhiverySynced ? 'Synced to Delhivery' : 'Local only'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="text-xs font-semibold text-forest inline-flex items-center gap-1"
                      onClick={() => startEdit(loc)}
                    >
                      <Pencil size={12} /> Edit
                    </button>
                    {!loc.isDefault ? (
                      <button
                        type="button"
                        className="text-xs font-semibold text-forest"
                        onClick={() =>
                          adminApi
                            .setDefaultDelhiveryLocation(String(loc.id))
                            .then(() => {
                              toast.success('Default updated');
                              qc.invalidateQueries({
                                queryKey: ['delhivery-locations'],
                              });
                            })
                            .catch((e) =>
                              toast.error(
                                e instanceof ApiError ? e.message : 'Failed',
                              ),
                            )
                        }
                      >
                        Make default
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="text-danger"
                      aria-label="Delete"
                      onClick={() => {
                        if (!confirm('Delete this pickup address?')) return;
                        adminApi
                          .deleteDelhiveryLocation(String(loc.id))
                          .then(() => {
                            toast.success('Deleted');
                            qc.invalidateQueries({
                              queryKey: ['delhivery-locations'],
                            });
                          })
                          .catch((e) =>
                            toast.error(
                              e instanceof ApiError ? e.message : 'Failed',
                            ),
                          );
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </li>
              ),
            )}
            {locations.length === 0 && (
              <p className="py-4 text-sm text-muted">No pickup addresses yet.</p>
            )}
          </ul>
        )}
      </section>
    </div>
  );
}

function TierEditor({
  tiers,
  onChange,
}: {
  tiers: Tier[];
  onChange: (tiers: Tier[]) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-forest">Tiered discounts</p>
      <p className="text-xs text-muted">
        Example: below ₹500 full fee · ₹500–1000 → 50% off · above ₹1000 free
      </p>
      {tiers.map((tier, idx) => (
        <div
          key={idx}
          className="grid grid-cols-2 gap-2 rounded-xl border border-forest/10 p-2 sm:grid-cols-5"
        >
          <input
            type="number"
            placeholder="Min"
            value={tier.min}
            onChange={(e) => {
              const next = [...tiers];
              next[idx] = { ...tier, min: Number(e.target.value) };
              onChange(next);
            }}
            className="rounded-lg border border-forest/15 bg-sand px-2 py-1.5 text-sm"
          />
          <input
            type="number"
            placeholder="Max (empty=∞)"
            value={tier.max ?? ''}
            onChange={(e) => {
              const next = [...tiers];
              next[idx] = {
                ...tier,
                max: e.target.value === '' ? null : Number(e.target.value),
              };
              onChange(next);
            }}
            className="rounded-lg border border-forest/15 bg-sand px-2 py-1.5 text-sm"
          />
          <select
            value={tier.type}
            onChange={(e) => {
              const next = [...tiers];
              next[idx] = { ...tier, type: e.target.value };
              onChange(next);
            }}
            className="rounded-lg border border-forest/15 bg-sand px-2 py-1.5 text-sm"
          >
            <option value="FULL">Full fee</option>
            <option value="PERCENT">% off fee</option>
            <option value="FLAT">Flat fee</option>
            <option value="FREE">Free</option>
          </select>
          <input
            type="number"
            placeholder="Value"
            value={tier.value ?? ''}
            disabled={tier.type === 'FULL' || tier.type === 'FREE'}
            onChange={(e) => {
              const next = [...tiers];
              next[idx] = { ...tier, value: Number(e.target.value) };
              onChange(next);
            }}
            className="rounded-lg border border-forest/15 bg-sand px-2 py-1.5 text-sm disabled:opacity-40"
          />
          <button
            type="button"
            className="rounded-lg text-danger text-sm"
            onClick={() => onChange(tiers.filter((_, i) => i !== idx))}
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className="text-sm font-semibold text-forest"
        onClick={() => onChange([...tiers, { min: 0, max: null, type: 'FULL' }])}
      >
        + Add tier
      </button>
      <button
        type="button"
        className="ml-3 text-sm text-muted underline"
        onClick={() => onChange(DEFAULT_TIERS)}
      >
        Reset to 500 / 50% / free example
      </button>
    </div>
  );
}
