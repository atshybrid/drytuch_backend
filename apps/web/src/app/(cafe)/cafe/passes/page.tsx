'use client';

import Link from 'next/link';
import { FormEvent, Fragment, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, KeyRound, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { cafeApi } from '@/lib/api/cafe';
import { mergePassGroups, passGroupLabel } from '@/lib/cafe-pass-groups';

type PickMode = 'ONE_FROM_GROUP' | 'ANY_IN_SLOT' | 'SPECIFIC_ITEMS';

type EntitlementRow = {
  label: string;
  pickMode: PickMode;
  mealSlot: string;
  mealSize: '' | 'MINI' | 'FULL';
  qtyPerDay: number;
  passGroup: string;
  itemIds: string[];
};

type MenuItem = {
  id: string;
  name: string;
  passGroup?: string;
  mealSize?: string;
  category?: { mealSlot?: string };
};

const MEAL_SLOTS = ['BREAKFAST', 'LUNCH', 'SNACK', 'ANY'];

const RULE_PRESETS: EntitlementRow[] = [
  {
    label: 'Breakfast — 1 plate',
    pickMode: 'ONE_FROM_GROUP',
    mealSlot: 'BREAKFAST',
    mealSize: '',
    qtyPerDay: 1,
    passGroup: 'breakfast-plate',
    itemIds: [],
  },
  {
    label: 'Lunch — Mini meal',
    pickMode: 'ANY_IN_SLOT',
    mealSlot: 'LUNCH',
    mealSize: 'MINI',
    qtyPerDay: 1,
    passGroup: '',
    itemIds: [],
  },
  {
    label: 'Lunch — Full meal',
    pickMode: 'ANY_IN_SLOT',
    mealSlot: 'LUNCH',
    mealSize: 'FULL',
    qtyPerDay: 1,
    passGroup: '',
    itemIds: [],
  },
  {
    label: 'Tea / Coffee',
    pickMode: 'SPECIFIC_ITEMS',
    mealSlot: 'ANY',
    mealSize: '',
    qtyPerDay: 2,
    passGroup: '',
    itemIds: [],
  },
];

function emptyRule(): EntitlementRow {
  return {
    label: '',
    pickMode: 'ANY_IN_SLOT',
    mealSlot: 'LUNCH',
    mealSize: '',
    qtyPerDay: 1,
    passGroup: '',
    itemIds: [],
  };
}

function istToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function addDays(fromYmd: string, days: number) {
  const d = new Date(`${fromYmd}T00:00:00+05:30`);
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function formatDisplayDate(ymd: string) {
  if (!ymd || ymd.length < 10) return '—';
  const d = new Date(`${ymd.slice(0, 10)}T00:00:00+05:30`);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

const EXPIRY_PRESETS = [
  { label: '30 days', days: 30 },
  { label: '3 months', days: 90 },
  { label: '6 months', days: 180 },
  { label: '1 year', days: 365 },
];

export default function CafePassesPage() {
  const qc = useQueryClient();
  const [panel, setPanel] = useState<'assign' | 'plan' | null>(null);
  const [customGroupCode, setCustomGroupCode] = useState<Record<number, string>>({});
  const [showExpired, setShowExpired] = useState(false);
  const [extendId, setExtendId] = useState<string | null>(null);
  const [extendTo, setExtendTo] = useState('');
  const [form, setForm] = useState({
    planId: '',
    customerName: '',
    mobile: '',
    companyName: '',
    validFrom: istToday(),
    validTo: addDays(istToday(), 30),
  });
  const [planForm, setPlanForm] = useState({
    name: '',
    priceMonthly: 3500,
    entitlements: [RULE_PRESETS[0], RULE_PRESETS[3]] as EntitlementRow[],
  });

  const plansQ = useQuery({ queryKey: ['cafe-pass-plans'], queryFn: cafeApi.passPlans });
  const groupsQ = useQuery({ queryKey: ['cafe-pass-groups'], queryFn: cafeApi.passGroups });
  const passesQ = useQuery({
    queryKey: ['cafe-passes', showExpired],
    queryFn: () => cafeApi.customerPasses(showExpired),
  });
  const menuQ = useQuery({ queryKey: ['cafe-menu'], queryFn: cafeApi.menu });

  const allMenuItems = useMemo(() => {
    const cats = (menuQ.data?.categories ?? []) as Array<{ items?: MenuItem[] }>;
    return cats.flatMap((c) => c.items ?? []);
  }, [menuQ.data]);

  const passGroups = useMemo(
    () => mergePassGroups(groupsQ.data?.groups),
    [groupsQ.data?.groups],
  );
  const ungroupedItems = groupsQ.data?.ungroupedPassItems ?? [];

  const plans = (plansQ.data?.plans ?? []) as Array<{
    id: string;
    name: string;
    priceMonthly: number;
    rulesSummary?: string[];
    entitlements?: Array<{ pickMode?: string; passGroup?: string; label?: string }>;
  }>;
  const passes = (passesQ.data?.passes ?? []) as Array<{
    id: string;
    validFrom: string;
    validTo: string;
    status?: 'ACTIVE' | 'EXPIRED' | 'UPCOMING' | 'INACTIVE';
    daysLeft?: number;
    isActive?: boolean;
    customer?: { name: string; mobile: string; companyName?: string };
    plan?: { name: string };
  }>;

  const assign = useMutation({
    mutationFn: () => cafeApi.assignPass(form),
    onSuccess: () => {
      toast.success('Pass assigned');
      setPanel(null);
      qc.invalidateQueries({ queryKey: ['cafe-passes'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Assign failed'),
  });

  const createPlan = useMutation({
    mutationFn: () =>
      cafeApi.createPassPlan({
        name: planForm.name,
        planType: 'FULL_DAY',
        priceMonthly: planForm.priceMonthly,
        entitlements: planForm.entitlements.map((e) => ({
          label: e.label,
          pickMode: e.pickMode,
          mealSlot: e.mealSlot || undefined,
          mealSize: e.mealSize || undefined,
          qtyPerDay: e.qtyPerDay,
          passGroup: e.pickMode === 'ONE_FROM_GROUP' ? e.passGroup : undefined,
          itemIds: e.pickMode === 'SPECIFIC_ITEMS' ? e.itemIds : undefined,
        })),
      }),
    onSuccess: () => {
      toast.success('Pass plan created');
      setPanel(null);
      setPlanForm({ name: '', priceMonthly: 3500, entitlements: [RULE_PRESETS[0], RULE_PRESETS[3]] });
      qc.invalidateQueries({ queryKey: ['cafe-pass-plans'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Plan create failed'),
  });

  const otpMut = useMutation({
    mutationFn: (passId: string) => cafeApi.generatePassOtp(passId),
    onSuccess: (res) => {
      toast.success(`OTP for ${res.customerName ?? res.mobile}: ${res.otp}`, { duration: 10000 });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'OTP failed'),
  });

  const extendPass = useMutation({
    mutationFn: ({ id, validTo }: { id: string; validTo: string }) =>
      cafeApi.updatePass(id, { validTo, isActive: true }),
    onSuccess: () => {
      toast.success('Pass expiry updated');
      setExtendId(null);
      qc.invalidateQueries({ queryKey: ['cafe-passes'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Update failed'),
  });

  const deactivatePass = useMutation({
    mutationFn: (id: string) => cafeApi.updatePass(id, { isActive: false }),
    onSuccess: () => {
      toast.success('Pass deactivated');
      qc.invalidateQueries({ queryKey: ['cafe-passes'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  function applyExpiryPreset(days: number) {
    setForm((f) => ({
      ...f,
      validFrom: istToday(),
      validTo: addDays(istToday(), days),
    }));
  }

  function statusBadge(p: (typeof passes)[0]) {
    const st = p.status ?? 'ACTIVE';
    if (st === 'EXPIRED') {
      return <span className="rounded-full bg-red-100 px-2 py-0.5 text-2xs font-semibold text-red-800">Expired</span>;
    }
    if (st === 'UPCOMING') {
      return <span className="rounded-full bg-blue-100 px-2 py-0.5 text-2xs font-semibold text-blue-800">Upcoming</span>;
    }
    if (st === 'INACTIVE') {
      return <span className="rounded-full bg-stone-200 px-2 py-0.5 text-2xs font-semibold text-stone-600">Inactive</span>;
    }
    const days = p.daysLeft ?? 0;
    if (days <= 7) {
      return (
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-2xs font-semibold text-amber-900">
          {days} day{days === 1 ? '' : 's'} left
        </span>
      );
    }
    return (
      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-2xs font-semibold text-emerald-800">
        Active · {days}d left
      </span>
    );
  }

  function updateRule(idx: number, patch: Partial<EntitlementRow>) {
    setPlanForm((f) => ({
      ...f,
      entitlements: f.entitlements.map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    }));
  }

  function addPreset(preset: EntitlementRow) {
    setPlanForm((f) => ({
      ...f,
      entitlements: [...f.entitlements, { ...preset, itemIds: [...preset.itemIds] }],
    }));
  }

  function onSubmitAssign(e: FormEvent) {
    e.preventDefault();
    if (!form.planId) {
      toast.error('Select a plan');
      return;
    }
    assign.mutate();
  }

  function onSubmitPlan(e: FormEvent) {
    e.preventDefault();
    if (!planForm.name.trim()) {
      toast.error('Plan name required');
      return;
    }
    if (!planForm.entitlements.length) {
      toast.error('Add at least one daily rule');
      return;
    }
    for (const r of planForm.entitlements) {
      if (!r.label.trim()) {
        toast.error('Each rule needs a label');
        return;
      }
      if (r.pickMode === 'ONE_FROM_GROUP' && !r.passGroup) {
        toast.error('Breakfast-style rules need an item group');
        return;
      }
      if (r.pickMode === 'SPECIFIC_ITEMS' && !r.itemIds.length) {
        toast.error(`"${r.label}" — select at least one menu item`);
        return;
      }
    }
    createPlan.mutate();
  }

  function itemsForGroup(group: string) {
    const hit = passGroups.find((g) => g.code === group);
    return hit?.items ?? allMenuItems.filter((i) => i.passGroup === group);
  }

  function groupOptions(idx: number, current: string) {
    const custom = customGroupCode[idx]?.trim();
    const codes = new Set(passGroups.map((g) => g.code));
    if (current) codes.add(current);
    if (custom) codes.add(custom);
    return [...codes].map((code) => ({
      code,
      label: passGroups.find((g) => g.code === code)?.label ?? passGroupLabel(code),
    }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-amber-950">Meal passes</h1>
          <p className="text-sm text-stone-500">
            Set daily limits — breakfast plate, lunch mini/full, tea qty per day
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'plan' ? null : 'plan'))}
            className="flex items-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900"
          >
            <Plus size={16} /> Add plan
          </button>
          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'assign' ? null : 'assign'))}
            className="flex items-center gap-2 rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus size={16} /> Assign pass
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-amber-950">Item groups</h2>
              <p className="text-xs text-stone-500">
                Tag menu items under Menu → Pass group. Groups drive “pick 1 from plate” rules (Idli / Poori / Dosa).
              </p>
              {groupsQ.isError && (
                <p className="mt-1 text-xs text-amber-800">
                  Could not refresh groups from server — showing defaults. Hard-refresh if you still see the old plan form.
                </p>
              )}
            </div>
            <Link href="/cafe/menu" className="text-xs font-semibold text-amber-800 hover:underline">
              Edit on Menu →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {passGroups.map((g) => (
              <div key={g.code} className="rounded-xl border border-amber-100 bg-amber-50/40 p-3">
                <p className="text-sm font-bold text-amber-950">{g.label}</p>
                <p className="text-2xs text-stone-500">code: {g.code}</p>
                {g.itemCount > 0 ? (
                  <ul className="mt-2 space-y-0.5 text-xs text-stone-700">
                    {g.items.map((item) => (
                      <li key={item.id}>• {item.name}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-amber-800">No items tagged — assign on Menu page</p>
                )}
              </div>
            ))}
          </div>
          {ungroupedItems.length > 0 && (
            <p className="mt-3 text-xs text-stone-500">
              {ungroupedItems.length} pass-eligible items without a group:{' '}
              {ungroupedItems.map((i) => i.name).slice(0, 5).join(', ')}
              {ungroupedItems.length > 5 ? '…' : ''}
            </p>
          )}
        </div>

      {plans.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((p) => (
            <div key={p.id} className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
              <p className="font-bold text-amber-950">{p.name}</p>
              <p className="text-sm text-stone-500">₹{Number(p.priceMonthly).toLocaleString('en-IN')}/month</p>
              {(p.rulesSummary ?? []).length > 0 && (
                <ul className="mt-2 space-y-0.5 text-xs text-stone-600">
                  {(p.rulesSummary ?? []).map((line) => (
                    <li key={line}>• {line}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {panel === 'plan' && (
        <form
          onSubmit={onSubmitPlan}
          className="space-y-4 rounded-2xl border border-amber-100 bg-white p-4 shadow-sm"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-stone-600">Plan name</span>
              <input
                required
                placeholder="Office Full Day Pass"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                value={planForm.name}
                onChange={(e) => setPlanForm((f) => ({ ...f, name: e.target.value }))}
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-stone-600">Monthly price (₹)</span>
              <input
                required
                type="number"
                min={0}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                value={planForm.priceMonthly}
                onChange={(e) => setPlanForm((f) => ({ ...f, priceMonthly: Number(e.target.value) }))}
              />
            </label>
          </div>

          <div>
            <p className="text-sm font-semibold text-stone-700">Quick add rules</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {RULE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => addPreset(preset)}
                  className="rounded-lg border border-amber-200 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-50"
                >
                  + {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-stone-700">Daily allowances</p>
            {planForm.entitlements.map((rule, idx) => (
              <div key={idx} className="rounded-xl border border-stone-100 bg-amber-50/30 p-3">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <input
                    placeholder="Rule label (e.g. Breakfast — 1 plate)"
                    className="min-w-0 flex-1 rounded-lg border border-stone-200 px-2 py-1.5 text-sm font-medium"
                    value={rule.label}
                    onChange={(e) => updateRule(idx, { label: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPlanForm((f) => ({
                        ...f,
                        entitlements: f.entitlements.filter((_, i) => i !== idx),
                      }))
                    }
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block">
                    <span className="text-2xs text-stone-500">Rule type</span>
                    <select
                      className="mt-0.5 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
                      value={rule.pickMode}
                      onChange={(e) =>
                        updateRule(idx, { pickMode: e.target.value as PickMode, itemIds: [] })
                      }
                    >
                      <option value="ONE_FROM_GROUP">Breakfast plate — pick 1 from group</option>
                      <option value="ANY_IN_SLOT">Lunch/snack — any item in slot</option>
                      <option value="SPECIFIC_ITEMS">Specific items (tea, etc.)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-2xs text-stone-500">Qty per day</span>
                    <input
                      type="number"
                      min={1}
                      className="mt-0.5 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
                      value={rule.qtyPerDay}
                      onChange={(e) => updateRule(idx, { qtyPerDay: Number(e.target.value) })}
                    />
                  </label>

                  {rule.pickMode === 'ONE_FROM_GROUP' && (
                    <div className="sm:col-span-2 lg:col-span-4 space-y-2">
                      <label className="block">
                        <span className="text-2xs text-stone-500">Item group</span>
                        <select
                          className="mt-0.5 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
                          value={rule.passGroup}
                          onChange={(e) => updateRule(idx, { passGroup: e.target.value })}
                        >
                          <option value="">Select group…</option>
                          {groupOptions(idx, rule.passGroup).map((g) => (
                            <option key={g.code} value={g.code}>
                              {g.label} ({passGroups.find((x) => x.code === g.code)?.itemCount ?? 0} items)
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-2xs text-stone-500">Or new group code</span>
                        <input
                          placeholder="e.g. breakfast-plate"
                          className="mt-0.5 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs font-mono"
                          value={customGroupCode[idx] ?? ''}
                          onChange={(e) => {
                            const v = e.target.value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
                            setCustomGroupCode((m) => ({ ...m, [idx]: v }));
                            if (v) updateRule(idx, { passGroup: v });
                          }}
                        />
                      </label>
                      {rule.passGroup && (
                        <p className="text-2xs text-stone-500">
                          Items in group:{' '}
                          {itemsForGroup(rule.passGroup)
                            .map((i) => i.name)
                            .join(', ') || (
                            <span className="text-amber-800">
                              none yet — tag items on{' '}
                              <Link href="/cafe/menu" className="underline">
                                Menu
                              </Link>
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                  )}

                  {rule.pickMode === 'ANY_IN_SLOT' && (
                    <>
                      <label className="block">
                        <span className="text-2xs text-stone-500">Meal slot</span>
                        <select
                          className="mt-0.5 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
                          value={rule.mealSlot}
                          onChange={(e) => updateRule(idx, { mealSlot: e.target.value })}
                        >
                          {MEAL_SLOTS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-2xs text-stone-500">Meal size</span>
                        <select
                          className="mt-0.5 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
                          value={rule.mealSize}
                          onChange={(e) =>
                            updateRule(idx, { mealSize: e.target.value as EntitlementRow['mealSize'] })
                          }
                        >
                          <option value="">Any size</option>
                          <option value="MINI">Mini meal only</option>
                          <option value="FULL">Full meal only</option>
                        </select>
                      </label>
                    </>
                  )}

                  {rule.pickMode === 'SPECIFIC_ITEMS' && (
                    <div className="sm:col-span-2 lg:col-span-4">
                      <span className="text-2xs text-stone-500">Select items</span>
                      <div className="mt-1 flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                        {allMenuItems.map((item) => {
                          const on = rule.itemIds.includes(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                updateRule(idx, {
                                  itemIds: on
                                    ? rule.itemIds.filter((id) => id !== item.id)
                                    : [...rule.itemIds, item.id],
                                })
                              }
                              className={`rounded-md px-2 py-1 text-2xs ${
                                on ? 'bg-amber-700 text-white' : 'border border-stone-200 text-stone-600'
                              }`}
                            >
                              {item.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setPlanForm((f) => ({ ...f, entitlements: [...f.entitlements, emptyRule()] }))
              }
              className="text-xs font-semibold text-amber-800 hover:underline"
            >
              + Add custom rule
            </button>
          </div>

          <button
            type="submit"
            disabled={createPlan.isPending}
            className="w-full rounded-xl bg-amber-700 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {createPlan.isPending ? 'Creating…' : 'Create plan'}
          </button>
        </form>
      )}

      {panel === 'assign' && (
        <form
          onSubmit={onSubmitAssign}
          className="grid gap-3 rounded-2xl border border-amber-100 bg-white p-4 shadow-sm sm:grid-cols-2"
        >
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-stone-600">Plan</span>
            <select
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.planId}
              onChange={(e) => setForm((f) => ({ ...f, planId: e.target.value }))}
            >
              <option value="">Select plan…</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — ₹{Number(p.priceMonthly)}/mo
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600">Customer name</span>
            <input
              required
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.customerName}
              onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600">Mobile</span>
            <input
              required
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.mobile}
              onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600">Company</span>
            <input
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.companyName}
              onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-stone-600">Pass validity period</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {EXPIRY_PRESETS.map((p) => (
                <button
                  key={p.days}
                  type="button"
                  onClick={() => applyExpiryPreset(p.days)}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600">Valid from</span>
            <input
              type="date"
              required
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.validFrom}
              onChange={(e) => setForm((f) => ({ ...f, validFrom: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-stone-600">Expires on</span>
            <input
              type="date"
              required
              min={form.validFrom}
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              value={form.validTo}
              onChange={(e) => setForm((f) => ({ ...f, validTo: e.target.value }))}
            />
          </label>
          <button
            type="submit"
            disabled={assign.isPending}
            className="sm:col-span-2 rounded-xl bg-amber-700 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {assign.isPending ? 'Assigning…' : 'Assign pass'}
          </button>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-50 bg-amber-50/50 px-4 py-2">
          <p className="text-sm font-semibold text-stone-700">Assigned passes</p>
          <label className="flex items-center gap-2 text-xs text-stone-600">
            <input
              type="checkbox"
              checked={showExpired}
              onChange={(e) => setShowExpired(e.target.checked)}
              className="rounded"
            />
            Show expired / inactive
          </label>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-amber-50 text-left text-xs uppercase text-stone-500">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {passes.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-stone-400">
                  No passes — use Assign pass to add one with expiry date
                </td>
              </tr>
            ) : (
              passes.map((p) => (
                <Fragment key={p.id}>
                  <tr className="border-t border-stone-100">
                    <td className="px-4 py-3">
                      <p className="font-medium">{p.customer?.name}</p>
                      <p className="text-xs text-stone-500">{p.customer?.mobile}</p>
                    </td>
                    <td className="px-4 py-3">{p.plan?.name}</td>
                    <td className="px-4 py-3">
                      <p className="text-xs text-stone-600">
                        {formatDisplayDate(p.validFrom)} → {formatDisplayDate(p.validTo)}
                      </p>
                    </td>
                    <td className="px-4 py-3">{statusBadge(p)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setExtendId(extendId === p.id ? null : p.id);
                            setExtendTo(p.validTo?.slice(0, 10) ?? addDays(istToday(), 30));
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50"
                        >
                          <CalendarClock size={12} /> Extend
                        </button>
                        <button
                          type="button"
                          onClick={() => otpMut.mutate(p.id)}
                          disabled={otpMut.isPending || p.status === 'EXPIRED' || p.status === 'INACTIVE'}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-40"
                        >
                          <KeyRound size={12} /> OTP
                        </button>
                        {p.isActive !== false && p.status !== 'INACTIVE' && (
                          <button
                            type="button"
                            onClick={() => deactivatePass.mutate(p.id)}
                            className="rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                          >
                            Deactivate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  {extendId === p.id && (
                    <tr className="border-t border-amber-100 bg-amber-50/40">
                      <td colSpan={5} className="px-4 py-3">
                        <p className="mb-2 text-xs font-semibold text-stone-600">Extend pass expiry</p>
                        <div className="flex flex-wrap items-end gap-2">
                          {EXPIRY_PRESETS.map((preset) => (
                            <button
                              key={preset.days}
                              type="button"
                              onClick={() => setExtendTo(addDays(istToday(), preset.days))}
                              className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-2xs font-semibold text-amber-900"
                            >
                              +{preset.label}
                            </button>
                          ))}
                          <input
                            type="date"
                            value={extendTo.slice(0, 10)}
                            min={istToday()}
                            onChange={(e) => setExtendTo(e.target.value)}
                            className="rounded-lg border border-stone-200 px-2 py-1.5 text-sm"
                          />
                          <button
                            type="button"
                            disabled={extendPass.isPending}
                            onClick={() => extendPass.mutate({ id: p.id, validTo: extendTo.slice(0, 10) })}
                            className="rounded-lg bg-amber-700 px-4 py-1.5 text-xs font-bold text-white"
                          >
                            Save expiry
                          </button>
                          <button
                            type="button"
                            onClick={() => setExtendId(null)}
                            className="text-xs text-stone-500"
                          >
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
