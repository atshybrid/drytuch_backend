'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { WebForm } from '@/components/web/forms/WebForm';
import { WebFormActions } from '@/components/web/forms/WebFormActions';
import { WebFormField } from '@/components/web/forms/WebFormField';
import { WebFormPage } from '@/components/web/forms/WebFormPage';
import { WebFormSection } from '@/components/web/forms/WebFormSection';
import { WebSearchSelect } from '@/components/web/forms/WebSearchSelect';
import { formInputClass, formSelectClass } from '@/lib/forms/input-classes';
import { confirmDiscardChanges, useUnsavedChangesGuard } from '@/lib/forms/use-unsaved-changes-guard';
import { useFormState } from '@/lib/forms/use-form-state';
import { mfgCan } from '@/lib/mfg-permissions';
import { PO_CATEGORIES } from './po-form.types';
import { summarizePo } from './po-form-calculations';
import {
  emptyPoForm,
  validatePoForm,
  validatePoItemsStep,
} from './po-form-schema';
import { PoLineItemsEditor } from './po-line-items-editor';
import { PoTotalsPanel } from './po-totals-panel';
import { useCreatePurchaseOrder } from './queries/use-create-purchase-order';
import { usePoCatalog } from './queries/use-po-catalog';

export function PoWebForm() {
  const router = useRouter();
  const canCreate = mfgCan('manufacture.po');
  const createPo = useCreatePurchaseOrder();
  const [formError, setFormError] = useState<string | null>(null);
  const [itemsError, setItemsError] = useState<string | null>(null);

  const form = useFormState({
    initialValues: emptyPoForm(),
    validate: validatePoForm,
    onSubmit: async (values) => {
      setFormError(null);
      setItemsError(null);
      await createPo.mutateAsync(values);
    },
  });

  const catalog = usePoCatalog(form.values.poCategory);
  const summary = summarizePo(form.values.lines, form.values.poCategory);

  useUnsavedChangesGuard(form.isDirty);

  const onCategoryChange = (poCategory: typeof form.values.poCategory) => {
    form.setField('poCategory', poCategory);
    form.setField('lines', []);
  };

  const handleSubmit = () => {
    const headerErrors = validatePoForm(form.values);
    const itemErrors = validatePoItemsStep(form.values);
    if (itemErrors.items) {
      setItemsError(itemErrors.items);
      setFormError(itemErrors.items);
      return;
    }
    if (Object.keys(headerErrors).length) {
      setFormError(Object.values(headerErrors)[0] ?? 'Please fix the highlighted fields');
      form.handleSubmit();
      return;
    }
    setFormError(null);
    setItemsError(null);
    form.handleSubmit();
  };

  const handleCancel = () => {
    if (!confirmDiscardChanges(form.isDirty)) return;
    router.push('/manufacturing/purchase-orders');
  };

  if (!canCreate) {
    return (
      <WebFormPage title="New purchase order" subtitle="Procurement">
        <p className="text-sm text-stone-600">You do not have permission to create purchase orders.</p>
      </WebFormPage>
    );
  }

  return (
    <WebFormPage
      eyebrow="Procurement"
      title="New purchase order"
      subtitle="Supplier, warehouse, and line items — saved as DRAFT until submitted"
      breadcrumb={[
        { label: 'Dashboard', href: '/manufacturing' },
        { label: 'Purchase orders', href: '/manufacturing/purchase-orders' },
        { label: 'New' },
      ]}
    >
      <div className="grid gap-6 xl:grid-cols-[1fr_18rem]">
        <WebForm onSubmit={handleSubmit} className="space-y-5">
          {formError ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {formError}
            </p>
          ) : null}

          <WebFormSection title="Supplier & delivery" description="Header details for this PO">
            <WebFormField label="PO type" id="poCategory">
              <select
                id="poCategory"
                className={formSelectClass()}
                value={form.values.poCategory}
                onChange={(e) => onCategoryChange(e.target.value as typeof form.values.poCategory)}
              >
                {PO_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </WebFormField>
            <WebFormField label="Supplier / farmer" id="supplierId">
              <WebSearchSelect
                id="supplierId"
                value={form.values.supplierId}
                onChange={(v) => form.setField('supplierId', v)}
                options={[{ value: '', label: 'No supplier selected' }, ...catalog.vendorOptions]}
                placeholder="Select vendor…"
                searchPlaceholder="Search suppliers…"
                loading={catalog.isLoading}
              />
            </WebFormField>
            <WebFormField
              label="Deliver to warehouse"
              required
              id="warehouseId"
              error={form.fieldError('warehouseId')}
            >
              <WebSearchSelect
                id="warehouseId"
                value={form.values.warehouseId}
                onChange={(v) => form.setField('warehouseId', v)}
                options={catalog.warehouseOptions}
                placeholder="Select warehouse…"
                searchPlaceholder="Search warehouses…"
                loading={catalog.isLoading}
                error={Boolean(form.fieldError('warehouseId'))}
              />
            </WebFormField>
            <WebFormField label="PO date" required id="orderDate" error={form.fieldError('orderDate')}>
              <input
                id="orderDate"
                type="date"
                className={formInputClass(Boolean(form.fieldError('orderDate')))}
                value={form.values.orderDate}
                onChange={(e) => form.setField('orderDate', e.target.value)}
              />
            </WebFormField>
            <WebFormField label="Advance payment (₹)" id="advanceAmount" error={form.fieldError('advanceAmount')}>
              <input
                id="advanceAmount"
                type="number"
                min="0"
                className={formInputClass(Boolean(form.fieldError('advanceAmount')))}
                value={form.values.advanceAmount}
                onChange={(e) => form.setField('advanceAmount', e.target.value)}
                placeholder="Optional"
              />
            </WebFormField>
          </WebFormSection>

          <WebFormSection title="Items">
            <PoLineItemsEditor
              poCategory={form.values.poCategory}
              lines={form.values.lines}
              productOptions={catalog.productOptions}
              eligibleProducts={catalog.eligibleProducts}
              onChange={(lines) => form.setField('lines', lines)}
              itemsError={itemsError ?? undefined}
            />
          </WebFormSection>

          <WebFormSection title="Additional information">
            <WebFormField label="Notes" id="notes">
              <textarea
                id="notes"
                rows={3}
                className={formInputClass()}
                value={form.values.notes}
                onChange={(e) => form.setField('notes', e.target.value)}
                placeholder="Internal notes for procurement team"
              />
            </WebFormField>
          </WebFormSection>

          <WebFormActions
            onCancel={handleCancel}
            submitLabel={createPo.isPending ? 'Saving…' : 'Save PO'}
            isSubmitting={createPo.isPending || form.isSubmitting}
          />
        </WebForm>

        <PoTotalsPanel subtotal={summary.grandTotal} lineCount={summary.valid.length} />
      </div>
    </WebFormPage>
  );
}
