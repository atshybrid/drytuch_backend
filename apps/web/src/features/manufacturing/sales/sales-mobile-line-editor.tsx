'use client';

import { MobileBottomSheet } from '@/components/mobile/MobileBottomSheet';
import { MobileFormField } from '@/components/mobile/forms/MobileFormField';
import { MobilePickerField } from '@/components/mobile/forms/MobilePickerField';
import { formInputClass } from '@/lib/forms/input-classes';
import type { SelectOption } from '@/lib/forms/form-types';
import { formatInr } from '@/lib/utils';
import { lineTotal, salesLineFromCatalog } from './sales-form-calculations';
import type { GstTreatment, SalesCatalogItem, SalesDraftLine } from './sales-form.types';

type Props = {
  open: boolean;
  onClose: () => void;
  line: SalesDraftLine | null;
  gstTreatment: GstTreatment;
  productOptions: SelectOption[];
  catalog: SalesCatalogItem[];
  onSave: (line: SalesDraftLine) => void;
};

export function SalesMobileLineEditor({
  open,
  onClose,
  line,
  gstTreatment,
  productOptions,
  catalog,
  onSave,
}: Props) {
  if (!line) return null;

  const patch = (p: Partial<SalesDraftLine>) => onSave({ ...line, ...p });
  const total = lineTotal(line, gstTreatment);
  const isNew = !line.variantId;

  const onProductPick = (variantId: string) => {
    const item = catalog.find((c) => c.variantId === variantId);
    if (!item) return;
    onSave(salesLineFromCatalog(item, line.qty || '1'));
  };

  const qtyNum = Number(line.qty) || 0;
  const unitsPerCase = line.unitsPerCase || 12;
  const caseQty = line.billingUnit === 'CASE' ? qtyNum : qtyNum / unitsPerCase;

  const canSave = Boolean(line.variantId && line.qty && Number(line.rate) >= 0 && total > 0);

  return (
    <MobileBottomSheet
      open={open}
      onClose={onClose}
      title={isNew ? 'Add product' : 'Edit line'}
      footer={
        <button
          type="button"
          disabled={!canSave}
          onClick={onClose}
          className="flex w-full min-h-11 items-center justify-center rounded-xl bg-emerald-800 text-sm font-bold text-white disabled:opacity-40"
        >
          {isNew ? 'Add to bill' : 'Done'} · {formatInr(total)}
        </button>
      }
    >
      <div className="space-y-4 pb-2">
        <MobileFormField label="Product" required id="lineProduct">
          <MobilePickerField
            id="lineProduct"
            label="Product"
            value={line.variantId}
            onChange={onProductPick}
            options={productOptions}
            placeholder="Search product / SKU…"
            searchPlaceholder="Search FG stock…"
          />
        </MobileFormField>

        {line.variantId ? (
          <>
            <div className="flex gap-2">
              {(['PCS', 'CASE'] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => patch({ billingUnit: unit })}
                  className={`flex-1 min-h-10 rounded-xl border text-sm font-semibold ${
                    line.billingUnit === unit
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-stone-200 text-stone-600'
                  }`}
                >
                  {unit === 'PCS' ? 'Pieces' : 'Cases'}
                </button>
              ))}
            </div>

            <MobileFormField
              label={line.billingUnit === 'CASE' ? `Cases (${unitsPerCase} pcs each)` : 'Quantity (pcs)'}
              id="qty"
            >
              <input
                id="qty"
                type="number"
                min="0"
                step={line.billingUnit === 'CASE' ? '1' : '1'}
                className={formInputClass()}
                value={line.qty}
                onChange={(e) => patch({ qty: e.target.value })}
              />
            </MobileFormField>

            {line.billingUnit === 'CASE' && qtyNum > 0 ? (
              <p className="text-xs text-stone-500">{qtyNum} case(s) = {qtyNum * unitsPerCase} pcs</p>
            ) : null}

            <MobileFormField label={`Rate per ${line.billingUnit === 'CASE' ? 'case' : 'pc'} (₹)`} id="rate">
              <input
                id="rate"
                type="number"
                min="0"
                step="0.01"
                className={formInputClass()}
                value={line.rate}
                onChange={(e) => patch({ rate: e.target.value })}
              />
            </MobileFormField>

            <div className="rounded-xl bg-stone-50 px-3 py-3 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-stone-500">Stock</span>
                <span>{line.stockOnHand} pcs · {Math.floor(line.stockOnHand / unitsPerCase)} cases</span>
              </div>
              <div className="flex justify-between font-semibold text-emerald-900">
                <span>Line total</span>
                <span>{formatInr(total)}</span>
              </div>
              {line.billingUnit === 'CASE' ? (
                <p className="text-2xs text-stone-400">{caseQty.toFixed(1)} cases × {formatInr(Number(line.rate) || 0)}</p>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </MobileBottomSheet>
  );
}
