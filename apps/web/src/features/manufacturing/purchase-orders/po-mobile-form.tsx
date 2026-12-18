'use client';

import { useState } from 'react';
import { MoreVertical, Plus, Trash2 } from 'lucide-react';
import { MobileForm } from '@/components/mobile/forms/MobileForm';
import { MobileFormActions } from '@/components/mobile/forms/MobileFormActions';
import { MobileFormBottomBar } from '@/components/mobile/forms/MobileFormBottomBar';
import { MobileFormField } from '@/components/mobile/forms/MobileFormField';
import { MobileFormSection } from '@/components/mobile/forms/MobileFormSection';
import { MobileFormStepper } from '@/components/mobile/forms/MobileFormStepper';
import { MobilePickerField } from '@/components/mobile/forms/MobilePickerField';
import { formInputClass, formSelectClass } from '@/lib/forms/input-classes';
import { useUnsavedChangesGuard } from '@/lib/forms/use-unsaved-changes-guard';
import { useFormState } from '@/lib/forms/use-form-state';
import { formatInr } from '@/lib/utils';
import { mfgCan } from '@/lib/mfg-permissions';
import { PO_CATEGORIES, PO_FORM_STEPS } from './po-form.types';
import { lineTotal, newPoLine, summarizePo } from './po-form-calculations';
import {
  emptyPoForm,
  validatePoForm,
  validatePoHeaderStep,
  validatePoItemsStep,
} from './po-form-schema';
import { PoMobileLineEditor } from './po-mobile-line-editor';
import { useCreatePurchaseOrder } from './queries/use-create-purchase-order';
import { usePoCatalog } from './queries/use-po-catalog';

const M = '/m/manufacturing/purchase-orders';

