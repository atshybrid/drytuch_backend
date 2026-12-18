'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Plus, Trash2, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  resolvePrimaryLegalEntityId,
  warehousesForPoDelivery,
} from '@/features/manufacturing/purchase-orders/po-form-calculations';
import {
  MfgBtn,
  MfgCard,
  MfgDocumentChain,
  MfgField,
  MfgGuidedPanel,
  MfgInput,
  MfgPageHeader,
  MfgSelect,
  MfgStatusChip,
  MfgEmpty,
  MfgResponsiveTable,
  MfgSectionHeader,
} from '@/components/manufacturing/manufacturing-ui';

type PoLine = {
  tenantProductVariantId: string;
  productName: string;
  quantityOrdered: number;
  rate: number;
  cansOrdered?: number | null;
  estKgPerCan?: number | null;
};

type PurchaseOrder = {
  id: string;
  poNo: string;
  status: string;
  poCategory?: string;
  supplierName?: string;
  warehouseId: string;
  totalAmount?: number;
  orderDate?: string;
  lines?: PoLine[];
};

type RawProduct = {
  id: string;
  name: string;
  productKind: string;
  defaultVariantId: string | null;
  buyPrice: number | null;
  primaryUom: string | null;
  honeyVariety: string | null;
};

type DraftLine = {
  key: string;
  variantId: string;
  productName: string;
  cansOrdered: string;
  estKgPerCan: string;
  quantity: string;
  rate: string;
};

const PO_CATEGORIES = [
  { id: 'HONEY_PROCUREMENT', label: 'Raw honey (farmer / vendor)' },
  { id: 'PACKAGING', label: 'Packaging (bottle, cap, label)' },
] as const;

function newLine(): DraftLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    variantId: '',
    productName: '',
    cansOrdered: '',
    estKgPerCan: '',
    quantity: '',
    rate: '',
  };
}

function isHoneyRaw(p: RawProduct) {
  if (p.productKind !== 'RAW_MATERIAL') return false;
  if (p.honeyVariety) return true;
  if (p.primaryUom?.toUpperCase() === 'KG') return true;
  return /honey/i.test(p.name);
}

function isPackagingRaw(p: RawProduct) {
  return p.productKind === 'RAW_MATERIAL' && !isHoneyRaw(p);
}

function productsForPoCategory(products: RawProduct[], poCategory: string) {
  const withVariant = products.filter((p) => p.defaultVariantId);
  if (poCategory === 'HONEY_PROCUREMENT') {
    return withVariant.filter(isHoneyRaw);
  }
  return withVariant.filter(isPackagingRaw);
}

function lineQty(line: DraftLine, isHoney: boolean) {
  if (isHoney) {
    const cans = Number(line.cansOrdered);
    const kg = Number(line.estKgPerCan);
    if (cans > 0 && kg > 0) return cans * kg;
    return 0;
  }
  return Number(line.quantity) || 0;
}

function lineTotal(line: DraftLine, isHoney: boolean) {
  const qty = lineQty(line, isHoney);
  const rate = Number(line.rate) || 0;
  return qty * rate;
}

