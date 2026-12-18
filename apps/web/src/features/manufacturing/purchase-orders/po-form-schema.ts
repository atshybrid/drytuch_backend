import type { FieldErrors } from '@/lib/forms/form-types';
import { required } from '@/lib/forms/validators';
import { isLineValid, summarizePo } from './po-form-calculations';
import type { PoFormValues } from './po-form.types';

export function emptyPoForm(): PoFormValues {
  return {
    poCategory: 'HONEY_PROCUREMENT',
    supplierId: '',
    warehouseId: '',
    orderDate: new Date().toISOString().slice(0, 10),
    advanceAmount: '',
    notes: '',
    lines: [],
  };
}

export function validatePoHeaderStep(values: PoFormValues): FieldErrors<PoFormValues> {
  const errors: FieldErrors<PoFormValues> = {};
  const warehouseErr = required(values.warehouseId, 'Select a warehouse');
  if (warehouseErr) errors.warehouseId = warehouseErr;
  const dateErr = required(values.orderDate, 'PO date is required');
  if (dateErr) errors.orderDate = dateErr;
  if (values.advanceAmount && Number(values.advanceAmount) < 0) {
    errors.advanceAmount = 'Advance cannot be negative';
  }
  return errors;
}

export function validatePoItemsStep(values: PoFormValues): { items?: string; lineErrors?: Record<string, string> } {
  if (!values.lines.length) {
    return { items: 'Add at least one line item' };
  }
  const { valid } = summarizePo(values.lines, values.poCategory);
  if (!valid.length) {
    return { items: 'Each line needs a product, quantity, and rate' };
  }
  for (const line of values.lines) {
    if (!line.variantId) continue;
    if (Number(line.rate) < 0) {
      return { items: `Rate cannot be negative for ${line.productName || 'a line'}` };
    }
    if (!isLineValid(line, values.poCategory)) {
      return { items: `Complete quantity and rate for ${line.productName || 'all lines'}` };
    }
  }
  return {};
}

export function validatePoForm(values: PoFormValues): FieldErrors<PoFormValues> {
  const header = validatePoHeaderStep(values);
  const items = validatePoItemsStep(values);
  if (items.items) {
    return { ...header, warehouseId: items.items } as FieldErrors<PoFormValues>;
  }
  return header;
}

export function poFormToApiBody(values: PoFormValues) {
  const { valid } = summarizePo(values.lines, values.poCategory);
  const isHoney = values.poCategory === 'HONEY_PROCUREMENT';

  return {
    poCategory: values.poCategory,
    supplierId: values.supplierId || undefined,
    warehouseId: values.warehouseId,
    orderDate: values.orderDate,
    advanceAmount: values.advanceAmount ? Number(values.advanceAmount) : undefined,
    notes: values.notes || undefined,
    lines: valid.map((line) => {
      const qty = isHoney
        ? Number(line.cansOrdered) * Number(line.estKgPerCan)
        : Number(line.quantity);
      return {
        tenantProductVariantId: line.variantId,
        productName: line.productName,
        quantity: qty,
        rate: Number(line.rate),
        rateUom: isHoney ? 'KG' : 'PCS',
        cansOrdered: isHoney && line.cansOrdered ? Number(line.cansOrdered) : undefined,
        estKgPerCan: isHoney && line.estKgPerCan ? Number(line.estKgPerCan) : undefined,
      };
    }),
  };
}
