'use client';

import Link from 'next/link';
import { Plus, Trash2 } from 'lucide-react';
import { WebFormField } from '@/components/web/forms/WebFormField';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { formInputClass } from '@/lib/forms/input-classes';
import type { SelectOption } from '@/lib/forms/form-types';
import { MfgResponsiveTable } from '@/components/manufacturing/manufacturing-ui';
import { formatInr } from '@/lib/utils';
import {
  isHoneyPo,
  lineQty,
  lineTotal,
  newPoLine,
  poLineFromProduct,
} from './po-form-calculations';
import type { PoCategory, PoDraftLine, PoRawProduct } from './po-form.types';

type Props = {
  poCategory: PoCategory;
  lines: PoDraftLine[];
  productOptions: SelectOption[];
  eligibleProducts: PoRawProduct[];
  onChange: (lines: PoDraftLine[]) => void;
  itemsError?: string;
};

export function PoLineItemsEditor({
  poCategory,
  lines,
  productOptions,
  eligibleProducts,
  onChange,
  itemsError,
}: Props) {
  const isHoney = isHoneyPo(poCategory);

  const updateLine = (key: string, patch: Partial<PoDraftLine>) => {
    onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const onProductPick = (key: string, variantId: string) => {
    const product = eligibleProducts.find((p) => p.defaultVariantId === variantId);
    if (!product) return;
    updateLine(key, poLineFromProduct(product, poCategory));
  };

  const addLine = () => onChange([...lines, newPoLine()]);

  const removeLine = (key: string) => {
    onChange(lines.length <= 1 ? lines : lines.filter((l) => l.key !== key));
  };

  const addProductLine = (variantId: string) => {
    const product = eligibleProducts.find((p) => p.defaultVariantId === variantId);
    if (!product) return;
    onChange([...lines, poLineFromProduct(product, poCategory)]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-stone-900">
            {isHoney ? 'Honey lines' : 'Packaging lines'}
          </h3>
          <p className="text-sm text-stone-500">
            {isHoney
              ? 'Cans × kg per can × rate per kg'
              : 'Quantity × rate per unit'}
          </p>
        </div>
        <WebSearchSelect
          id="poAddProduct"
          value=""
          onChange={addProductLine}
          options={productOptions}
          placeholder="+ Add item"
          searchPlaceholder="Search material…"
        />
      </div>

      {itemsError ? (
        <p role="alert" className="text-sm text-red-700">{itemsError}</p>
      ) : null}

      {eligibleProducts.length === 0 ? (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          No {isHoney ? 'honey' : 'packaging'} products found. Add them under{' '}
          <Link href="/manufacturing/products" className="underline font-medium">Products</Link>.
        </p>
      ) : null}

      {lines.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-200 bg-stone-50 px-4 py-8 text-center text-sm text-stone-500">
          No items yet. Search and add a product above.
        </div>
      ) : (
        <MfgResponsiveTable>
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
                <th className="px-3 py-2 font-semibold">#</th>
                <th className="px-3 py-2 font-semibold min-w-[200px]">Product</th>
                {isHoney ? (
                  <>
                    <th className="px-3 py-2 font-semibold w-20">Cans</th>
                    <th className="px-3 py-2 font-semibold w-24">Kg/can</th>
                    <th className="px-3 py-2 font-semibold w-24">Total kg</th>
                    <th className="px-3 py-2 font-semibold w-28">Rate/kg</th>
                  </>
                ) : (
                  <>
                    <th className="px-3 py-2 font-semibold w-24">Qty</th>
                    <th className="px-3 py-2 font-semibold w-28">Rate</th>
                  </>
                )}
                <th className="px-3 py-2 font-semibold w-28 text-right">Total</th>
                <th className="px-3 py-2 w-10" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, idx) => {
                const qty = lineQty(line, poCategory);
                const total = lineTotal(line, poCategory);
                return (
                  <tr key={line.key} className="border-b border-stone-100 align-top">
                    <td className="px-3 py-2 text-stone-400">{idx + 1}</td>
                    <td className="px-3 py-2">
                      <WebSearchSelect
                        id={`poLine-${line.key}`}
                        value={line.variantId}
                        onChange={(v) => onProductPick(line.key, v)}
                        options={productOptions}
                        placeholder="Select material…"
                        searchPlaceholder="Search…"
                      />
                    </td>
                    {isHoney ? (
                      <>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            className={formInputClass()}
                            value={line.cansOrdered}
                            onChange={(e) => updateLine(line.key, { cansOrdered: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            className={formInputClass()}
                            value={line.estKgPerCan}
                            onChange={(e) => updateLine(line.key, { estKgPerCan: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2 tabular-nums text-stone-600">
                          {qty > 0 ? qty.toLocaleString('en-IN') : '—'}
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className={formInputClass()}
                            value={line.rate}
                            onChange={(e) => updateLine(line.key, { rate: e.target.value })}
                          />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            className={formInputClass()}
                            value={line.quantity}
                            onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className={formInputClass()}
                            value={line.rate}
                            onChange={(e) => updateLine(line.key, { rate: e.target.value })}
                          />
                        </td>
                      </>
                    )}
                    <td className="px-3 py-2 text-right font-medium text-emerald-800 tabular-nums">
                      {total > 0 ? formatInr(total) : '—'}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        className="min-h-10 min-w-10 rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600"
                        onClick={() => removeLine(line.key)}
                        aria-label="Remove line"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </MfgResponsiveTable>
      )}

      <button
        type="button"
        onClick={addLine}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-700"
      >
        <Plus size={16} /> Add blank line
      </button>
    </div>
  );
}
