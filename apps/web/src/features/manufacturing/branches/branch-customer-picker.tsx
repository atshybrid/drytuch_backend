'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, User, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { MfgBtn, MfgField, MfgInput } from '@/components/manufacturing/manufacturing-ui';

export type BranchCustomer = {
  partnerId: string | null;
  customerName: string;
  mobile?: string;
};

type PartnerHit = {
  id: string;
  displayName: string;
  mobile?: string;
  legalName?: string;
  partnerKind?: string;
};

type Props = {
  value: BranchCustomer;
  onChange: (next: BranchCustomer) => void;
};

export function BranchCustomerPicker({ value, onChange }: Props) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMobile, setNewMobile] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 280);
    return () => clearTimeout(t);
  }, [search]);

  const searchQ = useQuery({
    queryKey: ['mfg-branch-customer-search', debounced],
    queryFn: () => manufacturingApi.partners({ group: 'customers', search: debounced, activeOnly: true }),
    enabled: debounced.length >= 2 && !value.partnerId,
  });

  const hits = (searchQ.data?.partners ?? []) as PartnerHit[];

  const createM = useMutation({
    mutationFn: () => {
      const name = newName.trim();
      const mobile = newMobile.replace(/\D/g, '').slice(-10);
      if (!name) throw new Error('Enter customer name');
      if (mobile.length !== 10) throw new Error('Enter valid 10-digit mobile');
      return manufacturingApi.quickCreateCustomer({ displayName: name, mobile });
    },
    onSuccess: (res) => {
      const body = res as { partner?: PartnerHit; existing?: boolean };
      const p = body.partner;
      if (!p?.id) throw new Error('Customer not created');
      onChange({
        partnerId: p.id,
        customerName: p.displayName ?? newName.trim(),
        mobile: p.mobile ?? newMobile.replace(/\D/g, '').slice(-10),
      });
      setSearch('');
      setDebounced('');
      setAddOpen(false);
      setNewName('');
      setNewMobile('');
      qc.invalidateQueries({ queryKey: ['mfg-partners'] });
      toast.success(body.existing ? 'Existing customer linked' : 'Customer added');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Failed'),
  });

  const selectPartner = (p: PartnerHit) => {
    onChange({
      partnerId: p.id,
      customerName: p.displayName || p.legalName || 'Customer',
      mobile: p.mobile,
    });
    setSearch('');
    setDebounced('');
  };

  const clearSelection = () => {
    onChange({ partnerId: null, customerName: 'Walk-in customer' });
    setSearch('');
  };

  const useWalkIn = () => {
    onChange({ partnerId: null, customerName: value.customerName || 'Walk-in customer' });
    setSearch('');
    setDebounced('');
  };

  return (
    <div className="space-y-3">
      {value.partnerId ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2.5">
          <div className="min-w-0 flex items-center gap-2">
            <User size={16} className="shrink-0 text-emerald-800" />
            <div className="min-w-0">
              <p className="font-medium text-sm text-emerald-950 truncate">{value.customerName}</p>
              {value.mobile ? <p className="text-xs text-emerald-800/80 font-mono">{value.mobile}</p> : null}
            </div>
          </div>
          <button
            type="button"
            onClick={clearSelection}
            className="shrink-0 rounded-lg p-1.5 text-stone-500 hover:bg-white hover:text-stone-800"
            aria-label="Clear customer"
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <>
          <MfgField label="Search customer (name or mobile)">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <MfgInput
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Type name or 10-digit mobile…"
                autoComplete="off"
              />
            </div>
          </MfgField>

          {debounced.length >= 2 && (
            <div className="rounded-xl border border-stone-200 bg-white shadow-sm overflow-hidden max-h-48 overflow-y-auto">
              {searchQ.isLoading ? (
                <p className="px-3 py-3 text-sm text-stone-500">Searching…</p>
              ) : hits.length ? (
                <ul>
                  {hits.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => selectPartner(p)}
                        className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 border-b border-stone-100 last:border-0"
                      >
                        <p className="font-medium text-sm text-stone-900">{p.displayName}</p>
                        <p className="text-xs text-stone-500">
                          {p.mobile ? `📱 ${p.mobile}` : 'No mobile'}
                          {p.partnerKind ? ` · ${p.partnerKind.replace(/_/g, ' ')}` : ''}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-3 text-sm text-stone-500">No customer found — add new below</p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <MfgBtn size="sm" variant="secondary" type="button" onClick={useWalkIn}>
              Walk-in (no account)
            </MfgBtn>
            <MfgBtn size="sm" variant="secondary" type="button" onClick={() => setAddOpen((o) => !o)}>
              <Plus size={14} className="mr-1" /> New customer
            </MfgBtn>
          </div>
        </>
      )}

      {addOpen && !value.partnerId ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-3 space-y-3">
          <p className="text-sm font-medium text-stone-800">Add new customer</p>
          <MfgField label="Name">
            <MfgInput value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Customer name" />
          </MfgField>
          <MfgField label="Mobile">
            <MfgInput
              value={newMobile}
              onChange={(e) => setNewMobile(e.target.value)}
              placeholder="10-digit mobile"
              inputMode="numeric"
            />
          </MfgField>
          <MfgBtn size="sm" onClick={() => createM.mutate()} disabled={createM.isPending}>
            {createM.isPending ? 'Saving…' : 'Save & select'}
          </MfgBtn>
        </div>
      ) : null}

      <MfgField label="Name on bill">
        <MfgInput
          value={value.customerName}
          onChange={(e) => onChange({ ...value, customerName: e.target.value })}
          placeholder="Printed on receipt"
        />
      </MfgField>
    </div>
  );
}
