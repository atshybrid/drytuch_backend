'use client';

import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Pencil, Plus, Trash2, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  MfgBtn,
  MfgCard,
  MfgEmpty,
  MfgInlineError,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgResponsiveTable,
} from '@/components/manufacturing/manufacturing-ui';
import { MfgSheet } from '@/components/manufacturing/mfg-sheet';

type WarehouseRow = {
  id: string;
  name: string;
  code: string;
  address?: string | null;
  gstin: string | null;
  effectiveGstin: string | null;
  effectiveState: string | null;
  effectiveStateCode: string | null;
  warehouseKind: string;
  isTransitHub: boolean;
  gstProfileComplete: boolean;
  registrationMode: 'SAME_REGISTRATION' | 'SEPARATE_REGISTRATION';
  legalEntityId?: string | null;
  businessUnit?: { id: string; name: string; code: string } | null;
  businessUnitId?: string;
  branch: { id?: string; name: string; code: string; state: string | null };
  branchId?: string;
  stockLines: number;
  totalQuantity: number;
  status?: string;
};

type LegalEntityRow = { id: string; legalName: string; gstin: string | null };

type BusinessUnitRow = { id: string; name: string; code: string };

type BranchRow = {
  id: string;
  name: string;
  code: string;
  businessUnitId: string;
  state?: string | null;
  stateCode?: string | null;
};

function warehouseOrgLabel(w: WarehouseRow) {
  if (w.businessUnit?.name) return w.businessUnit.name;
  if (w.branch?.name) return w.branch.name;
  return 'Company default';
}

const KIND_LABELS: Record<string, string> = {
  FACTORY: 'Factory',
  DEPOT: 'Depot',
  BRANCH_STORE: 'Branch store',
  TRANSIT: 'Transit hub',
};

const INDIAN_STATES: Array<{ code: string; name: string }> = [
  { code: '37', name: 'Andhra Pradesh' },
  { code: '36', name: 'Telangana' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '32', name: 'Kerala' },
  { code: '07', name: 'Delhi' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '19', name: 'West Bengal' },
  { code: '24', name: 'Gujarat' },
  { code: '06', name: 'Haryana' },
];

type FormState = {
  name: string;
  code: string;
  businessUnitId: string;
  branchId: string;
  legalEntityId: string;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  gstin: string;
  warehouseKind: string;
  isTransitHub: boolean;
};

const emptyForm = (): FormState => ({
  name: '',
  code: '',
  businessUnitId: '',
  branchId: '',
  legalEntityId: '',
  address: '',
  city: '',
  state: '',
  stateCode: '',
  pincode: '',
  gstin: '',
  warehouseKind: 'FACTORY',
  isTransitHub: false,
});

