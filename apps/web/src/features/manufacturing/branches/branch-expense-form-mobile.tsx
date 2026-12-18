'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, ImageIcon, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { getApiUrl } from '@/lib/api/config';
import { cn } from '@/lib/utils';
import { MobileFormBottomBar } from '@/components/mobile/forms/MobileFormBottomBar';

export function BranchExpenseFormMobile({
  branchId,
  onClose,
  onSaved,
}: {
  branchId: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [form, setForm] = useState({
    categoryId: '',
    amount: '',
    vendorName: '',
    description: '',
    paidVia: 'CASH' as 'CASH' | 'UPI' | 'BANK',
    expenseDate: todayIst,
  });

  const catQ = useQuery({
    queryKey: ['mfg-expense-categories'],
    queryFn: () => manufacturingApi.expenseCategories(),
  });
  const categories = catQ.data?.categories ?? [];

  useEffect(() => {
    if (categories.length && !form.categoryId) {
      setForm((f) => ({ ...f, categoryId: categories[0].id }));
    }
  }, [categories, form.categoryId]);

  useEffect(() => {
    if (!receiptFile) {
      setReceiptPreview(null);
      return;
    }
    const url = URL.createObjectURL(receiptFile);
    setReceiptPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [receiptFile]);

  const saveM = useMutation({
    mutationFn: async () => {
      let receipt: { url: string; fileName: string } | null = null;
      if (receiptFile) {
        receipt = await manufacturingApi.uploadExpenseReceipt(receiptFile);
      }
      return manufacturingApi.createExpense({
        categoryId: form.categoryId,
        expenseDate: form.expenseDate,
        amount: Number(form.amount),
        vendorName: form.vendorName || undefined,
        description: form.description || undefined,
        paidVia: form.paidVia,
        retailBranchId: branchId,
        receiptUrl: receipt?.url,
        receiptFileName: receipt?.fileName,
      });
    },
    onSuccess: (res) => {
      toast.success((res as { message?: string }).message ?? 'Expense submitted');
      qc.invalidateQueries({ queryKey: ['mfg-branch-expenses', branchId] });
      onSaved?.();
      onClose();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed to save'),
  });

  const pickFile = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      toast.error('Use a photo (JPG/PNG) or PDF');
      return;
    }
    setReceiptFile(file);
  };

  const canSave = form.categoryId && Number(form.amount) > 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-stone-50">
      <div className="flex items-center justify-between border-b border-stone-200 bg-white px-4 py-3 pt-safe">
        <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-100">
          <X size={20} />
        </button>
        <h2 className="text-base font-bold text-stone-900">Add expense</h2>
        <div className="w-10" />
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 pb-32">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-2">Category</p>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setForm({ ...form, categoryId: c.id })}
                className={cn(
                  'rounded-full px-3.5 py-2 text-sm font-medium transition',
                  form.categoryId === c.id
                    ? 'bg-emerald-800 text-white'
                    : 'bg-white text-stone-700 ring-1 ring-stone-200',
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wide text-stone-500">Amount ₹</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            placeholder="0"
            className="mt-1.5 w-full rounded-2xl border-0 bg-white px-4 py-4 text-3xl font-bold tabular-nums shadow-sm ring-1 ring-stone-200 outline-none focus:ring-2 focus:ring-emerald-600/40"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-stone-500">Date</span>
            <input
              type="date"
              value={form.expenseDate}
              onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
              className="mt-1.5 w-full rounded-xl border-0 bg-white px-3 py-3 text-sm shadow-sm ring-1 ring-stone-200 outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-stone-500">Vendor</span>
            <input
              value={form.vendorName}
              onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
              placeholder="Rent, fuel…"
              className="mt-1.5 w-full rounded-xl border-0 bg-white px-3 py-3 text-sm shadow-sm ring-1 ring-stone-200 outline-none"
            />
          </label>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-2">Paid via</p>
          <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-stone-100">
            {(['CASH', 'UPI', 'BANK'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setForm({ ...form, paidVia: mode })}
                className={cn(
                  'rounded-xl py-2.5 text-sm font-bold transition',
                  form.paidVia === mode ? 'bg-white text-emerald-900 shadow-sm' : 'text-stone-500',
                )}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wide text-stone-500">Note</span>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            rows={2}
            placeholder="What was this for?"
            className="mt-1.5 w-full rounded-xl border-0 bg-white px-3 py-3 text-sm resize-none shadow-sm ring-1 ring-stone-200 outline-none"
          />
        </label>

        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-2">Proof photo / bill</p>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,.pdf"
            capture="environment"
            className="hidden"
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
          {receiptPreview ? (
            <div className="relative rounded-2xl overflow-hidden ring-1 ring-stone-200 bg-white">
              {receiptFile?.type.startsWith('image/') ? (
                <img src={receiptPreview} alt="Receipt" className="w-full max-h-48 object-cover" />
              ) : (
                <div className="flex items-center gap-3 p-4">
                  <ImageIcon size={24} className="text-stone-400" />
                  <span className="text-sm text-stone-700 truncate">{receiptFile?.name}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setReceiptFile(null);
                  if (fileRef.current) fileRef.current.value = '';
                }}
                className="absolute right-2 top-2 rounded-full bg-black/50 p-1.5 text-white"
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50 py-6 text-emerald-900 active:bg-emerald-100"
              >
                <Camera size={28} />
                <span className="text-sm font-semibold">Take photo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (fileRef.current) {
                    fileRef.current.removeAttribute('capture');
                    fileRef.current.click();
                    fileRef.current.setAttribute('capture', 'environment');
                  }
                }}
                className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-white py-6 text-stone-700 active:bg-stone-50"
              >
                <ImageIcon size={28} />
                <span className="text-sm font-semibold">From gallery</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <MobileFormBottomBar className="!bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] border-0 bg-transparent shadow-none backdrop-blur-none">
        <div className="rounded-2xl border border-stone-200/80 bg-white/95 p-2 shadow-lg backdrop-blur-md">
          <button
            type="button"
            disabled={!canSave || saveM.isPending}
            onClick={() => saveM.mutate()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 py-3.5 text-base font-bold text-white disabled:opacity-40"
          >
            {saveM.isPending ? <Loader2 size={20} className="animate-spin" /> : null}
            {saveM.isPending ? 'Saving…' : 'Submit expense'}
          </button>
        </div>
      </MobileFormBottomBar>
    </div>
  );
}

export function expenseReceiptHref(receiptUrl?: string | null) {
  if (!receiptUrl) return null;
  if (receiptUrl.startsWith('http')) return receiptUrl;
  return `${getApiUrl()}${receiptUrl}`;
}
