'use client';

import { MobileBottomSheet } from '@/components/mobile/MobileBottomSheet';
import { MobileFormField } from '@/components/mobile/forms/MobileFormField';
import { MobilePickerField } from '@/components/mobile/forms/MobilePickerField';
import { formInputClass } from '@/lib/forms/input-classes';
import type { SelectOption } from '@/lib/forms/form-types';
import { formatInr } from '@/lib/utils';
import { isHoneyPo, lineTotal, poLineFromProduct } from './po-form-calculations';
import type { PoCategory, PoDraftLine, PoRawProduct } from './po-form.types';

type Props = {
  open: boolean;
  onClose: () => void;
  poCategory: PoCategory;
  line: PoDraftLine | null;
  productOptions: SelectOption[];
  eligibleProducts: PoRawProduct[];
  onSave: (line: PoDraftLine) => void;
};

export function PoMobileLineEditor({
  open,
  onClose,
  poCategory,
  line,
  productOptions,
  eligibleProducts,
  onSave,
}: Props) {
  if (!line) return null;

  const isHoney = isHoneyPo(poCategory);
  const total = lineTotal(line, poCategory);

  const patch = (p: Partial<PoDraftLine>) => onSave({ ...line, ...p });

  const onProductPick = (variantId: string) => {
    const product = eligibleProducts.find((p) => p.defaultVariantId === variantId);
    if (!product) return;
    onSave(poLineFromProduct(product, poCategory));
  };

  const canSave = Boolean(line.variantId && line.rate !== '' && total > 0);

  return (
    <MobileBottomSheet open={open} onClose={onClose} title={line.productName ? 'Edit item' : 'Add item'}>
      <div className="space-y-4 pb-4">
        <MobileFormField label="Product" required id="lineProduct">
          <MobilePickerField
            id="lineProduct"
            label="Product"
            value={line.variantId}
            onChange={onProductPick}
            options={productOptions}
            placeholder="Search product…"
            searchPlaceholder="Search material…"
          />
        </MobileFormField>

        {isHoney ? (
          <>
            <MobileFormField label="Cans" id="cansOrdered">
              <input
                id="cansOrdered"
                type="number"
                min="0"
                className={formInputClass()}
                value={line.cansOrdered}
                onChange={(e) => patch({ cansOrdered: e.target.value })}
              />
            </MobileFormField>
            <MobileFormField label="Kg per can" id="estKgPerCan">
              <input
                id="estKgPerCan"
                type="number"
                min="0"
                className={formInputClass()}
                value={line.estKgPerCan}
                onChange={(e) => patch({ estKgPerCan: e.target.value })}
              />
            </MobileFormField>
            <MobileFormField label="Rate per kg (₹)" id="rate">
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
          </>
        ) : (
          <>
            <MobileFormField label="Quantity" id="quantity">
              <input
                id="quantity"
                type="number"
                min="0"
                className={formInputClass()}
                value={line.quantity}
                onChange={(e) => patch({ quantity: e.target.value })}
              />
            </MobileFormField>
            <MobileFormField label="Rate (₹)" id="rate">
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
          </>
        )}

        <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm">
          <p className="text-emerald-800/80">Line total</p>
          <p className="text-lg font-bold text-emerald-950">{formatInr(total)}</p>
        </div>

        <button
          type="button"
          disabled={!canSave}
          onClick={() => { onSave(line); onClose(); }}
          className="min-h-11 w-full rounded-xl bg-emerald-800 text-sm font-bold text-white disabled:opacity-50"
        >
          {line.productName ? 'Update item' : 'Add item'}
        </button>
      </div>
    </MobileBottomSheet>
  );
}