export default function ManufacturingWarehousesPage() {
  const qc = useQueryClient();
  const whQ = useQuery({ queryKey: ['mfg-warehouses'], queryFn: manufacturingApi.warehouses });
  const unitsQ = useQuery({ queryKey: ['mfg-warehouse-units'], queryFn: manufacturingApi.warehouseBusinessUnits });
  const branchesQ = useQuery({ queryKey: ['mfg-warehouse-branches'], queryFn: manufacturingApi.warehouseBranches });
  const entitiesQ = useQuery({ queryKey: ['mfg-org-entities'], queryFn: manufacturingApi.orgLegalEntities });
  const branchStockQ = useQuery({
    queryKey: ['mfg-branch-stock-valuation'],
    queryFn: manufacturingApi.branchStockValuation,
  });

  const warehouses = (whQ.data?.warehouses ?? []) as WarehouseRow[];
  const businessUnits = (unitsQ.data?.businessUnits ?? []) as BusinessUnitRow[];
  const branches = (branchesQ.data?.branches ?? []) as BranchRow[];
  const legalEntities = (entitiesQ.data?.legalEntities ?? []) as LegalEntityRow[];

  const [sheet, setSheet] = useState<'create' | 'edit' | null>(null);
  const [editRow, setEditRow] = useState<WarehouseRow | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [ledgerWhId, setLedgerWhId] = useState<string | null>(null);

  const stockQ = useQuery({
    queryKey: ['mfg-warehouse-stock', expandedId],
    queryFn: () => manufacturingApi.warehouseStock(expandedId!),
    enabled: Boolean(expandedId),
  });

  const ledgerQ = useQuery({
    queryKey: ['mfg-stock-ledger', ledgerWhId],
    queryFn: () => manufacturingApi.stockLedger({ warehouseId: ledgerWhId!, limit: 40 }),
    enabled: Boolean(ledgerWhId),
  });

  const orgContext = useMemo(() => {
    const isInternalBranch = (b: BranchRow) => b.code === 'MAIN' || b.code.endsWith('-MAIN');
    const hasUnits = businessUnits.length > 0;
    const hasBranches = branches.length > 0;
    const multiUnit = businessUnits.length > 1;
    const retailBranches = branches.filter((b) => !isInternalBranch(b));
    return {
      hasUnits,
      hasBranches,
      multiUnit,
      showUnitPicker: hasUnits,
      showBranchPicker: retailBranches.length > 0 || (hasBranches && multiUnit),
    };
  }, [businessUnits, branches]);

  const branchOptions = useMemo(() => {
    if (!form.businessUnitId) return branches;
    return branches.filter((b) => b.businessUnitId === form.businessUnitId);
  }, [branches, form.businessUnitId]);

  const openCreate = () => {
    setEditRow(null);
    const base = emptyForm();
    if (legalEntities.length === 1) {
      base.legalEntityId = legalEntities[0].id;
    }
    setForm(base);
    setSheet('create');
  };

  const openEdit = (w: WarehouseRow) => {
    setEditRow(w);
    setForm({
      name: w.name,
      code: w.code,
      businessUnitId: w.businessUnitId ?? w.businessUnit?.id ?? '',
      branchId: w.branchId ?? w.branch.id ?? '',
      legalEntityId: w.legalEntityId ?? '',
      address: w.address ?? '',
      city: '',
      state: w.effectiveState ?? '',
      stateCode: w.effectiveStateCode ?? '',
      pincode: '',
      gstin: w.gstin ?? '',
      warehouseKind: w.warehouseKind ?? 'FACTORY',
      isTransitHub: w.isTransitHub,
    });
    setSheet('edit');
  };

  const saveM = useMutation({
    mutationFn: async () => {
      const body = {
        name: form.name.trim(),
        code: form.code.trim(),
        businessUnitId: form.businessUnitId || undefined,
        branchId: form.branchId || undefined,
        address: form.address.trim() || undefined,
        city: form.city.trim() || undefined,
        state: form.state.trim() || undefined,
        stateCode: form.stateCode.trim() || undefined,
        pincode: form.pincode.trim() || undefined,
        gstin: form.gstin.trim() || undefined,
        warehouseKind: form.warehouseKind,
        isTransitHub: form.warehouseKind === 'TRANSIT',
        legalEntityId: form.legalEntityId || null,
      };
      if (sheet === 'create') return manufacturingApi.createWarehouse(body);
      if (!editRow) throw new Error('No warehouse');
      return manufacturingApi.updateWarehouse(editRow.id, body);
    },
    onSuccess: () => {
      toast.success(sheet === 'create' ? 'Warehouse created' : 'Warehouse updated');
      qc.invalidateQueries({ queryKey: ['mfg-warehouses'] });
      setSheet(null);
      setEditRow(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save warehouse'),
  });

  const deleteM = useMutation({
    mutationFn: (id: string) => manufacturingApi.deleteWarehouse(id),
    onSuccess: () => {
      toast.success('Warehouse removed');
      qc.invalidateQueries({ queryKey: ['mfg-warehouses'] });
      setDeleteId(null);
    },
    onError: (e: Error) => toast.error(e.message || 'Could not delete'),
  });

  const summary = useMemo(() => {
    const multiState = warehouses.filter((w) => w.registrationMode === 'SEPARATE_REGISTRATION').length;
    const incomplete = warehouses.filter((w) => !w.gstProfileComplete).length;
    const totalStock = warehouses.reduce((s, w) => s + (w.totalQuantity ?? 0), 0);
    const branchStockSummary = branchStockQ.data?.summary as { totalStockValue?: number } | undefined;
    const totalStockValue = branchStockSummary?.totalStockValue ?? null;
    const expandedValue = expandedId && stockQ.data?.summary?.totalValue != null
      ? stockQ.data.summary.totalValue
      : null;
    return { total: warehouses.length, multiState, incomplete, totalStock, totalStockValue, expandedValue };
  }, [warehouses, expandedId, stockQ.data, branchStockQ.data]);

  const fmtInr = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);

  const toggleStock = (id: string) => {
    setExpandedId((prev) => {
      const next = prev === id ? null : id;
      if (next !== id) setLedgerWhId(null);
      return next;
    });
  };

  if (whQ.isLoading) return <MfgLoadingPanel label="Loading warehouses…" />;

  return (
    <div className="space-y-6">
      <MfgPageHeader
        eyebrow="Inventory"
        title="Warehouses & stock"
        subtitle="Factory godowns and branch stores — stock balance and movement ledger per location"
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/manufacturing/stock-transfers"
              className="inline-flex items-center rounded-lg border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
            >
              <Truck size={16} className="mr-1.5" />
              Stock transfers
            </Link>
            <MfgBtn onClick={openCreate}>
              <Plus size={16} className="mr-1.5" />
              Add warehouse
            </MfgBtn>
          </div>
        }
      />

      {whQ.isError ? (
        <MfgInlineError message="Could not load warehouses. Try refresh or re-login." onRetry={() => whQ.refetch()} />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MfgCard className="p-4">
          <p className="text-xs text-stone-500">Locations</p>
          <p className="text-2xl font-bold text-stone-900">{summary.total}</p>
        </MfgCard>
        <MfgCard className="p-4">
          <p className="text-xs text-stone-500">Separate GSTIN</p>
          <p className="text-2xl font-bold text-emerald-800">{summary.multiState}</p>
        </MfgCard>
        <MfgCard className="p-4">
          <p className="text-xs text-stone-500">GST incomplete</p>
          <p className="text-2xl font-bold text-amber-700">{summary.incomplete}</p>
        </MfgCard>
        <MfgCard className="p-4">
          <p className="text-xs text-stone-500">Total stock (units)</p>
          <p className="text-2xl font-bold text-stone-900">{summary.totalStock.toLocaleString('en-IN')}</p>
        </MfgCard>
        <MfgCard className="p-4">
          <p className="text-xs text-stone-500">Total stock value (books)</p>
          <p className="text-2xl font-bold text-emerald-900">
            {summary.totalStockValue != null ? fmtInr(summary.totalStockValue) : '—'}
          </p>
          <Link href="/manufacturing/gst?tab=branch" className="text-2xs text-emerald-700 hover:underline mt-1 inline-block">
            View in GST →
          </Link>
        </MfgCard>
      </div>

      {!warehouses.length && !whQ.isError ? (
        <MfgEmpty
          title="No warehouses yet"
          description="Add your first godown / depot to enable multi-location stock & transfers"
          action={<MfgBtn onClick={openCreate}>Add warehouse</MfgBtn>}
        />
      ) : (
        <MfgCard padding="sm" className="overflow-hidden p-0">
          <MfgResponsiveTable>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-emerald-50 border-b text-left text-xs uppercase text-emerald-800">
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3">Main unit / State</th>
                  <th className="px-4 py-3">GSTIN</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {warehouses.map((w) => {
                  const isOpen = expandedId === w.id;
                  const stockItems = isOpen ? (stockQ.data?.items ?? []) : [];
                  const stockSummary = isOpen ? stockQ.data?.summary : null;
                  return (
                    <Fragment key={w.id}>
                      <tr className="border-b border-stone-100 hover:bg-emerald-50/20">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-stone-900">{w.name}</p>
                          <p className="text-xs font-mono text-stone-500">{w.code}</p>
                          {w.registrationMode === 'SEPARATE_REGISTRATION' ? (
                            <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-2xs font-semibold text-amber-800">
                              Multi-state GSTIN
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-stone-700">
                          {warehouseOrgLabel(w)}
                          <p className="text-xs text-stone-500">
                            {w.effectiveState ?? '—'} ({w.effectiveStateCode ?? '—'})
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{w.effectiveGstin ?? '—'}</td>
                        <td className="px-4 py-3 text-stone-600">
                          {KIND_LABELS[w.warehouseKind] ?? w.warehouseKind}
                          {w.isTransitHub ? <span className="text-2xs text-stone-400"> · transit</span> : null}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-emerald-100/60"
                            onClick={() => toggleStock(w.id)}
                            aria-expanded={isOpen}
                          >
                            {isOpen ? <ChevronDown size={14} className="text-emerald-700" /> : <ChevronRight size={14} className="text-stone-400" />}
                            <span className="font-medium">{w.totalQuantity?.toLocaleString('en-IN') ?? 0}</span>
                          </button>
                          <p className="text-2xs text-stone-500">{w.stockLines} SKUs · tap to expand</p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1">
                            <MfgBtn size="sm" variant="ghost" onClick={() => openEdit(w)} aria-label="Edit">
                              <Pencil size={14} />
                            </MfgBtn>
                            <MfgBtn size="sm" variant="ghost" onClick={() => setDeleteId(w.id)} aria-label="Delete">
                              <Trash2 size={14} className="text-red-600" />
                            </MfgBtn>
                          </div>
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr className="border-b border-stone-100 bg-stone-50/80">
                          <td colSpan={6} className="px-4 py-3">
                            {stockQ.isLoading ? (
                              <p className="text-sm text-stone-500">Loading stock breakdown…</p>
                            ) : stockQ.isError ? (
                              <p className="text-sm text-red-600">Could not load stock details.</p>
                            ) : !stockItems.length ? (
                              <p className="text-sm text-stone-500">No stock on hand at this location.</p>
                            ) : (
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                  <p className="font-semibold text-emerald-900">Item-wise stock (ledger balance)</p>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-stone-600">
                                      {stockSummary?.skuCount ?? 0} SKUs ·{' '}
                                      <span className="font-semibold text-stone-900">
                                        {fmtInr(stockSummary?.totalValue ?? 0)}
                                      </span>
                                    </p>
                                    <button
                                      type="button"
                                      className="text-xs font-medium text-emerald-800 underline"
                                      onClick={() =>
                                        setLedgerWhId((prev) => (prev === w.id ? null : w.id))
                                      }
                                    >
                                      {ledgerWhId === w.id ? 'Hide movements' : 'Stock movement ledger'}
                                    </button>
                                  </div>
                                </div>
                                {ledgerWhId === w.id ? (
                                  <div className="rounded-lg border border-emerald-200 bg-white p-2">
                                    {ledgerQ.isLoading ? (
                                      <p className="text-xs text-stone-500">Loading ledger…</p>
                                    ) : ledgerQ.isError ? (
                                      <p className="text-xs text-red-600">Could not load ledger (need inventory.stock.read).</p>
                                    ) : !(ledgerQ.data?.data?.length) ? (
                                      <p className="text-xs text-stone-500">No movements yet for this warehouse.</p>
                                    ) : (
                                      <div className="overflow-x-auto max-h-48 overflow-y-auto">
                                        <table className="w-full text-2xs">
                                          <thead>
                                            <tr className="text-left text-stone-500 border-b">
                                              <th className="py-1 pr-2">Date</th>
                                              <th className="py-1 pr-2">Type</th>
                                              <th className="py-1 pr-2">Item</th>
                                              <th className="py-1 pr-2 text-right">In</th>
                                              <th className="py-1 pr-2 text-right">Out</th>
                                              <th className="py-1 text-right">Bal</th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {(ledgerQ.data?.data ?? []).map((row) => (
                                              <tr key={row.id} className="border-b border-stone-100">
                                                <td className="py-1 pr-2 whitespace-nowrap">
                                                  {new Date(row.entryDate).toLocaleDateString('en-IN')}
                                                </td>
                                                <td className="py-1 pr-2">{row.movementType}</td>
                                                <td className="py-1 pr-2">
                                                  {row.tenantProductVariant?.tenantProduct?.name ?? '—'}
                                                  {row.tenantProductVariant?.variantName
                                                    ? ` · ${row.tenantProductVariant.variantName}`
                                                    : ''}
                                                </td>
                                                <td className="py-1 pr-2 text-right text-emerald-800">
                                                  {row.quantityIn > 0 ? row.quantityIn : '—'}
                                                </td>
                                                <td className="py-1 pr-2 text-right text-red-700">
                                                  {row.quantityOut > 0 ? row.quantityOut : '—'}
                                                </td>
                                                <td className="py-1 text-right font-medium">{row.balanceAfter}</td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    )}
                                  </div>
                                ) : null}
                                <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
                                  <table className="w-full text-xs">
                                    <thead>
                                      <tr className="border-b bg-stone-50 text-left text-stone-600">
                                        <th className="px-3 py-2">Product / SKU</th>
                                        <th className="px-3 py-2">HSN</th>
                                        <th className="px-3 py-2 text-right">Qty</th>
                                        <th className="px-3 py-2 text-right">Unit cost</th>
                                        <th className="px-3 py-2 text-right">Value</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {stockItems.map((item) => (
                                        <tr key={item.variantId} className="border-b border-stone-100 last:border-0">
                                          <td className="px-3 py-2">
                                            <p className="font-medium text-stone-900">{item.productName}</p>
                                            <p className="text-stone-500">
                                              {item.variantName}
                                              {item.sku ? ` · ${item.sku}` : ''}
                                            </p>
                                          </td>
                                          <td className="px-3 py-2 font-mono text-stone-600">{item.hsnCode ?? '—'}</td>
                                          <td className="px-3 py-2 text-right">
                                            {item.quantity.toLocaleString('en-IN')} {item.uom}
                                          </td>
                                          <td className="px-3 py-2 text-right">{fmtInr(item.unitCost)}</td>
                                          <td className="px-3 py-2 text-right font-medium">{fmtInr(item.lineValue)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </MfgResponsiveTable>
        </MfgCard>
      )}

      <MfgCard className="bg-emerald-50/40 border-emerald-200 text-sm text-stone-700 space-y-1">
        <p className="font-semibold text-emerald-900">Transfer document rules (auto)</p>
        <ul className="list-disc list-inside space-y-0.5">
          <li>Same GSTIN → Delivery Challan (no tax)</li>
          <li>Different GSTIN → Stock Transfer Invoice (IGST inter-state / CGST+SGST intra-state)</li>
        </ul>
      </MfgCard>

      <MfgSheet
        open={sheet !== null}
        onClose={() => { setSheet(null); setEditRow(null); }}
        title={sheet === 'create' ? 'Add warehouse' : 'Edit warehouse'}
      >
        <div className="space-y-4 p-4 max-h-[80vh] overflow-y-auto">
          <p className="text-xs text-stone-600 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2">
            <strong className="text-stone-800">Factory</strong> = main plant godown (bulk FG / RM).{' '}
            <strong className="text-stone-800">Branch store</strong> = counter godown linked to a retail branch.
            Stock is tracked per warehouse in the ledger.
          </p>
          <label className="block text-sm">
            <span className="text-stone-600">Warehouse type *</span>
            <select
              className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
              value={form.warehouseKind}
              onChange={(e) => setForm((f) => ({ ...f, warehouseKind: e.target.value }))}
            >
              {Object.entries(KIND_LABELS).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
            {form.warehouseKind === 'TRANSIT' ? (
              <p className="mt-2 rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs text-indigo-900">
                Transit hub — stock on lorry between locations (dispatch → hub → receive).
              </p>
            ) : null}
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">Name *</span>
            <MfgInput className="mt-1" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Chittoor factory godown" />
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">Code *</span>
            <MfgInput
              className="mt-1 font-mono uppercase"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              placeholder="WH-FACTORY"
            />
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">GST company (legal entity)</span>
            <select
              className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
              value={form.legalEntityId}
              onChange={(e) => setForm((f) => ({ ...f, legalEntityId: e.target.value }))}
            >
              <option value="">Main company — same GST as tenant default</option>
              {legalEntities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.legalName}{ent.gstin ? ` · ${ent.gstin}` : ''}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-stone-500">
              Use a child legal entity only when this godown bills under a separate GSTIN (multi-state).
            </p>
          </label>
          {orgContext.showUnitPicker || orgContext.showBranchPicker ? (
            <details className="rounded-lg border border-stone-200 bg-stone-50/80 px-3 py-2 text-sm">
              <summary className="cursor-pointer font-medium text-stone-800">Link to unit / branch (optional)</summary>
              <div className="mt-3 space-y-3">
          {orgContext.showUnitPicker ? (
            <label className="block text-sm">
              <span className="text-stone-600">Main unit</span>
              <select
                className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
                value={form.businessUnitId}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    businessUnitId: e.target.value,
                    branchId:
                      f.branchId &&
                      branches.find((b) => b.id === f.branchId)?.businessUnitId !== e.target.value
                        ? ''
                        : f.branchId,
                  }))
                }
              >
                <option value="">Auto — company default</option>
                {businessUnits.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.code})</option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-stone-500">
                Optional. Pick a state-wise unit for multi-GST setups, or leave auto.
              </p>
            </label>
          ) : null}
          {orgContext.showBranchPicker ? (
            <label className="block text-sm">
              <span className="text-stone-600">Retail branch</span>
              <select
                className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
                value={form.branchId}
                onChange={(e) => {
                  const branchId = e.target.value;
                  const branch = branches.find((b) => b.id === branchId);
                  setForm((f) => ({
                    ...f,
                    branchId,
                    businessUnitId: branch?.businessUnitId ?? f.businessUnitId,
                  }));
                }}
              >
                <option value="">Auto — main location</option>
                {branchOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                    {b.state ? ` · ${b.state}` : ''}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-stone-500">
                Factory godowns: leave auto. Branch store: pick the retail branch counter uses.
              </p>
            </label>
          ) : null}
              </div>
            </details>
          ) : (
            <p className="text-xs text-stone-500">
              Single-company setup — godown uses tenant default.{' '}
              <Link href="/manufacturing/setup/org" className="text-emerald-700 underline">Org setup</Link> for multi-unit.
            </p>
          )}
          <label className="block text-sm">
            <span className="text-stone-600">Address</span>
            <MfgInput className="mt-1" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-stone-600">City</span>
              <MfgInput className="mt-1" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
            </label>
            <label className="block text-sm">
              <span className="text-stone-600">Pincode</span>
              <MfgInput className="mt-1" value={form.pincode} onChange={(e) => setForm((f) => ({ ...f, pincode: e.target.value }))} />
            </label>
          </div>
          <label className="block text-sm">
            <span className="text-stone-600">GSTIN (blank = company default)</span>
            <MfgInput
              className="mt-1 font-mono"
              value={form.gstin}
              onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
              placeholder="37AAAAA0000A1Z5"
            />
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">State</span>
            <select
              className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-sm"
              value={form.stateCode}
              onChange={(e) => {
                const st = INDIAN_STATES.find((s) => s.code === e.target.value);
                setForm((f) => ({
                  ...f,
                  stateCode: e.target.value,
                  state: st?.name ?? f.state,
                }));
              }}
            >
              <option value="">Select state…</option>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
              ))}
            </select>
          </label>
          <MfgBtn
            onClick={() => saveM.mutate()}
            disabled={saveM.isPending || !form.name.trim() || !form.code.trim()}
          >
            {saveM.isPending ? 'Saving…' : sheet === 'create' ? 'Create warehouse' : 'Save changes'}
          </MfgBtn>
        </div>
      </MfgSheet>

      <MfgSheet open={Boolean(deleteId)} onClose={() => setDeleteId(null)} title="Delete warehouse?">
        <div className="space-y-4 p-4">
          <p className="text-sm text-stone-600">
            Soft-deletes this location. Blocked if stock on hand or open transfers exist.
          </p>
          <div className="flex gap-2">
            <MfgBtn variant="secondary" onClick={() => setDeleteId(null)}>Cancel</MfgBtn>
            <MfgBtn
              variant="danger"
              onClick={() => deleteId && deleteM.mutate(deleteId)}
              disabled={deleteM.isPending}
            >
              Delete
            </MfgBtn>
          </div>
        </div>
      </MfgSheet>
    </div>
  );
}
