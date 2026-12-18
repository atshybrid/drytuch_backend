'use client';

import { useEffect, useMemo, useState } from 'react';
import { MfgBtn, MfgCard, MfgInput } from '@/components/manufacturing/manufacturing-ui';
import { siblingBomsForMultiBrand, type PackBom } from './packing-sibling-boms';

type Props = {
  anchor: PackBom | undefined;
  allBoms: PackBom[];
  defaultQty: number;
  disabled?: boolean;
  onAddToQueue: (lines: Array<{ bomId: string; qtyBottles: number }>) => void;
  labelBom: (b: PackBom) => string;
};

export function MultiBrandPackPanel({
  anchor,
  allBoms,
  defaultQty,
  disabled,
  onAddToQueue,
  labelBom,
}: Props) {
  const siblings = useMemo(() => siblingBomsForMultiBrand(anchor, allBoms), [anchor, allBoms]);

  const brandCount = useMemo(() => {
    const ids = new Set(
      siblings.map((b) => b.finishedProduct?.tenantBrandId ?? b.finishedProduct?.tenantBrand?.id ?? '__plant__'),
    );
    return ids.size;
  }, [siblings]);


  const [picked, setPicked] = useState<Record<string, { on: boolean; qty: number }>>({});

  useEffect(() => {
    const next: Record<string, { on: boolean; qty: number }> = {};
    for (const b of siblings) {
      next[b.id] = { on: true, qty: defaultQty > 0 ? defaultQty : 10 };
    }
    setPicked(next);
  }, [siblings, defaultQty]);

  if (siblings.length < 2 || brandCount < 2) {
    return null;
  }

  const addSelected = () => {
    const lines = siblings
      .filter((b) => picked[b.id]?.on && (picked[b.id]?.qty ?? 0) > 0)
      .map((b) => ({ bomId: b.id, qtyBottles: picked[b.id].qty }));
    if (!lines.length) return;
    onAddToQueue(lines);
  };

  return (
    <MfgCard padding="sm" className="border-violet-200 bg-violet-50/40 space-y-3">
      <div>
        <p className="text-xs font-bold uppercase text-violet-900">Same product · multi-brand pack</p>
        <p className="text-2xs text-violet-950/80 mt-1">
          Same honey fill ({anchor?.honeySpec?.honeyPerUnitKg} kg/bottle) — select brands, set qty each, add to queue.
          Each line gets its own FG batch (e.g. A4H4N3A).
        </p>
      </div>
      <ul className="space-y-2">
        {siblings.map((b) => (
          <li
            key={b.id}
            className="flex flex-wrap items-center gap-2 rounded-lg border border-violet-100 bg-white px-2 py-2"
          >
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={picked[b.id]?.on ?? false}
              onChange={(e) =>
                setPicked((p) => ({ ...p, [b.id]: { ...p[b.id], on: e.target.checked, qty: p[b.id]?.qty ?? defaultQty } }))
              }
              disabled={disabled}
            />
            <span className="min-w-0 flex-1 text-sm font-medium text-stone-800">{labelBom(b)}</span>
            <MfgInput
              type="number"
              min={1}
              className="w-20 h-9 text-sm"
              value={String(picked[b.id]?.qty ?? defaultQty)}
              onChange={(e) =>
                setPicked((p) => ({
                  ...p,
                  [b.id]: { on: p[b.id]?.on ?? true, qty: Math.max(1, Number(e.target.value) || 1) },
                }))
              }
              disabled={disabled || !picked[b.id]?.on}
            />
            <span className="text-2xs text-stone-500">bottles</span>
          </li>
        ))}
      </ul>
      <MfgBtn type="button" variant="secondary" disabled={disabled} onClick={addSelected}>
        Add selected brands to queue
      </MfgBtn>
    </MfgCard>
  );
}
