'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgLoadingPanel,
  MfgPageHeader,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';
import { cn, formatInr } from '@/lib/utils';

type CouponKind = 'staff' | 'customer';
type DiscountValueMode = 'percent' | 'amount';

export default function RetailDiscountCodesPage() {
  const qc = useQueryClient();
  const [kind, setKind] = useState<CouponKind>('customer');
  const [valueMode, setValueMode] = useState<DiscountValueMode>('percent');
  const [percent, setPercent] = useState('10');
  const [amount, setAmount] = useState('50');
  const [mobile, setMobile] = useState('');
  const [name, setName] = useState('');
  const [branchId, setBranchId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [maxUses, setMaxUses] = useState('1');

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const branches = (branchesQ.data?.branches ?? []) as Array<{ id: string; name: string; code: string }>;

  const employeesQ = useQuery({
    queryKey: ['mfg-hrm-employees-discount'],
    queryFn: () => manufacturingApi.employees(true),
  });
  const employees = (employeesQ.data?.employees ?? []) as Array<{
    id: string;
    fullName: string;
    employeeCode: string;
  }>;

  const codesQ = useQuery({
    queryKey: ['mfg-retail-discount-codes', branchId],
    queryFn: () =>
      manufacturingApi.listRetailDiscountCodes({
        branchId: branchId || undefined,
        includeUsed: true,
      }),
  });

  const createM = useMutation({
    mutationFn: () => {
      const digits = mobile.replace(/\D/g, '').slice(-10);
      return manufacturingApi.createRetailDiscountCode({
        discountPercent: valueMode === 'percent' ? Number(percent) : undefined,
        discountAmount: valueMode === 'amount' ? Number(amount) : undefined,
        customerMobile: kind === 'customer' && digits.length === 10 ? digits : undefined,
        customerName: kind === 'customer' ? name.trim() || undefined : undefined,
        retailBranchId: branchId || undefined,
        employeeId: kind === 'staff' && employeeId ? employeeId : undefined,
        maxUses: Number(maxUses) || 1,
      });
    },
    onSuccess: (data) => {
      const code = (data as { code?: { code?: string } })?.code?.code;
      toast.success(code ? `Code created: ${code}` : 'Discount code created');
      void qc.invalidateQueries({ queryKey: ['mfg-retail-discount-codes'] });
      setMobile('');
      setName('');
      if (kind === 'staff') setEmployeeId('');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const codes = (codesQ.data?.codes ?? []) as Array<Record<string, unknown>>;

  const mobile10 = mobile.replace(/\D/g, '').slice(-10);
  const mobileOk = mobile10.length === 10;
  const percentOk = Number(percent) > 0 && Number(percent) <= 100;
  const amountOk = Number(amount) > 0;
  const valueOk = valueMode === 'percent' ? percentOk : amountOk;
  const canCreate =
    valueOk && (kind === 'staff' ? Boolean(employeeId) : mobileOk);

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <MfgPageHeader
        title="Discount coupons"
        subtitle="Create staff POS coupons or customer-targeted codes (mobile) for branch / mobile sale"
      />

      <MfgCard>
        <h2 className="text-lg font-semibold text-stone-900 mb-4">Create coupon</h2>

        <div className="mb-4 flex flex-wrap gap-2">
          {(
            [
              { id: 'customer' as const, label: 'Customer coupon', hint: 'Target mobile at POS' },
              { id: 'staff' as const, label: 'Staff coupon', hint: 'Only assigned biller/manager' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setKind(t.id)}
              className={cn(
                'rounded-xl border px-4 py-2 text-left text-sm transition-colors',
                kind === t.id
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50',
              )}
            >
              <span className="font-semibold">{t.label}</span>
              <span className="mt-0.5 block text-xs text-stone-500">{t.hint}</span>
            </button>
          ))}
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {(
            [
              { id: 'percent' as const, label: 'Discount %', hint: 'Off bill total' },
              { id: 'amount' as const, label: 'Flat ₹ amount', hint: 'Fixed rupees off' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setValueMode(t.id)}
              className={cn(
                'rounded-xl border px-4 py-2 text-left text-sm transition-colors',
                valueMode === t.id
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50',
              )}
            >
              <span className="font-semibold">{t.label}</span>
              <span className="mt-0.5 block text-xs text-stone-500">{t.hint}</span>
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {valueMode === 'percent' ? (
            <MfgField label="Discount %" hint="1–100">
              <MfgInput
                type="number"
                min={1}
                max={100}
                step="0.5"
                value={percent}
                onChange={(e) => setPercent(e.target.value)}
                inputMode="decimal"
              />
            </MfgField>
          ) : (
            <MfgField label="Discount amount (₹)" hint="Flat off the bill total">
              <MfgInput
                type="number"
                min={1}
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
              />
            </MfgField>
          )}
          <MfgField label="Max uses" hint="1 = one-time code">
            <MfgInput
              type="number"
              min={1}
              max={9999}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
            />
          </MfgField>

          {kind === 'staff' ? (
            <div className="sm:col-span-2">
              <MfgField label="Assign to employee" hint="Only this person can apply on mobile POS">
                <MfgSelect value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                  <option value="">Select employee…</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.employeeCode} — {emp.fullName}
                    </option>
                  ))}
                </MfgSelect>
              </MfgField>
            </div>
          ) : (
            <>
              <MfgField label="Customer mobile" hint="Required — 10 digits; must match at billing">
                <MfgInput
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(-10))}
                  placeholder="10-digit mobile"
                  inputMode="numeric"
                  autoComplete="tel"
                />
              </MfgField>
              <MfgField label="Customer name" hint="Optional display name">
                <MfgInput
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Shop / person name"
                />
              </MfgField>
            </>
          )}

          <div className="sm:col-span-2">
            <MfgField label="Limit to branch" hint="Leave all branches if empty">
              <MfgSelect value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">All branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </MfgSelect>
            </MfgField>
          </div>
        </div>

        <MfgBtn className="mt-4" onClick={() => createM.mutate()} disabled={createM.isPending || !canCreate}>
          Generate code
        </MfgBtn>
        {!canCreate ? (
          <p className="mt-2 text-xs text-amber-800">
            {kind === 'customer'
              ? !valueOk
                ? `Enter a valid discount ${valueMode === 'percent' ? '% (1–100)' : '₹ amount'}.`
                : !mobileOk
                  ? 'Enter the customer’s 10-digit mobile (numbers only).'
                  : null
              : !valueOk
                ? `Enter a valid discount ${valueMode === 'percent' ? '%' : '₹ amount'}.`
                : 'Select an employee for this staff coupon.'}
          </p>
        ) : null}
      </MfgCard>

      <MfgCard>
        <h2 className="text-lg font-semibold text-stone-900 mb-4">Issued codes</h2>
        {codesQ.isLoading ? <MfgLoadingPanel /> : null}
        <ul className="divide-y divide-stone-100">
          {codes.map((c) => {
            const used = Number(c.useCount ?? 0);
            const max = Number(c.maxUses ?? 1);
            const active = used < max;
            const flat = c.discountAmount != null ? Number(c.discountAmount) : 0;
            const pct = Number(c.discountPercent ?? 0);
            const offLabel = flat > 0 ? `${formatInr(flat)} off` : `${pct}% off`;
            return (
              <li key={String(c.id)} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <span className="font-mono font-bold text-emerald-900">{String(c.code)}</span>
                  <span className="ml-2 text-stone-600">{offLabel}</span>
                  {c.employeeId ? (
                    <span className="ml-2 rounded bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-900">
                      Staff
                    </span>
                  ) : (
                    <span className="ml-2 rounded bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-900">
                      Customer
                    </span>
                  )}
                  {c.customerName ? <span className="ml-2 text-stone-500">· {String(c.customerName)}</span> : null}
                  {c.customerMobile ? <span className="ml-1 text-stone-500">({String(c.customerMobile)})</span> : null}
                </div>
                <span className={active ? 'font-semibold text-emerald-700' : 'text-stone-400'}>
                  {active ? `${used}/${max} used` : 'Exhausted'}
                </span>
              </li>
            );
          })}
        </ul>
        {!codes.length && !codesQ.isLoading ? <p className="text-sm text-stone-500">No codes yet.</p> : null}
      </MfgCard>
    </div>
  );
}
