'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import {
  getMfgLegalEntityId,
  isMfgLegalEntityScopeLocked,
} from '@/lib/mfg-permissions';
import {
  MfgBtn,
  MfgCard,
  MfgField,
  MfgInput,
  MfgSelect,
} from '@/components/manufacturing/manufacturing-ui';

type Props = {
  defaultDirection?: 'IN' | 'OUT';
  defaultRetailBranchId?: string;
  lockBranch?: boolean;
  defaultAmount?: string;
  defaultNarration?: string;
  defaultLegalEntityId?: string;
  onSuccess?: () => void;
};

export function TreasuryVoucherForm({
  defaultDirection = 'IN',
  defaultRetailBranchId = '',
  lockBranch = false,
  defaultAmount = '',
  defaultNarration = '',
  defaultLegalEntityId = '',
  onSuccess,
}: Props) {
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const scopedEntity = getMfgLegalEntityId();
  const entityLocked = isMfgLegalEntityScopeLocked();
  const urlAmount = searchParams.get('amount')?.trim() ?? '';
  const urlNarration = searchParams.get('narration')?.trim() ?? '';
  const urlEntity = searchParams.get('legalEntityId')?.trim() ?? '';

  const [form, setForm] = useState({
    direction: defaultDirection,
    account: 'CASH' as 'CASH' | 'BANK' | 'UPI',
    amount: defaultAmount || urlAmount,
    narration: defaultNarration || urlNarration,
    entryDate: new Date().toISOString().slice(0, 10),
    retailBranchId: defaultRetailBranchId,
    legalEntityId: defaultLegalEntityId || urlEntity || scopedEntity || '',
    bankAccountId: '',
  });

  useEffect(() => {
    if (urlAmount || urlNarration || urlEntity) {
      setForm((f) => ({
        ...f,
        amount: urlAmount || f.amount,
        narration: urlNarration || f.narration,
        legalEntityId: urlEntity || f.legalEntityId,
        direction: searchParams.get('dir') === 'OUT' ? 'OUT' : f.direction,
      }));
    }
  }, [urlAmount, urlNarration, urlEntity, searchParams]);

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches', 'ACTIVE'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const banksQ = useQuery({
    queryKey: ['mfg-bank-accounts'],
    queryFn: () => manufacturingApi.listTreasuryBankAccounts(),
    enabled: form.account === 'BANK',
  });
  const entitiesQ = useQuery({
    queryKey: ['mfg-legal-entities'],
    queryFn: manufacturingApi.orgLegalEntities,
    enabled: !entityLocked,
  });

  const branches = useMemo(() => {
    const all = (branchesQ.data?.branches ?? []) as Array<{
      id: string;
      name: string;
      code: string;
      legalEntityId?: string | null;
    }>;
    const entityId = entityLocked ? scopedEntity : form.legalEntityId || scopedEntity;
    if (!entityId) return all;
    return all.filter((b) => !b.legalEntityId || b.legalEntityId === entityId);
  }, [branchesQ.data?.branches, entityLocked, scopedEntity, form.legalEntityId]);
  const banks = (banksQ.data?.accounts ?? []) as Array<{ id: string; label: string; bankName: string }>;

  const saveM = useMutation({
    mutationFn: () => {
      const amount = Number(form.amount.replace(/,/g, ''));
      if (!amount || amount <= 0) throw new Error('Enter a valid amount');
      if (!form.narration.trim()) throw new Error('Narration is required');
      return manufacturingApi.createTreasuryVoucher({
        direction: form.direction,
        account: form.account,
        amount,
        narration: form.narration.trim(),
        entryDate: form.entryDate,
        retailBranchId: form.retailBranchId || undefined,
        legalEntityId: entityLocked ? scopedEntity : form.legalEntityId || undefined,
        bankAccountId: form.account === 'BANK' ? form.bankAccountId || undefined : undefined,
      });
    },
    onSuccess: async () => {
      toast.success(form.direction === 'IN' ? 'Receipt posted' : 'Payment posted');
      setForm((f) => ({ ...f, amount: '', narration: '' }));
      await qc.invalidateQueries({ queryKey: ['mfg-daybook'] });
      await qc.invalidateQueries({ queryKey: ['mfg-cash-ledger'] });
      await qc.invalidateQueries({ queryKey: ['mfg-treasury-movements'] });
      onSuccess?.();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Failed'),
  });

  return (
    <MfgCard className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <MfgField label="Type">
          <MfgSelect
            value={form.direction}
            onChange={(e) => setForm({ ...form, direction: e.target.value as 'IN' | 'OUT' })}
          >
            <option value="IN">Receipt (money in)</option>
            <option value="OUT">Payment (money out)</option>
          </MfgSelect>
        </MfgField>
        <MfgField label="Account">
          <MfgSelect
            value={form.account}
            onChange={(e) =>
              setForm({ ...form, account: e.target.value as 'CASH' | 'BANK' | 'UPI', bankAccountId: '' })
            }
          >
            <option value="CASH">Cash</option>
            <option value="BANK">Bank</option>
            <option value="UPI">UPI</option>
          </MfgSelect>
        </MfgField>
        <MfgField label="Date">
          <MfgInput
            type="date"
            value={form.entryDate}
            onChange={(e) => setForm({ ...form, entryDate: e.target.value })}
          />
        </MfgField>
        <MfgField label="Amount (₹)">
          <MfgInput
            inputMode="decimal"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            placeholder="0.00"
          />
        </MfgField>
        {!lockBranch ? (
          <MfgField label="Branch (optional for HQ cash)">
            <MfgSelect
              value={form.retailBranchId}
              onChange={(e) => setForm({ ...form, retailBranchId: e.target.value })}
            >
              <option value="">Company / HQ</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
              ))}
            </MfgSelect>
          </MfgField>
        ) : null}
        {!entityLocked ? (
          <MfgField label="Legal entity">
            <MfgSelect
              value={form.legalEntityId}
              onChange={(e) => setForm({ ...form, legalEntityId: e.target.value })}
            >
              <option value="">Auto from branch</option>
              {(entitiesQ.data?.legalEntities ?? []).map((le) => (
                <option key={le.id} value={le.id}>{le.legalName}</option>
              ))}
            </MfgSelect>
          </MfgField>
        ) : null}
        {form.account === 'BANK' ? (
          <MfgField label="Bank account">
            <MfgSelect
              value={form.bankAccountId}
              onChange={(e) => setForm({ ...form, bankAccountId: e.target.value })}
            >
              <option value="">Select bank</option>
              {banks.map((b) => (
                <option key={b.id} value={b.id}>{b.label} — {b.bankName}</option>
              ))}
            </MfgSelect>
          </MfgField>
        ) : null}
      </div>
      <MfgField label="Narration">
        <MfgInput
          value={form.narration}
          onChange={(e) => setForm({ ...form, narration: e.target.value })}
          placeholder="Why this receipt / payment (visible on day book)"
        />
      </MfgField>
      <MfgBtn onClick={() => saveM.mutate()} disabled={saveM.isPending}>
        {saveM.isPending ? 'Posting…' : form.direction === 'IN' ? 'Post receipt' : 'Post payment'}
      </MfgBtn>
    </MfgCard>
  );
}
