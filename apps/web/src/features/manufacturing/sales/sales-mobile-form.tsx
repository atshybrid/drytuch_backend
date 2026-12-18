'use client';

import { useMemo, useState } from 'react';
import { Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { MobileForm } from '@/components/mobile/forms/MobileForm';
import { MobileFormActions } from '@/components/mobile/forms/MobileFormActions';
import { MobileFormBottomBar } from '@/components/mobile/forms/MobileFormBottomBar';
import { MobileFormField } from '@/components/mobile/forms/MobileFormField';
import { MobileFormSection } from '@/components/mobile/forms/MobileFormSection';
import { MobileFormStepper } from '@/components/mobile/forms/MobileFormStepper';
import { MobilePickerField } from '@/components/mobile/forms/MobilePickerField';
import { formInputClass, formSelectClass } from '@/lib/forms/input-classes';
import { useFormState } from '@/lib/forms/use-form-state';
import { cn, formatInr } from '@/lib/utils';
import { newSalesLine, summarizeSale } from './sales-form-calculations';
import {
  emptySalesForm,
  validateSalesCustomerStep,
  validateSalesForm,
  validateSalesItemsStep,
  validateSalesPaymentStep,
} from './sales-form-schema';
import { SALES_FORM_STEPS, type SalesFormValues, type SalesDraftLine } from './sales-form.types';
import { useCreateSupplyBill } from './queries/use-create-supply-bill';
import { useSalesFormCatalog } from './queries/use-sales-form-catalog';
import { SalesMobileLineEditor } from './sales-mobile-line-editor';

type Props = {
  basePath?: string;
};

export function SalesMobileForm({ basePath = '/manufacturing' }: Props) {
  const catalog = useSalesFormCatalog();
  const createBill = useCreateSupplyBill(`${basePath}/sales`);
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [editingLine, setEditingLine] = useState<SalesDraftLine | null>(null);
  const [lineEditorOpen, setLineEditorOpen] = useState(false);

  const form = useFormState<SalesFormValues>({
    initialValues: emptySalesForm(),
    validate: validateSalesForm,
    onSubmit: async (values) => {
      await createBill.mutateAsync(values);
    },
  });

  const v = form.values;
  const summary = summarizeSale(v.lines, v.gstTreatment);

  const quickProducts = useMemo(() => catalog.catalog.slice(0, 8), [catalog.catalog]);

  const goNext = () => {
    const errors =
      step === 0
        ? validateSalesCustomerStep(v)
        : step === 1
          ? (() => {
              const r = validateSalesItemsStep(v);
              return r.items ? { customerName: r.items } : {};
            })()
          : step === 3
            ? validateSalesPaymentStep(v)
            : {};
    if (Object.keys(errors).length) {
      setStepError(Object.values(errors)[0] ?? 'Please complete this step');
      return;
    }
    setStepError(null);
    setStep((s) => Math.min(s + 1, SALES_FORM_STEPS.length - 1));
  };

  const goBack = () => {
    setStepError(null);
    setStep((s) => Math.max(s - 1, 0));
  };

  const openNewLine = () => {
    setEditingLine(newSalesLine());
    setLineEditorOpen(true);
  };

  const openEditLine = (line: SalesDraftLine) => {
    setEditingLine({ ...line });
    setLineEditorOpen(true);
  };

  const saveLine = (line: SalesDraftLine) => {
    setEditingLine(line);
    if (!line.variantId) return;
    const exists = v.lines.some((l) => l.key === line.key);
    if (exists) {
      form.setField('lines', v.lines.map((l) => (l.key === line.key ? line : l)));
    } else {
      form.setField('lines', [...v.lines, line]);
    }
  };

  const closeLineEditor = () => {
    if (editingLine?.variantId) {
      const exists = v.lines.some((l) => l.key === editingLine.key);
      if (!exists) {
        form.setField('lines', [...v.lines, editingLine]);
      }
    }
    setLineEditorOpen(false);
    setEditingLine(null);
  };

  const removeLine = (key: string) => {
    form.setField('lines', v.lines.filter((l) => l.key !== key));
  };

  const onCustomerChange = (partnerId: string) => {
    form.setField('partnerId', partnerId);
    const customer = catalog.customers.find((c) => c.id === partnerId);
    if (customer) {
      form.setField('customerName', customer.displayName);
      if (customer.partnerKind === 'b2b_customer') form.setField('paymentMode', 'CREDIT');
      if (customer.paymentTermsDays) form.setField('paymentTermsDays', String(customer.paymentTermsDays));
    }
  };

  const isLast = step === SALES_FORM_STEPS.length - 1;

  return (
    <div className="pb-28">
      <MobileFormStepper steps={[...SALES_FORM_STEPS]} current={step} />

      <MobileForm onSubmit={() => (isLast ? form.handleSubmit() : goNext())} className="mt-4 space-y-6">
        {stepError ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {stepError}
          </p>
        ) : null}

        {step === 0 ? (
          <MobileFormSection title="Customer" description="Who is this bill for?">
            <MobileFormField label="Customer" id="partnerId">
              <MobilePickerField
                id="partnerId"
                label="Customer"
                value={v.partnerId}
                onChange={onCustomerChange}
                options={[{ value: '', label: 'Walk-in customer' }, ...catalog.customerOptions]}
                placeholder="Walk-in customer"
              />
            </MobileFormField>
            <MobileFormField label="Bill name" required id="customerName">
              <input
                id="customerName"
                className={formInputClass()}
                value={v.customerName}
                onChange={(e) => form.setField('customerName', e.target.value)}
                placeholder="Customer name on bill"
              />
            </MobileFormField>
            {catalog.warehouseOptions.length > 1 ? (
              <MobileFormField label="Warehouse" id="warehouseId">
                <MobilePickerField
                  id="warehouseId"
                  label="Warehouse"
                  value={v.warehouseId}
                  onChange={(id) => form.setField('warehouseId', id)}
                  options={catalog.warehouseOptions}
                  placeholder="Default warehouse"
                />
              </MobileFormField>
            ) : null}
          </MobileFormSection>
        ) : null}

        {step === 1 ? (
          <MobileFormSection title="Items" description="Tap a product or add manually">
            {quickProducts.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {quickProducts.map((item) => {
                  const inBill = v.lines.some((l) => l.variantId === item.variantId);
                  return (
                    <button
                      key={item.variantId}
                      type="button"
                      onClick={() => {
                        if (inBill) {
                          const existing = v.lines.find((l) => l.variantId === item.variantId);
                          if (existing) openEditLine(existing);
                        } else {
                          const line = { ...newSalesLine(), ...{
                            variantId: item.variantId,
                            productName: item.productName,
                            variantName: item.variantName,
                            sku: item.sku,
                            hsnCode: item.hsnCode,
                            gstPercent: item.gstPercent,
                            stockOnHand: item.stockOnHand,
                            unitsPerCase: item.unitsPerCase,
                            qty: '1',
                            rate: String(item.rate),
                          }};
                          form.setField('lines', [...v.lines, line]);
                        }
                      }}
                      className={cn(
                        'flex min-h-[5.5rem] flex-col items-start justify-between rounded-2xl border p-3 text-left shadow-sm active:scale-[0.98]',
                        inBill ? 'border-emerald-600 bg-emerald-50' : 'border-stone-200 bg-white',
                      )}
                    >
                      <Package size={18} className={inBill ? 'text-emerald-800' : 'text-emerald-700'} />
                      <div className="min-w-0 w-full">
                        <p className="text-xs font-semibold text-stone-900 truncate">{item.productName}</p>
                        <p className="text-2xs text-stone-500 truncate">{item.sku}</p>
                        <p className="text-2xs font-semibold text-emerald-800 mt-0.5">{formatInr(item.rate)}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : null}

            <button
              type="button"
              onClick={openNewLine}
              className="flex w-full min-h-11 items-center justify-center gap-2 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/50 text-sm font-semibold text-emerald-900"
            >
              <Plus size={16} /> Add product
            </button>

            <div className="space-y-2">
              {v.lines.map((line) => {
                const lineSum = summarizeSale([line], v.gstTreatment);
                return (
                  <div key={line.key} className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900 truncate">{line.productName}</p>
                        <p className="text-2xs text-stone-500">
                          {line.qty} {line.billingUnit === 'CASE' ? 'cases' : 'pcs'} × {formatInr(Number(line.rate) || 0)}
                        </p>
                      </div>
                      <p className="text-sm font-bold text-emerald-900 shrink-0">{formatInr(lineSum.grand)}</p>
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEditLine(line)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-stone-200 px-3 text-xs font-semibold text-stone-700"
                      >
                        <Pencil size={12} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-red-100 px-3 text-xs font-semibold text-red-700"
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                  </div>
                );
              })}
              {!v.lines.length ? <p className="text-sm text-stone-500 text-center py-4">Add at least one product.</p> : null}
            </div>

            {v.lines.length > 0 ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-900 flex justify-between">
                <span>{summary.valid.length} item(s)</span>
                <span>{formatInr(summary.grand)}</span>
              </div>
            ) : null}
          </MobileFormSection>
        ) : null}

        {step === 2 ? (
          <MobileFormSection title="Tax" description="GST calculation basis">
            <MobileFormField label="GST basis" id="gstTreatment">
              <select
                id="gstTreatment"
                className={formSelectClass()}
                value={v.gstTreatment}
                onChange={(e) => form.setField('gstTreatment', e.target.value as SalesFormValues['gstTreatment'])}
              >
                <option value="EXCLUSIVE">Exclusive GST</option>
                <option value="INCLUSIVE">Inclusive GST</option>
              </select>
            </MobileFormField>
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-stone-500">Taxable</span><span className="font-semibold">{formatInr(summary.taxable)}</span></div>
              <div className="flex justify-between"><span className="text-stone-500">GST</span><span className="font-semibold">{formatInr(summary.gst)}</span></div>
              <div className="flex justify-between border-t border-stone-100 pt-2 text-base font-bold text-emerald-900">
                <span>Total</span><span>{formatInr(summary.grand)}</span>
              </div>
            </div>
          </MobileFormSection>
        ) : null}

        {step === 3 ? (
          <MobileFormSection title="Payment" description="How will this bill be paid?">
            <MobileFormField label="Payment mode" id="paymentMode">
              <div className="grid grid-cols-2 gap-2">
                {(['CASH', 'UPI', 'BANK', 'CREDIT'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => form.setField('paymentMode', mode)}
                    className={cn(
                      'min-h-11 rounded-xl border text-sm font-semibold',
                      v.paymentMode === mode
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-stone-200 text-stone-600',
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </MobileFormField>
            {v.paymentMode === 'CREDIT' ? (
              <MobileFormField label="Payment terms (days)" id="paymentTermsDays">
                <input
                  id="paymentTermsDays"
                  type="number"
                  className={formInputClass()}
                  value={v.paymentTermsDays}
                  onChange={(e) => form.setField('paymentTermsDays', e.target.value)}
                />
              </MobileFormField>
            ) : null}
            <MobileFormField label="Vehicle no." id="vehicleNo">
              <input
                id="vehicleNo"
                className={formInputClass()}
                value={v.vehicleNo}
                onChange={(e) => form.setField('vehicleNo', e.target.value)}
                placeholder="For gate pass"
              />
            </MobileFormField>
            <MobileFormField label="Driver name" id="driverName">
              <input
                id="driverName"
                className={formInputClass()}
                value={v.driverName}
                onChange={(e) => form.setField('driverName', e.target.value)}
              />
            </MobileFormField>
          </MobileFormSection>
        ) : null}

        {step === 4 ? (
          <MobileFormSection title="Review" description="Confirm before posting">
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3 text-sm">
              <div>
                <p className="text-2xs uppercase text-stone-400">Customer</p>
                <p className="font-semibold text-stone-900">{v.customerName || 'Walk-in'}</p>
              </div>
              <div>
                <p className="text-2xs uppercase text-stone-400">Items ({summary.valid.length})</p>
                <ul className="mt-1 space-y-1">
                  {summary.valid.map((l) => (
                    <li key={l.key} className="flex justify-between gap-2 text-xs">
                      <span className="truncate">{l.productName}</span>
                      <span className="shrink-0 font-medium">{formatInr(summarizeSale([l], v.gstTreatment).grand)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex justify-between border-t border-stone-100 pt-2">
                <span className="text-stone-500">Payment</span>
                <span className="font-semibold">{v.paymentMode}</span>
              </div>
              <div className="flex justify-between text-lg font-bold text-emerald-900">
                <span>Grand total</span>
                <span>{formatInr(summary.grand)}</span>
              </div>
            </div>
          </MobileFormSection>
        ) : null}

        <MobileFormBottomBar>
          <div className="grid grid-cols-2 gap-2">
            {step > 0 ? (
              <button type="button" onClick={goBack} className="min-h-11 rounded-xl border border-stone-200 text-sm font-semibold">
                Back
              </button>
            ) : <div />}
            {isLast ? (
              <MobileFormActions
                submitLabel="Post bill"
                isSubmitting={createBill.isPending || form.isSubmitting}
              />
            ) : (
              <button type="submit" className="min-h-11 rounded-xl bg-emerald-800 text-sm font-semibold text-white">
                Next
              </button>
            )}
          </div>
        </MobileFormBottomBar>
      </MobileForm>

      <SalesMobileLineEditor
        open={lineEditorOpen}
        onClose={closeLineEditor}
        line={editingLine}
        gstTreatment={v.gstTreatment}
        productOptions={catalog.productOptions}
        catalog={catalog.catalog}
        onSave={saveLine}
      />
    </div>
  );
}
