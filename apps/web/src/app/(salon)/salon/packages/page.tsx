'use client';

import Link from 'next/link';
import { FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ShoppingBag, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';
import { formatInr } from '@/lib/utils';
import {
  SalonCard,
  SalonFieldLabel,
  SalonPageHeader,
  SalonTouchButton,
  SalonTouchInput,
  SalonTouchSelect,
} from '@/components/salon/salon-ui';
import { BillingPaymentChips } from '@/components/salon/billing-service-cards';

type PackageItem = { serviceId: string; qty: number };

type PackageForm = {
  name: string;
  description: string;
  price: number;
  validityDays: number;
  gstRateId: string;
  sacId: string;
  items: PackageItem[];
};

const emptyPkg: PackageForm = {
  name: '',
  description: '',
  price: 3999,
  validityDays: 90,
  gstRateId: '',
  sacId: '',
  items: [{ serviceId: '', qty: 1 }],
};

function todayIso() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export default function SalonPackagesPage() {
  const qc = useQueryClient();
  const [showPkgForm, setShowPkgForm] = useState(false);
  const [editPkgId, setEditPkgId] = useState<string | null>(null);
  const [pkgForm, setPkgForm] = useState<PackageForm>(emptyPkg);
  const [sellPkgId, setSellPkgId] = useState<string | null>(null);
  const [sellClientId, setSellClientId] = useState('');
  const [sellPay, setSellPay] = useState('UPI');
  const [showMemForm, setShowMemForm] = useState(false);
  const [memForm, setMemForm] = useState({
    clientId: '',
    packageId: '',
    name: 'Prepaid Wallet',
    startDate: todayIso(),
    endDate: '',
    balanceSessions: 0,
    prepaidBalance: 5000,
  });

  const { data: packages, isLoading: loadingPkgs } = useQuery({
    queryKey: ['salon-packages'],
    queryFn: salonApi.packages,
  });
  const { data: memberships } = useQuery({
    queryKey: ['salon-memberships'],
    queryFn: salonApi.memberships,
  });
  const { data: services } = useQuery({
    queryKey: ['salon-services'],
    queryFn: salonApi.services,
  });
  const { data: clients } = useQuery({
    queryKey: ['salon-clients'],
    queryFn: () => salonApi.clients(),
  });
  const { data: gst } = useQuery({
    queryKey: ['salon-gst'],
    queryFn: salonApi.gstRates,
  });
  const { data: sac } = useQuery({
    queryKey: ['salon-sac'],
    queryFn: salonApi.sacCodes,
  });

  const serviceList = services?.services ?? [];
  const serviceMap = useMemo(
    () => Object.fromEntries(serviceList.map((s) => [String(s.id), String(s.name)])),
    [serviceList],
  );
  const defaultGstSac = useMemo(() => {
    const gst18 = (gst?.data ?? []).find((g) => g.code === 'GST18');
    const sacBeauty = (sac?.data ?? []).find((s) => s.code === '999723');
    return { gstRateId: gst18?.id ?? '', sacId: sacBeauty?.id ?? '' };
  }, [gst, sac]);

  const savePkg = useMutation({
    mutationFn: () => {
      const items = pkgForm.items.filter((i) => i.serviceId && i.qty > 0);
      if (!items.length) throw new Error('Add at least one service to the package');
      const body = {
        name: pkgForm.name,
        description: pkgForm.description || undefined,
        price: Number(pkgForm.price),
        validityDays: Number(pkgForm.validityDays),
        gstRateId: pkgForm.gstRateId,
        sacId: pkgForm.sacId || undefined,
        items,
      };
      return editPkgId
        ? salonApi.updatePackage(editPkgId, body)
        : salonApi.createPackage(body);
    },
    onSuccess: () => {
      toast.success(editPkgId ? 'Package updated' : 'Package created');
      qc.invalidateQueries({ queryKey: ['salon-packages'] });
      setShowPkgForm(false);
      setEditPkgId(null);
      setPkgForm(emptyPkg);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const sellPkg = useMutation({
    mutationFn: () => {
      if (!sellPkgId || !sellClientId) throw new Error('Select client');
      return salonApi.sellPackage(sellPkgId, {
        clientId: sellClientId,
        paymentMethod: sellPay,
      });
    },
    onSuccess: () => {
      toast.success('Package sold — membership + invoice created');
      qc.invalidateQueries({ queryKey: ['salon-memberships'] });
      qc.invalidateQueries({ queryKey: ['salon-invoices'] });
      setSellPkgId(null);
      setSellClientId('');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const addMembership = useMutation({
    mutationFn: () =>
      salonApi.createMembership({
        clientId: memForm.clientId,
        packageId: memForm.packageId || undefined,
        name: memForm.name,
        startDate: memForm.startDate,
        endDate: memForm.endDate || undefined,
        balanceSessions: Number(memForm.balanceSessions),
        prepaidBalance: Number(memForm.prepaidBalance),
      }),
    onSuccess: () => {
      toast.success('Membership added');
      qc.invalidateQueries({ queryKey: ['salon-memberships'] });
      setShowMemForm(false);
      setMemForm({
        clientId: '',
        packageId: '',
        name: 'Prepaid Wallet',
        startDate: todayIso(),
        endDate: '',
        balanceSessions: 0,
        prepaidBalance: 5000,
      });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  function openAddPkg() {
    setEditPkgId(null);
    setPkgForm({
      ...emptyPkg,
      items: [{ serviceId: String((serviceList[0] as { id?: string })?.id ?? ''), qty: 2 }],
      ...defaultGstSac,
    });
    setShowPkgForm(true);
  }

  function openEditPkg(p: Record<string, unknown>) {
    const items = (p.items as PackageItem[] | undefined) ?? [];
    setEditPkgId(String(p.id));
    setPkgForm({
      name: String(p.name),
      description: String(p.description ?? ''),
      price: Number(p.price),
      validityDays: Number(p.validityDays ?? 90),
      gstRateId: String((p.gstRate as { id?: string })?.id ?? ''),
      sacId: String((p.sac as { id?: string })?.id ?? ''),
      items: items.length ? items : [{ serviceId: '', qty: 1 }],
    });
    setShowPkgForm(true);
  }

  function renderItems(items: PackageItem[] | unknown) {
    const rows = (items as PackageItem[]) ?? [];
    if (!rows.length) return null;
    return (
      <ul className="mt-2 space-y-0.5 text-xs text-[#5C6B63]">
        {rows.map((it, i) => (
          <li key={`${it.serviceId}-${i}`}>
            {it.qty}× {serviceMap[it.serviceId] ?? 'Service'}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-8">
      <SalonPageHeader
        eyebrow="Prepaid & memberships"
        title="Packages & memberships"
        subtitle="Create combo packs, sell to clients, manage wallets & session balances"
        action={
          <div className="flex flex-wrap gap-2">
            <SalonTouchButton type="button" variant="secondary" className="!w-auto" onClick={openAddPkg}>
              <Plus size={16} className="mr-1.5 inline" />
              Add package
            </SalonTouchButton>
            <SalonTouchButton
              type="button"
              variant="accent"
              className="!w-auto"
              onClick={() => setShowMemForm((v) => !v)}
            >
              <Wallet size={16} className="mr-1.5 inline" />
              Add membership
            </SalonTouchButton>
          </div>
        }
      />

      {showPkgForm && (
        <SalonCard>
          <h2 className="mb-4 font-semibold text-[#1F4D3A]">
            {editPkgId ? 'Edit package' : 'New package'}
          </h2>
          <form
            className="grid gap-3 md:grid-cols-2"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (!pkgForm.name || !pkgForm.gstRateId) {
                toast.error('Name and GST required');
                return;
              }
              savePkg.mutate();
            }}
          >
            <SalonTouchInput
              placeholder="Package name"
              value={pkgForm.name}
              onChange={(e) => setPkgForm({ ...pkgForm, name: e.target.value })}
              required
            />
            <SalonTouchInput
              type="number"
              placeholder="Price ₹"
              value={pkgForm.price}
              onChange={(e) => setPkgForm({ ...pkgForm, price: Number(e.target.value) })}
            />
            <textarea
              placeholder="Description — e.g. 2 facials + 2 cuts, valid 90 days"
              className="md:col-span-2 rounded-xl border border-[#1F4D3A]/15 px-3 py-2.5 text-sm"
              rows={2}
              value={pkgForm.description}
              onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })}
            />
            <label className="text-xs text-[#5C6B63]">
              Validity (days)
              <SalonTouchInput
                type="number"
                value={pkgForm.validityDays}
                onChange={(e) =>
                  setPkgForm({ ...pkgForm, validityDays: Number(e.target.value) })
                }
              />
            </label>
            <label className="text-xs text-[#5C6B63]">
              GST rate
              <SalonTouchSelect
                value={pkgForm.gstRateId}
                onChange={(e) => setPkgForm({ ...pkgForm, gstRateId: e.target.value })}
                required
              >
                <option value="">Select GST</option>
                {(gst?.data ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.code} · {String(g.percentage)}%
                  </option>
                ))}
              </SalonTouchSelect>
            </label>

            <div className="md:col-span-2">
              <SalonFieldLabel>Services included in package</SalonFieldLabel>
              <div className="mt-2 space-y-2">
                {pkgForm.items.map((item, idx) => (
                  <div key={idx} className="flex flex-wrap gap-2">
                    <SalonTouchSelect
                      className="min-w-[180px] flex-1"
                      value={item.serviceId}
                      onChange={(e) => {
                        const items = [...pkgForm.items];
                        items[idx] = { ...items[idx], serviceId: e.target.value };
                        setPkgForm({ ...pkgForm, items });
                      }}
                    >
                      <option value="">Select service</option>
                      {serviceList.map((s) => (
                        <option key={String(s.id)} value={String(s.id)}>
                          {String(s.name)}
                        </option>
                      ))}
                    </SalonTouchSelect>
                    <SalonTouchInput
                      type="number"
                      className="!w-24"
                      min={1}
                      value={item.qty}
                      onChange={(e) => {
                        const items = [...pkgForm.items];
                        items[idx] = { ...items[idx], qty: Number(e.target.value) };
                        setPkgForm({ ...pkgForm, items });
                      }}
                    />
                    {pkgForm.items.length > 1 && (
                      <button
                        type="button"
                        className="rounded-lg px-2 text-xs text-red-700"
                        onClick={() =>
                          setPkgForm({
                            ...pkgForm,
                            items: pkgForm.items.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  className="text-xs font-medium text-[#1F4D3A] underline"
                  onClick={() =>
                    setPkgForm({
                      ...pkgForm,
                      items: [
                        ...pkgForm.items,
                        {
                          serviceId: String((serviceList[0] as { id?: string })?.id ?? ''),
                          qty: 1,
                        },
                      ],
                    })
                  }
                >
                  + Add another service
                </button>
              </div>
            </div>

            <div className="md:col-span-2 flex gap-2">
              <SalonTouchButton type="submit" disabled={savePkg.isPending}>
                {savePkg.isPending ? 'Saving…' : editPkgId ? 'Update package' : 'Create package'}
              </SalonTouchButton>
              <SalonTouchButton
                type="button"
                variant="ghost"
                onClick={() => {
                  setShowPkgForm(false);
                  setEditPkgId(null);
                  setPkgForm(emptyPkg);
                }}
              >
                Cancel
              </SalonTouchButton>
            </div>
          </form>
        </SalonCard>
      )}

      {showMemForm && (
        <SalonCard>
          <h2 className="mb-4 font-semibold text-[#1F4D3A]">Add membership / wallet</h2>
          <form
            className="grid gap-3 md:grid-cols-2"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (!memForm.clientId || !memForm.name) {
                toast.error('Client and name required');
                return;
              }
              addMembership.mutate();
            }}
          >
            <label className="text-xs text-[#5C6B63]">
              Client
              <SalonTouchSelect
                value={memForm.clientId}
                onChange={(e) => setMemForm({ ...memForm, clientId: e.target.value })}
                required
              >
                <option value="">Select client</option>
                {(clients?.clients ?? []).map((c) => (
                  <option key={String(c.id)} value={String(c.id)}>
                    {String(c.name)} · {String(c.mobile)}
                  </option>
                ))}
              </SalonTouchSelect>
            </label>
            <label className="text-xs text-[#5C6B63]">
              Link to package (optional)
              <SalonTouchSelect
                value={memForm.packageId}
                onChange={(e) => setMemForm({ ...memForm, packageId: e.target.value })}
              >
                <option value="">Wallet only</option>
                {(packages?.packages ?? []).map((p) => (
                  <option key={String(p.id)} value={String(p.id)}>
                    {String(p.name)}
                  </option>
                ))}
              </SalonTouchSelect>
            </label>
            <SalonTouchInput
              placeholder="Membership name"
              value={memForm.name}
              onChange={(e) => setMemForm({ ...memForm, name: e.target.value })}
            />
            <label className="text-xs text-[#5C6B63]">
              Prepaid balance ₹
              <SalonTouchInput
                type="number"
                value={memForm.prepaidBalance}
                onChange={(e) =>
                  setMemForm({ ...memForm, prepaidBalance: Number(e.target.value) })
                }
              />
            </label>
            <label className="text-xs text-[#5C6B63]">
              Session balance
              <SalonTouchInput
                type="number"
                value={memForm.balanceSessions}
                onChange={(e) =>
                  setMemForm({ ...memForm, balanceSessions: Number(e.target.value) })
                }
              />
            </label>
            <label className="text-xs text-[#5C6B63]">
              Start date
              <SalonTouchInput
                type="date"
                value={memForm.startDate}
                onChange={(e) => setMemForm({ ...memForm, startDate: e.target.value })}
              />
            </label>
            <div className="md:col-span-2 flex gap-2">
              <SalonTouchButton type="submit" disabled={addMembership.isPending}>
                {addMembership.isPending ? 'Saving…' : 'Save membership'}
              </SalonTouchButton>
              <SalonTouchButton type="button" variant="ghost" onClick={() => setShowMemForm(false)}>
                Cancel
              </SalonTouchButton>
            </div>
          </form>
        </SalonCard>
      )}

      {sellPkgId && (
        <SalonCard>
          <h2 className="mb-3 font-semibold text-[#1F4D3A]">Sell package to client</h2>
          <p className="mb-3 text-sm text-[#5C6B63]">
            Creates membership + GST invoice for{' '}
            <strong>
              {String(
                (packages?.packages ?? []).find((p) => String(p.id) === sellPkgId)?.name ?? '',
              )}
            </strong>
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-xs text-[#5C6B63]">
              Client
              <SalonTouchSelect
                value={sellClientId}
                onChange={(e) => setSellClientId(e.target.value)}
              >
                <option value="">Select client</option>
                {(clients?.clients ?? []).map((c) => (
                  <option key={String(c.id)} value={String(c.id)}>
                    {String(c.name)} · {String(c.mobile)}
                  </option>
                ))}
              </SalonTouchSelect>
            </label>
            <div>
              <SalonFieldLabel>Payment</SalonFieldLabel>
              <BillingPaymentChips value={sellPay} onChange={setSellPay} />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <SalonTouchButton
              type="button"
              disabled={!sellClientId || sellPkg.isPending}
              onClick={() => sellPkg.mutate()}
            >
              <ShoppingBag size={16} className="mr-1.5 inline" />
              {sellPkg.isPending ? 'Selling…' : 'Confirm sell'}
            </SalonTouchButton>
            <SalonTouchButton type="button" variant="ghost" onClick={() => setSellPkgId(null)}>
              Cancel
            </SalonTouchButton>
          </div>
        </SalonCard>
      )}

      <section>
        <h2 className="font-[family-name:var(--font-display)] text-xl text-[#1F4D3A]">
          Package catalog
        </h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {(packages?.packages ?? []).map((p) => (
            <div
              key={String(p.id)}
              className="rounded-2xl border border-[#1F4D3A]/10 bg-white/80 p-5"
            >
              <p className="font-medium text-lg">{String(p.name)}</p>
              <p className="mt-1 text-sm text-[#5C6B63]">{String(p.description ?? '')}</p>
              {renderItems(p.items)}
              <p className="mt-3 font-[family-name:var(--font-display)] text-2xl text-[#1F4D3A]">
                {formatInr(Number(p.price))}
              </p>
              <p className="text-xs text-[#8B6B4A]">Valid {String(p.validityDays)} days</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-lg bg-[#1F4D3A] px-3 py-1.5 text-xs font-medium text-white"
                  onClick={() => {
                    setSellPkgId(String(p.id));
                    setSellClientId('');
                  }}
                >
                  Sell to client
                </button>
                <button
                  type="button"
                  className="rounded-lg bg-[#1F4D3A]/10 px-3 py-1.5 text-xs font-medium text-[#1F4D3A]"
                  onClick={() => openEditPkg(p as Record<string, unknown>)}
                >
                  Edit
                </button>
              </div>
            </div>
          ))}
          {loadingPkgs && <p className="text-sm text-[#5C6B63]">Loading…</p>}
          {!loadingPkgs && !(packages?.packages ?? []).length && (
            <SalonCard className="md:col-span-2 text-center">
              <p className="text-sm text-[#5C6B63]">No packages yet</p>
              <SalonTouchButton type="button" className="mt-3 !w-auto mx-auto" onClick={openAddPkg}>
                Create your first package
              </SalonTouchButton>
            </SalonCard>
          )}
        </div>
      </section>

      <section>
        <h2 className="font-[family-name:var(--font-display)] text-xl text-[#1F4D3A]">
          Active memberships
        </h2>
        <div className="mt-3 overflow-hidden rounded-2xl border border-[#1F4D3A]/10 bg-white/80">
          {(memberships?.memberships ?? []).map((m) => (
            <div
              key={String(m.id)}
              className="flex flex-wrap justify-between gap-2 border-b border-[#1F4D3A]/8 px-4 py-3 last:border-0"
            >
              <div>
                <p className="font-medium">{String(m.name)}</p>
                <p className="text-sm text-[#5C6B63]">
                  {(m.client as { name?: string })?.name} · {String(m.status)}
                  {(m.package as { name?: string })?.name
                    ? ` · ${(m.package as { name?: string }).name}`
                    : ''}
                </p>
              </div>
              <div className="text-right text-sm">
                {Number(m.balanceSessions) > 0 && (
                  <p>{String(m.balanceSessions)} sessions left</p>
                )}
                {Number(m.prepaidBalance) > 0 && (
                  <p className="font-semibold text-[#1F4D3A]">
                    {formatInr(Number(m.prepaidBalance))} wallet
                  </p>
                )}
              </div>
            </div>
          ))}
          {!(memberships?.memberships ?? []).length && (
            <p className="px-4 py-6 text-sm text-[#5C6B63]">
              No memberships — sell a package or add a wallet above
            </p>
          )}
        </div>
      </section>

      <SalonCard className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-[#1F4D3A]">Therapist & payroll</p>
          <p className="text-sm text-[#5C6B63]">
            Staff HRM, commission, tips, salary & payroll runs
          </p>
        </div>
        <Link
          href="/salon/team"
          className="rounded-xl bg-[#1F4D3A]/10 px-4 py-2 text-sm font-medium text-[#1F4D3A]"
        >
          Manage therapists →
        </Link>
      </SalonCard>
    </div>
  );
}
