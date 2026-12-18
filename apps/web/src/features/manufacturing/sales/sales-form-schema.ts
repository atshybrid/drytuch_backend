import type { FieldErrors } from '@/lib/forms/form-types';
import { required } from '@/lib/forms/validators';
import { lineQty, summarizeSale } from './sales-form-calculations';
import type { SalesFormValues } from './sales-form.types';

export function emptySalesForm(): SalesFormValues {
  return {
    partnerId: '',
    customerName: '',
    paymentMode: 'CASH',
    saleChannel: 'WHOLESALE',
    warehouseId: '',
    gstTreatment: 'EXCLUSIVE',
    paymentTermsDays: '30',
    advance: '',
    vehicleNo: '',
    driverName: '',
    lines: [],
  };
}

export function validateSalesCustomerStep(values: SalesFormValues): FieldErrors<SalesFormValues> {
  const errors: FieldErrors<SalesFormValues> = {};
  if (!values.partnerId && !values.customerName.trim()) {
    errors.customerName = 'Select a customer or enter a walk-in bill name';
  }
  return errors;
}

export function validateSalesItemsStep(values: SalesFormValues): { items?: string } {
  const { valid } = summarizeSale(values.lines, values.gstTreatment);
  if (!valid.length) {
    return { items: 'Add at least one item with quantity and rate' };
  }
  const stockIssue = valid.find((l) => lineQty(l) > l.stockOnHand);
  if (stockIssue) {
    return { items: `Insufficient stock for ${stockIssue.sku}` };
  }
  return {};
}

export function validateSalesPaymentStep(values: SalesFormValues): FieldErrors<SalesFormValues> {
  const errors: FieldErrors<SalesFormValues> = {};
  if (values.paymentMode === 'CREDIT') {
    const termsErr = required(values.paymentTermsDays, 'Payment terms are required for credit sales');
    if (termsErr) errors.paymentTermsDays = termsErr;
  }
  return errors;
}

export function validateSalesForm(values: SalesFormValues): FieldErrors<SalesFormValues> {
  const customer = validateSalesCustomerStep(values);
  const items = validateSalesItemsStep(values);
  const payment = validateSalesPaymentStep(values);
  if (items.items) {
    return { ...customer, ...payment, customerName: items.items } as FieldErrors<SalesFormValues>;
  }
  return { ...customer, ...payment };
}

export function salesFormToApiBody(values: SalesFormValues) {
  const { valid } = summarizeSale(values.lines, values.gstTreatment);
  return {
    partnerId: values.partnerId || undefined,
    customerName: values.customerName || undefined,
    paymentMode: values.paymentMode,
    saleChannel: values.saleChannel,
    warehouseId: values.warehouseId || undefined,
    paymentTermsDays: values.paymentMode === 'CREDIT' ? Number(values.paymentTermsDays) : undefined,
    advanceAmount: values.paymentMode === 'CREDIT' && values.advance ? Number(values.advance) : undefined,
    vehicleNo: values.vehicleNo || undefined,
    driverName: values.driverName || undefined,
    gstTreatment: values.gstTreatment,
    lines: valid.map((l) => ({
      tenantProductVariantId: l.variantId,
      productName: `${l.productName} ${l.variantName}`.trim(),
      quantity: lineQty(l),
      rate: Number(l.rate),
      uom: l.billingUnit === 'CASE' ? 'CASE' : 'PCS',
      billingUnit: l.billingUnit,
      unitsPerCase: l.billingUnit === 'CASE' ? l.unitsPerCase : undefined,
      isFree: false,
    })),
  };
}