export function PoMobileForm() {
  const canCreate = mfgCan('manufacture.po');
  const createPo = useCreatePurchaseOrder(M);
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [editingLine, setEditingLine] = useState<ReturnType<typeof newPoLine> | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const form = useFormState({
    initialValues: emptyPoForm(),
    validate: validatePoForm,
    onSubmit: async (values) => {
      await createPo.mutateAsync(values);
    },
  });

  const catalog = usePoCatalog(form.values.poCategory);
  const v = form.values;
  const summary = summarizePo(v.lines, v.poCategory);
  const isLast = step === PO_FORM_STEPS.length - 1;

  useUnsavedChangesGuard(form.isDirty);

  const goNext = () => {
    if (step === 0) {
      const errors = validatePoHeaderStep(v);
      if (Object.keys(errors).length) {
        setStepError(Object.values(errors)[0] ?? 'Complete header details');
        return;
      }
    }
    if (step === 1) {
      const items = validatePoItemsStep(v);
      if (items.items) {
        setStepError(items.items);
        return;
      }
    }
    setStepError(null);
    setStep((s) => Math.min(s + 1, PO_FORM_STEPS.length - 1));
  };

  const goBack = () => {
    setStepError(null);
    setStep((s) => Math.max(s - 1, 0));
  };

  const openAddItem = () => {
    setEditingLine(newPoLine());
    setEditorOpen(true);
  };

  const openEditItem = (line: typeof v.lines[number]) => {
    setEditingLine(line);
    setEditorOpen(true);
  };

  const saveLine = (line: typeof v.lines[number]) => {
    const exists = v.lines.some((l) => l.key === line.key);
    form.setField(
      'lines',
      exists ? v.lines.map((l) => (l.key === line.key ? line : l)) : [...v.lines, line],
    );
  };

  const removeLine = (key: string) => {
    form.setField('lines', v.lines.filter((l) => l.key !== key));
  };

  const onCategoryChange = (poCategory: typeof v.poCategory) => {
    form.setField('poCategory', poCategory);
    form.setField('lines', []);
  };

  if (!canCreate) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        You do not have permission to create purchase orders.
      </div>
    );
  }

  return (
    <div className="pb-28">
      <MobileFormStepper steps={PO_FORM_STEPS.map((s) => ({ id: s.id, label: s.label }))} current={step} />

      <MobileForm onSubmit={() => (isLast ? form.handleSubmit() : goNext())} className="mt-4 space-y-6">
        {stepError ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {stepError}
          </p>
        ) : null}

        {step === 0 ? (
          <MobileFormSection title="Supplier & delivery">
            <MobileFormField label="PO type" id="poCategory">
              <select
                id="poCategory"
                className={formSelectClass()}
                value={v.poCategory}
                onChange={(e) => onCategoryChange(e.target.value as typeof v.poCategory)}
              >
                {PO_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </MobileFormField>
            <MobileFormField label="Supplier" id="supplierId">
              <MobilePickerField
                id="supplierId"
                label="Supplier"
                value={v.supplierId}
                onChange={(id) => form.setField('supplierId', id)}
                options={[{ value: '', label: 'No supplier' }, ...catalog.vendorOptions]}
                placeholder="Search supplier…"
                searchPlaceholder="Search vendors…"
              />
            </MobileFormField>
            <MobileFormField label="Warehouse" required id="warehouseId">
              <MobilePickerField
                id="warehouseId"
                label="Warehouse"
                value={v.warehouseId}
                onChange={(id) => form.setField('warehouseId', id)}
                options={catalog.warehouseOptions}
                placeholder="Select warehouse…"
                searchPlaceholder="Search warehouses…"
                error={form.fieldError('warehouseId')}
              />
            </MobileFormField>
            <MobileFormField label="PO date" required id="orderDate">
              <input
                id="orderDate"
                type="date"
                className={formInputClass(Boolean(form.fieldError('orderDate')))}
                value={v.orderDate}
                onChange={(e) => form.setField('orderDate', e.target.value)}
              />
            </MobileFormField>
            <MobileFormField label="Advance (₹)" id="advanceAmount">
              <input
                id="advanceAmount"
                type="number"
                min="0"
                className={formInputClass()}
                value={v.advanceAmount}
                onChange={(e) => form.setField('advanceAmount', e.target.value)}
                placeholder="Optional"
              />
            </MobileFormField>
            <MobileFormField label="Notes" id="notes">
              <textarea
                id="notes"
                rows={2}
                className={formInputClass()}
                value={v.notes}
                onChange={(e) => form.setField('notes', e.target.value)}
              />
            </MobileFormField>
          </MobileFormSection>
        ) : null}

        {step === 1 ? (
          <MobileFormSection title="Items">
            <div className="space-y-3">
              {v.lines.map((line) => (
                <div key={line.key} className="rounded-2xl border border-stone-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-stone-900">{line.productName || 'Unnamed item'}</p>
                      {v.poCategory === 'HONEY_PROCUREMENT' ? (
                        <p className="text-xs text-stone-500">
                          {line.cansOrdered || '—'} cans · {line.estKgPerCan || '—'} kg/can · ₹{line.rate || '—'}/kg
                        </p>
                      ) : (
                        <p className="text-xs text-stone-500">
                          Qty {line.quantity || '—'} · Rate ₹{line.rate || '—'}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEditItem(line)}
                        className="min-h-11 min-w-11 text-stone-500"
                        aria-label="Edit item"
                      >
                        <MoreVertical size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        className="min-h-11 min-w-11 text-stone-500"
                        aria-label="Remove item"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-emerald-900">
                    Total {formatInr(lineTotal(line, v.poCategory))}
                  </p>
                </div>
              ))}
              {!v.lines.length ? (
                <p className="text-sm text-stone-500">Add at least one product to continue.</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={openAddItem}
              className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-stone-200 text-sm font-semibold text-stone-700"
            >
              <Plus size={16} /> Add item
            </button>
          </MobileFormSection>
        ) : null}

        {step === 2 ? (
          <MobileFormSection title="Review">
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2 text-sm">
              <p><span className="text-stone-500">Type:</span> {PO_CATEGORIES.find((c) => c.id === v.poCategory)?.label}</p>
              <p><span className="text-stone-500">Supplier:</span> {catalog.vendorOptions.find((o) => o.value === v.supplierId)?.label ?? '—'}</p>
              <p><span className="text-stone-500">Warehouse:</span> {catalog.warehouseOptions.find((o) => o.value === v.warehouseId)?.label ?? '—'}</p>
              <p><span className="text-stone-500">Date:</span> {v.orderDate}</p>
              <p><span className="text-stone-500">Items:</span> {summary.valid.length}</p>
              <p className="text-lg font-bold text-emerald-900">PO total {formatInr(summary.grandTotal)}</p>
            </div>
            <p className="text-xs text-stone-500">
              Saved as DRAFT. Submit for L1/L2 approval from the PO list after saving.
            </p>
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
                submitLabel="Save PO"
                isSubmitting={createPo.isPending || form.isSubmitting}
              />
            ) : (
              <button type="submit" className="min-h-11 rounded-xl bg-emerald-800 text-sm font-semibold text-white">
                Next
              </button>
            )}
          </div>
        </MobileFormBottomBar>
      </MobileForm>

      <PoMobileLineEditor
        open={editorOpen}
        onClose={() => { setEditorOpen(false); setEditingLine(null); }}
        poCategory={v.poCategory}
        line={editingLine}
        productOptions={catalog.productOptions}
        eligibleProducts={catalog.eligibleProducts}
        onSave={saveLine}
      />
    </div>
  );
}
