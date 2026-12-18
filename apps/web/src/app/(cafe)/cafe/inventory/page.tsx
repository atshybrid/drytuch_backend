'use client';

import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { cafeApi } from '@/lib/api/cafe';

export default function CafeInventoryPage() {
  const qc = useQueryClient();
  const materialsQ = useQuery({ queryKey: ['cafe-materials'], queryFn: cafeApi.listMaterials });
  const movementsQ = useQuery({
    queryKey: ['cafe-movements'],
    queryFn: () => cafeApi.listStockMovements(),
  });

  const [newMat, setNewMat] = useState({ name: '', unit: 'kg', reorderLevel: 5, openingStock: 0 });
  const [purchase, setPurchase] = useState({ materialId: '', quantity: 1, unitCost: 0, notes: '' });

  const createMat = useMutation({
    mutationFn: () => cafeApi.createMaterial(newMat),
    onSuccess: () => {
      toast.success('Material added');
      qc.invalidateQueries({ queryKey: ['cafe-materials'] });
      setNewMat({ name: '', unit: 'kg', reorderLevel: 5, openingStock: 0 });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const stockIn = useMutation({
    mutationFn: () =>
      cafeApi.recordStockMovement({
        materialId: purchase.materialId,
        movementType: 'PURCHASE',
        quantity: Number(purchase.quantity),
        unitCost: Number(purchase.unitCost) || undefined,
        notes: purchase.notes || 'Purchase / stock-in',
      }),
    onSuccess: () => {
      toast.success('Stock updated');
      qc.invalidateQueries({ queryKey: ['cafe-materials'] });
      qc.invalidateQueries({ queryKey: ['cafe-movements'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const materials = materialsQ.data?.materials ?? [];
  const lowStock = materialsQ.data?.lowStock ?? 0;
  const movements = movementsQ.data?.movements ?? [];

  function onAddMaterial(e: FormEvent) {
    e.preventDefault();
    createMat.mutate();
  }

  function onPurchase(e: FormEvent) {
    e.preventDefault();
    if (!purchase.materialId) {
      toast.error('Select material');
      return;
    }
    stockIn.mutate();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Inventory & procurement</h1>
        <p className="text-sm text-stone-500">
          Raw materials, stock-in, low-stock alerts
          {lowStock > 0 && (
            <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-red-800">
              {lowStock} low
            </span>
          )}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={onAddMaterial} className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-semibold">Add raw material</h2>
          <div className="space-y-3 text-sm">
            <label className="block">
              Name
              <input
                required
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
                value={newMat.name}
                onChange={(e) => setNewMat({ ...newMat, name: e.target.value })}
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                Unit
                <input
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
                  value={newMat.unit}
                  onChange={(e) => setNewMat({ ...newMat, unit: e.target.value })}
                />
              </label>
              <label className="block">
                Reorder at
                <input
                  type="number"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
                  value={newMat.reorderLevel}
                  onChange={(e) => setNewMat({ ...newMat, reorderLevel: Number(e.target.value) })}
                />
              </label>
              <label className="block">
                Opening qty
                <input
                  type="number"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
                  value={newMat.openingStock}
                  onChange={(e) => setNewMat({ ...newMat, openingStock: Number(e.target.value) })}
                />
              </label>
            </div>
          </div>
          <button type="submit" className="mt-4 rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white">
            Save material
          </button>
        </form>

        <form onSubmit={onPurchase} className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-semibold">Stock-in / purchase</h2>
          <div className="space-y-3 text-sm">
            <label className="block">
              Material
              <select
                required
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
                value={purchase.materialId}
                onChange={(e) => setPurchase({ ...purchase, materialId: e.target.value })}
              >
                <option value="">Select…</option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({Number(m.currentStock)} {m.unit})
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                Quantity
                <input
                  type="number"
                  min={0.001}
                  step="0.001"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
                  value={purchase.quantity}
                  onChange={(e) => setPurchase({ ...purchase, quantity: Number(e.target.value) })}
                />
              </label>
              <label className="block">
                Unit cost (₹)
                <input
                  type="number"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
                  value={purchase.unitCost}
                  onChange={(e) => setPurchase({ ...purchase, unitCost: Number(e.target.value) })}
                />
              </label>
            </div>
            <label className="block">
              Notes
              <input
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2"
                value={purchase.notes}
                onChange={(e) => setPurchase({ ...purchase, notes: e.target.value })}
              />
            </label>
          </div>
          <button type="submit" className="mt-4 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
            Record purchase
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">Current stock</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-stone-500">
                <th className="py-2">Material</th>
                <th className="py-2">Stock</th>
                <th className="py-2">Reorder</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {materials.map((m) => {
                const low = Number(m.currentStock) <= Number(m.reorderLevel);
                return (
                  <tr key={m.id} className="border-b border-stone-100">
                    <td className="py-2 font-medium">{m.name}</td>
                    <td className="py-2">
                      {Number(m.currentStock)} {m.unit}
                    </td>
                    <td className="py-2">{Number(m.reorderLevel)}</td>
                    <td className="py-2">
                      {low ? (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">Low</span>
                      ) : (
                        <span className="text-stone-400">OK</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">Recent movements</h2>
        <ul className="space-y-2 text-sm">
          {movements.slice(0, 15).map((mv) => (
            <li key={String(mv.id)} className="flex justify-between border-b border-stone-100 py-2">
              <span>
                {(mv.material as { name?: string })?.name ?? '—'} · {String(mv.movementType)}
              </span>
              <span className="text-stone-500">
                {Number(mv.quantity)} · {mv.notes as string}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