function formatMoney(n: number) {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function poCategoryLabel(cat?: string) {
  if (cat === 'HONEY_PROCUREMENT') return 'Raw honey';
  if (cat === 'PACKAGING') return 'Packaging';
  return cat?.replace(/_/g, ' ') ?? '—';
}

export default function ManufacturingPurchaseOrdersPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    poCategory: 'HONEY_PROCUREMENT',
    supplierId: '',
    warehouseId: '',
    orderDate: new Date().toISOString().slice(0, 10),
    advanceAmount: '',
  });
  const [lines, setLines] = useState<DraftLine[]>([newLine()]);

  const poQ = useQuery({ queryKey: ['mfg-po'], queryFn: manufacturingApi.purchaseOrders });
  const vendorsQ = useQuery({ queryKey: ['mfg-vendors'], queryFn: manufacturingApi.vendors });
  const whQ = useQuery({ queryKey: ['mfg-warehouses'], queryFn: manufacturingApi.warehouses });
  const entitiesQ = useQuery({ queryKey: ['mfg-org-entities'], queryFn: manufacturingApi.orgLegalEntities });
  const settingsQ = useQuery({ queryKey: ['mfg-settings'], queryFn: manufacturingApi.settings });
  const rawQ = useQuery({
    queryKey: ['mfg-products-raw'],
    queryFn: () => manufacturingApi.products({ kind: 'RAW_MATERIAL' }),
  });

  const orders = ((poQ.data?.purchaseOrders ?? []) as PurchaseOrder[]).filter(
    (o) => o.poCategory !== 'INTER_COMPANY',
  );
  const vendors = vendorsQ.data?.vendors ?? [];
  const allWarehouses = whQ.data?.warehouses ?? [];
  const primaryLegalEntityId = useMemo(() => {
    const entities = entitiesQ.data?.legalEntities ?? [];
    const settingsEntityId =
      (settingsQ.data as { settings?: { legalEntityId?: string | null } })?.settings
        ?.legalEntityId ?? null;
    return resolvePrimaryLegalEntityId(entities, settingsEntityId);
  }, [entitiesQ.data, settingsQ.data]);
  const warehouses = useMemo(
    () =>
      warehousesForPoDelivery(
        allWarehouses,
        form.poCategory as 'HONEY_PROCUREMENT' | 'PACKAGING',
        primaryLegalEntityId,
      ),
    [allWarehouses, form.poCategory, primaryLegalEntityId],
  );
  const allRawProducts = (rawQ.data?.products ?? []) as RawProduct[];
  const isHoneyPo = form.poCategory === 'HONEY_PROCUREMENT';

  const eligibleProducts = useMemo(
    () => productsForPoCategory(allRawProducts, form.poCategory),
    [allRawProducts, form.poCategory],
  );

  const grandTotal = useMemo(
    () => lines.reduce((sum, line) => sum + lineTotal(line, isHoneyPo), 0),
    [lines, isHoneyPo],
  );

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['mfg-po'] });
    qc.invalidateQueries({ queryKey: ['mfg-dashboard'] });
  };

  const resetForm = () => {
    setForm({
      poCategory: 'HONEY_PROCUREMENT',
      supplierId: '',
      warehouseId: '',
      orderDate: new Date().toISOString().slice(0, 10),
      advanceAmount: '',
    });
    setLines([newLine()]);
  };

  const onPoCategoryChange = (poCategory: string) => {
    setForm((f) => {
      const nextWarehouses = warehousesForPoDelivery(
        allWarehouses,
        poCategory as 'HONEY_PROCUREMENT' | 'PACKAGING',
        primaryLegalEntityId,
      );
      const warehouseStillValid = nextWarehouses.some((w) => w.id === f.warehouseId);
      return {
        ...f,
        poCategory,
        warehouseId: warehouseStillValid ? f.warehouseId : '',
      };
    });
    setLines([newLine()]);
  };

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const onProductPick = (key: string, variantId: string) => {
    const p = eligibleProducts.find((r) => r.defaultVariantId === variantId);
    updateLine(key, {
      variantId,
      productName: p?.name ?? '',
      rate: p?.buyPrice != null ? String(p.buyPrice) : '',
      estKgPerCan: isHoneyPo && p?.primaryUom === 'KG' ? '25' : '',
    });
  };

  const addLine = () => setLines((prev) => [...prev, newLine()]);

  const removeLine = (key: string) => {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.key !== key)));
  };

  const isLineValid = (line: DraftLine) => {
    if (!line.variantId || !line.rate) return false;
    if (isHoneyPo) return Boolean(line.cansOrdered && line.estKgPerCan);
    return Boolean(line.quantity);
  };

  const canSave =
    form.warehouseId &&
    lines.length > 0 &&
    lines.every(isLineValid);

  const create = useMutation({
    mutationFn: () =>
      manufacturingApi.createPurchaseOrder({
        poCategory: form.poCategory,
        supplierId: form.supplierId || undefined,
        warehouseId: form.warehouseId,
        orderDate: form.orderDate,
        advanceAmount: form.advanceAmount ? Number(form.advanceAmount) : undefined,
        lines: lines.map((line) => {
          const qty = lineQty(line, isHoneyPo);
          return {
            tenantProductVariantId: line.variantId,
            productName: line.productName,
            quantity: qty,
            rate: Number(line.rate),
            rateUom: isHoneyPo ? 'KG' : 'PCS',
            cansOrdered: isHoneyPo && line.cansOrdered ? Number(line.cansOrdered) : undefined,
            estKgPerCan: isHoneyPo && line.estKgPerCan ? Number(line.estKgPerCan) : undefined,
          };
        }),
      }),
    onSuccess: () => {
      toast.success('PO created — submit for approval then receive');
      setShowForm(false);
      resetForm();
      invalidate();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const submitPo = useMutation({
    mutationFn: (id: string) => manufacturingApi.submitPurchaseOrder(id),
    onSuccess: () => { toast.success('Submitted for L1 approval'); invalidate(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const approveL1 = useMutation({
    mutationFn: (id: string) => manufacturingApi.approvePurchaseOrderL1(id),
    onSuccess: () => { toast.success('L1 approved — awaiting L2'); invalidate(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const approveL2 = useMutation({
    mutationFn: (id: string) => manufacturingApi.approvePurchaseOrderL2(id),
    onSuccess: () => { toast.success('PO fully approved — ready for receiving'); invalidate(); },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Procurement"
        title="Purchase orders"
        subtitle="Step 2 of industrial flow: order from supplier → approve → receive with weighment"
        breadcrumb={[
          { label: 'Dashboard', href: '/manufacturing' },
          { label: 'Purchase orders' },
        ]}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/manufacturing/purchase-orders/new">
              <MfgBtn variant="secondary">
                <Plus size={16} /> New form (pilot)
              </MfgBtn>
            </Link>
            <MfgBtn onClick={() => { resetForm(); setShowForm(true); }}>
              <Plus size={16} /> Create PO
            </MfgBtn>
          </div>
        }
      />

      <MfgDocumentChain
        links={[
          { label: 'PO', active: true },
          { label: 'Receive', href: '/manufacturing/receiving' },
          { label: 'QC', href: '/manufacturing/quality' },
          { label: 'Can → tank', href: '/manufacturing/processing' },
        ]}
      />

      <MfgGuidedPanel
        step={2}
        title="How PO works"
        description="Vendor raw/packaging only. Child company FG requests are inter-company POs — use Trade → Child IC-PO dispatch (internal sale + plant dispatch), not Receive here."
      />

      {showForm ? (
        <div className="space-y-4">
          <MfgCard className="space-y-4">
            <MfgSectionHeader title="New purchase order" hint="Header details apply to all lines below" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MfgField label="PO type">
                <MfgSelect
                  value={form.poCategory}
                  onChange={(e) => onPoCategoryChange(e.target.value)}
                >
                  {PO_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </MfgSelect>
              </MfgField>
              <MfgField label="Supplier / farmer">
                <MfgSelect
                  value={form.supplierId}
                  onChange={(e) => setForm((f) => ({ ...f, supplierId: e.target.value }))}
                >
                  <option value="">Select vendor…</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.displayName}</option>
                  ))}
                </MfgSelect>
              </MfgField>
              <MfgField
                label="Deliver to warehouse"
                hint={
                  isHoneyPo
                    ? 'Raw honey PO — primary company factory godown only'
                    : 'Packaging PO — primary company factory / central depot only'
                }
              >
                <MfgSelect
                  value={form.warehouseId}
                  onChange={(e) => setForm((f) => ({ ...f, warehouseId: e.target.value }))}
                >
                  <option value="">Select…</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </MfgSelect>
              </MfgField>
              <MfgField label="Order date">
                <MfgInput
                  type="date"
                  value={form.orderDate}
                  onChange={(e) => setForm((f) => ({ ...f, orderDate: e.target.value }))}
                />
              </MfgField>
              <MfgField label="Advance payment (₹)">
                <MfgInput
                  type="number"
                  value={form.advanceAmount}
                  onChange={(e) => setForm((f) => ({ ...f, advanceAmount: e.target.value }))}
                  placeholder="Optional"
                />
              </MfgField>
            </div>
          </MfgCard>

          <MfgCard className="space-y-3">
            <MfgSectionHeader
              title={isHoneyPo ? 'Honey lines' : 'Packaging lines'}
              hint={
                isHoneyPo
                  ? 'Only raw honey items shown — add multiple varieties in one PO'
                  : 'Bottles, caps, labels — add multiple SKUs in one PO'
              }
              action={
                <MfgBtn size="sm" variant="secondary" onClick={addLine}>
                  <Plus size={14} /> Add line
                </MfgBtn>
              }
            />

            {eligibleProducts.length === 0 ? (
              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                No {isHoneyPo ? 'honey' : 'packaging'} products found. Add them under{' '}
                <Link href="/manufacturing/products" className="underline font-medium">Products</Link>.
              </p>
            ) : null}

            {isHoneyPo ? (
              <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                <strong>Line total</strong> = Cans × Kg per can × Rate per kg
                <span className="text-stone-600"> (e.g. 10 × 25 × ₹300 = ₹75,000)</span>
              </p>
            ) : null}

            <MfgResponsiveTable className="-mx-1">
              <table className="w-full min-w-[720px] text-sm border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-wide text-stone-500">
                    <th className="py-2 pr-2 font-semibold">#</th>
                    <th className="py-2 pr-2 font-semibold min-w-[200px]">Material</th>
                    {isHoneyPo ? (
                      <>
                        <th className="py-2 pr-2 font-semibold w-20">Cans</th>
                        <th className="py-2 pr-2 font-semibold w-24">Kg/can</th>
                        <th className="py-2 pr-2 font-semibold w-24">Total kg</th>
                        <th className="py-2 pr-2 font-semibold w-28">Rate/kg</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2 pr-2 font-semibold w-24">Qty</th>
                        <th className="py-2 pr-2 font-semibold w-28">Rate/unit</th>
                      </>
                    )}
                    <th className="py-2 pr-2 font-semibold w-28 text-right">Line total</th>
                    <th className="py-2 w-10" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line, idx) => {
                    const qty = lineQty(line, isHoneyPo);
                    const total = lineTotal(line, isHoneyPo);
                    return (
                      <tr key={line.key} className="border-b border-stone-100 align-top">
                        <td className="py-2 pr-2 text-stone-400">{idx + 1}</td>
                        <td className="py-2 pr-2">
                          <MfgSelect
                            className="w-full text-sm"
                            value={line.variantId}
                            onChange={(e) => onProductPick(line.key, e.target.value)}
                          >
                            <option value="">Select material…</option>
                            {eligibleProducts.map((p) => (
                              <option key={p.id} value={p.defaultVariantId!}>
                                {p.name}
                                {p.honeyVariety ? ` (${p.honeyVariety})` : ''}
                              </option>
                            ))}
                          </MfgSelect>
                        </td>
                        {isHoneyPo ? (
                          <>
                            <td className="py-2 pr-2">
                              <MfgInput
                                type="number"
                                className="w-full"
                                value={line.cansOrdered}
                                onChange={(e) => updateLine(line.key, { cansOrdered: e.target.value })}
                              />
                            </td>
                            <td className="py-2 pr-2">
                              <MfgInput
                                type="number"
                                className="w-full"
                                value={line.estKgPerCan}
                                onChange={(e) => updateLine(line.key, { estKgPerCan: e.target.value })}
                              />
                            </td>
                            <td className="py-2 pr-2 text-stone-600 tabular-nums">
                              {qty > 0 ? qty.toLocaleString('en-IN') : '—'}
                            </td>
                            <td className="py-2 pr-2">
                              <MfgInput
                                type="number"
                                className="w-full"
                                value={line.rate}
                                onChange={(e) => updateLine(line.key, { rate: e.target.value })}
                              />
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="py-2 pr-2">
                              <MfgInput
                                type="number"
                                className="w-full"
                                value={line.quantity}
                                onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                              />
                            </td>
                            <td className="py-2 pr-2">
                              <MfgInput
                                type="number"
                                className="w-full"
                                value={line.rate}
                                onChange={(e) => updateLine(line.key, { rate: e.target.value })}
                              />
                            </td>
                          </>
                        )}
                        <td className="py-2 pr-2 text-right font-medium text-emerald-800 tabular-nums">
                          {isHoneyPo && line.cansOrdered && line.estKgPerCan && line.rate ? (
                            <div>
                              <p>{formatMoney(total)}</p>
                              <p className="text-2xs text-stone-400 font-normal">
                                {line.cansOrdered}×{line.estKgPerCan}×{line.rate}
                              </p>
                            </div>
                          ) : total > 0 ? (
                            formatMoney(total)
                          ) : (
                            <span className="text-stone-400 text-xs">Enter cans, kg & rate</span>
                          )}
                        </td>
                        <td className="py-2">
                          <button
                            type="button"
                            className="p-1.5 rounded text-stone-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30"
                            onClick={() => removeLine(line.key)}
                            disabled={lines.length <= 1}
                            aria-label="Remove line"
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={isHoneyPo ? 6 : 4} className="py-3 text-right text-stone-500 font-medium">
                      PO total
                    </td>
                    <td className="py-3 text-right font-bold text-emerald-900 tabular-nums">
                      {formatMoney(grandTotal)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </MfgResponsiveTable>

            <div className="flex flex-wrap gap-2 pt-1">
              <MfgBtn onClick={() => create.mutate()} disabled={create.isPending || !canSave}>
                Save PO
              </MfgBtn>
              <MfgBtn variant="secondary" onClick={() => { setShowForm(false); resetForm(); }}>
                Cancel
              </MfgBtn>
            </div>
          </MfgCard>
        </div>
      ) : null}

      {orders.length === 0 && !poQ.isLoading ? (
        <MfgEmpty
          title="No purchase orders"
          description="Create a PO with one or more raw lines to start procure → receive → QC."
          action={<MfgBtn onClick={() => { resetForm(); setShowForm(true); }}>Create first PO</MfgBtn>}
        />
      ) : (
        <>
            <MfgCard padding="sm" className="p-0 overflow-hidden">
              <MfgResponsiveTable className="border-0 shadow-none rounded-none">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-left text-xs uppercase tracking-wide text-stone-500">
                    <th className="px-4 py-3 font-semibold">PO #</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">Supplier</th>
                    <th className="px-4 py-3 font-semibold">Lines</th>
                    <th className="px-4 py-3 font-semibold text-right">Total</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id} className="border-b border-stone-100 hover:bg-stone-50/60">
                      <td className="px-4 py-3 font-semibold text-stone-900">{o.poNo}</td>
                      <td className="px-4 py-3 text-stone-600">{poCategoryLabel(o.poCategory)}</td>
                      <td className="px-4 py-3 text-stone-600">{o.supplierName ?? '—'}</td>
                      <td className="px-4 py-3 text-stone-600 max-w-xs">
                        <ul className="space-y-0.5">
                          {(o.lines ?? []).map((l) => (
                            <li key={`${o.id}-${l.productName}`} className="truncate text-xs">
                              {l.productName}
                              {l.cansOrdered ? ` · ${l.cansOrdered} cans` : ''}
                              {' · '}
                              {l.quantityOrdered} @ {formatMoney(l.rate)}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {o.totalAmount != null ? formatMoney(o.totalAmount) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <MfgStatusChip status={o.status} />
                      </td>
                      <td className="px-4 py-3">
                        <PoActions
                          order={o}
                          submitPo={submitPo}
                          approveL1={approveL1}
                          approveL2={approveL2}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </MfgResponsiveTable>
            </MfgCard>
        </>
      )}
    </div>
  );
}

function PoActions({
  order,
  submitPo,
  approveL1,
  approveL2,
}: {
  order: PurchaseOrder;
  submitPo: { mutate: (id: string) => void; isPending: boolean };
  approveL1: { mutate: (id: string) => void; isPending: boolean };
  approveL2: { mutate: (id: string) => void; isPending: boolean };
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {order.status === 'DRAFT' ? (
        <MfgBtn size="sm" onClick={() => submitPo.mutate(order.id)} disabled={submitPo.isPending}>
          Submit
        </MfgBtn>
      ) : null}
      {order.status === 'PENDING_L1' ? (
        <MfgBtn size="sm" onClick={() => approveL1.mutate(order.id)} disabled={approveL1.isPending}>
          Approve L1
        </MfgBtn>
      ) : null}
      {order.status === 'PENDING_L2' ? (
        <MfgBtn size="sm" onClick={() => approveL2.mutate(order.id)} disabled={approveL2.isPending}>
          Approve L2
        </MfgBtn>
      ) : null}
      {order.status === 'APPROVED' && order.poCategory !== 'INTER_COMPANY' ? (
        <Link href={`/manufacturing/receiving?po=${order.id}`}>
          <MfgBtn size="sm">
            <Truck size={14} /> Receive
          </MfgBtn>
        </Link>
      ) : order.status === 'APPROVED' && order.poCategory === 'INTER_COMPANY' ? (
        <Link href="/manufacturing/trade/internal-orders">
          <MfgBtn size="sm" variant="secondary">IC dispatch</MfgBtn>
        </Link>
      ) : order.status === 'RECEIVED' ? (
        <span className="text-xs text-stone-500">Received</span>
      ) : null}
    </div>
  );
}
