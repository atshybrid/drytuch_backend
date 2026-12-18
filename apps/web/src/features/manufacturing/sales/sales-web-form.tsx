'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { WebForm } from '@/components/web/forms/WebForm';
import { WebFormActions } from '@/components/web/forms/WebFormActions';
import { WebFormField } from '@/components/web/forms/WebFormField';
import { WebFormPage } from '@/components/web/forms/WebFormPage';
import { WebFormSection } from '@/components/web/forms/WebFormSection';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { formInputClass, formSelectClass } from '@/lib/forms/input-classes';
import { useFormState } from '@/lib/forms/use-form-state';
import { MfgResponsiveTable } from '@/components/manufacturing/manufacturing-ui';
import { formatInr } from '@/lib/utils';
import {
  newSalesLine,
  salesLineFromCatalog,
  summarizeSale,
} from './sales-form-calculations';
import { emptySalesForm, validateSalesForm } from './sales-form-schema';
import type { SalesFormValues } from './sales-form.types';
import { useCreateSupplyBill } from './queries/use-create-supply-bill';
import { useSalesFormCatalog } from './queries/use-sales-form-catalog';

export function SalesWebForm() {
  const catalog = useSalesFormCatalog();
  const createBill = useCreateSupplyBill();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useFormState<SalesFormValues>({
    initialValues: emptySalesForm(),
    validate: validateSalesForm,
    onSubmit: async (values) => {
      setFormError(null);
      await createBill.mutateAsync(values);
    },
  });

  const v = form.values;
  const summary = summarizeSale(v.lines, v.gstTreatment);

  const addProduct = (variantId: string) => {
    const item = catalog.catalog.find((c) => c.variantId === variantId);
    if (!item) return;
    form.setField('lines', [...v.lines, salesLineFromCatalog(item)]);
  };

  const updateLine = (key: string, patch: Partial<SalesFormValues['lines'][number]>) => {
    form.setField(
      'lines',
      v.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)),
    );
  };

  const removeLine = (key: string) => {
    form.setField('lines', v.lines.filter((l) => l.key !== key));
  };

  const onCustomerChange = (partnerId: string) => {
    form.setField('partnerId', partnerId);
    const customer = catalog.customers.find((c) => c.id === partnerId);
    if (customer) {
      form.setField('customerName', customer.displayName);
      if (customer.paymentTermsDays) form.setField('paymentTermsDays', String(customer.paymentTermsDays));
      if (customer.partnerKind === 'b2c_customer') {
        form.setField('saleChannel', 'B2C');
        form.setField('paymentMode', 'CASH');
      } else if (customer.partnerKind === 'b2b_customer') {
        form.setField('saleChannel', 'B2B');
        form.setField('paymentMode', 'CREDIT');
      }
    }
  };

  const handleSubmit = () => {
    const errors = form.validateAll();
    if (Object.keys(errors).length) {
      setFormError(Object.values(errors)[0] ?? 'Please fix the highlighted fields');
      form.handleSubmit();
      return;
    }
    form.handleSubmit();
  };

  return (
    <WebFormPage
      eyebrow="Sales"
      title="New supply bill"
      subtitle="Structured invoice entry with line items and GST summary"
      breadcrumb={[
        { label: 'Sales', href: '/manufacturing/sales' },
        { label: 'Create' },
      ]}
    >
      <div className="grid gap-6 xl:grid-cols-[1fr_18rem]">
        <WebForm onSubmit={handleSubmit} className="space-y-5">
          {formError ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {formError}
            </p>
          ) : null}

          <WebFormSection title="Customer" description="Registered partner or walk-in bill name">
            <WebFormField label="Customer" id="partnerId">
              <WebSearchSelect
                id="partnerId"
                value={v.partnerId}
                onChange={onCustomerChange}
                options={[{ value: '', label: 'Walk-in customer' }, ...catalog.customerOptions]}
                placeholder="Walk-in customer"
                searchPlaceholder="Search customers…"
                loading={catalog.isLoading}
              />
            </WebFormField>
            <WebFormField label="Bill name" required error={form.fieldError('customerName')} id="customerName">
              <input
                id="customerName"
                className={formInputClass(Boolean(form.fieldError('customerName')))}
                value={v.customerName}
                onChange={(e) => form.setField('customerName', e.target.value)}
              />
            </WebFormField>
            <WebFormField label="Warehouse" id="warehouseId">
              <WebSearchSelect
                id="warehouseId"
                value={v.warehouseId}
                onChange={(val) => form.setField('warehouseId', val)}
                options={catalog.warehouseOptions}
                placeholder="Default warehouse"
              />
            </WebFormField>
          </WebFormSection>

          <WebFormSection title="Line items" description="Add products from stock" columns={1}>
            <WebFormField label="Add product" id="addProduct">
              <WebSearchSelect
                id="addProduct"
                value=""
                onChange={addProduct}
                options={catalog.productOptions}
                placeholder="Search product / SKU…"
                searchPlaceholder="Search products…"
                loading={catalog.isLoading}
              />
            </WebFormField>

            {v.lines.length ? (
              <MfgResponsiveTable>
                <table className="w-full text-sm">
                  <thead className="bg-emerald-50/80 text-left text-xs uppercase text-emerald-900">
                    <tr>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">Qty</th>
                      <th className="px-3 py-2">Rate</th>
                      <th className="px-3 py-2">GST</th>
                      <th className="px-3 py-2">Total</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {v.lines.map((line) => (
                      <tr key={line.key} className="border-t border-stone-100">
                        <td className="px-3 py-2">
                          <p className="font-medium">{line.productName}</p>
                          <p className="text-xs text-stone-500">{line.sku}</p>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            className={formInputClass()}
                            value={line.qty}
                            onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            className={formInputClass()}
                            value={line.rate}
                            onChange={(e) => updateLine(line.key, { rate: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2 tabular-nums">{line.gstPercent}%</td>
                        <td className="px-3 py-2 tabular-nums font-medium">
                          {formatInr(summarizeSale([line], v.gstTreatment).grand)}
                        </td>
                        <td className="px-3 py-2">
                          <button type="button" onClick={() => removeLine(line.key)} className="min-h-10 min-w-10 text-stone-500">
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </MfgResponsiveTable>
            ) : (
              <p className="text-sm text-stone-500">No items yet. Search and add a product above.</p>
            )}
          </WebFormSection>

          <WebFormSection title="Tax & payment">
            <WebFormField label="GST basis" id="gstTreatment">
              <select
                id="gstTreatment"
                className={formSelectClass()}
                value={v.gstTreatment}
                onChange={(e) => form.setField('gstTreatment', e.target.value as SalesFormValues['gstTreatment'])}
              >
                <option value="EXCLUSIVE">Exclusive GST</option>
                <option value="INCLUSIVE">Inclusive GST</option>
              </select>
            </WebFormField>
            <WebFormField label="Payment mode" id="paymentMode">
              <select
                id="paymentMode"
                className={formSelectClass()}
                value={v.paymentMode}
                onChange={(e) => form.setField('paymentMode', e.target.value as SalesFormValues['paymentMode'])}
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK">Bank</option>
                <option value="CREDIT">Credit (B2B)</option>
              </select>
            </WebFormField>
            {v.paymentMode === 'CREDIT' ? (
              <WebFormField label="Payment terms (days)" error={form.fieldError('paymentTermsDays')} id="paymentTermsDays">
                <input
                  id="paymentTermsDays"
                  type="number"
                  className={formInputClass(Boolean(form.fieldError('paymentTermsDays')))}
                  value={v.paymentTermsDays}
                  onChange={(e) => form.setField('paymentTermsDays', e.target.value)}
                />
              </WebFormField>
            ) : null}
          </WebFormSection>

          <WebFormActions
            onCancel={() => window.history.back()}
            submitLabel="Post supply bill"
            isSubmitting={createBill.isPending || form.isSubmitting}
          />
        </WebForm>

        <aside className="xl:sticky xl:top-24 h-fit rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">Summary</h3>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-stone-500">Items</dt><dd>{summary.valid.length}</dd></div>
            <div className="flex justify-between"><dt className="text-stone-500">Taxable</dt><dd className="tabular-nums">{formatInr(summary.taxable)}</dd></div>
            <div className="flex justify-between"><dt className="text-stone-500">GST</dt><dd className="tabular-nums">{formatInr(summary.gst)}</dd></div>
            <div className="flex justify-between border-t border-stone-100 pt-2 text-base font-bold">
              <dt>Grand total</dt>
              <dd className="tabular-nums text-emerald-900">{formatInr(summary.grand)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </WebFormPage>
  );
}
