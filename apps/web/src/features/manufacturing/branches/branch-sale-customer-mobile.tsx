'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone, Plus, Search, User, UserRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { ApiError } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import type { BranchCustomer } from '@/features/manufacturing/branches/branch-customer-picker';

type PartnerHit = {
  id: string;
  displayName: string;
  mobile?: string;
};

export function BranchSaleCustomerMobile({
  value,
  onChange,
}: {
  value: BranchCustomer;
  onChange: (next: BranchCustomer) => void;
}) {
  const qc = useQueryClient();
  const [mode, setMode] = useState<'walkin' | 'search' | 'new'>(
    value.partnerId ? 'search' : 'walkin',
  );
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [newName, setNewName] = useState('');
  const [newMobile, setNewMobile] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 280);
    return () => clearTimeout(t);
  }, [search]);

  const searchQ = useQuery({
    queryKey: ['mfg-branch-customer-search', debounced],
    queryFn: () => manufacturingApi.partners({ group: 'customers', search: debounced, activeOnly: true }),
    enabled: debounced.length >= 2 && mode === 'search',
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
      setMode('search');
      setNewName('');
      setNewMobile('');
      qc.invalidateQueries({ queryKey: ['mfg-partners'] });
      toast.success(body.existing ? 'Existing customer linked' : 'Customer added');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Failed'),
  });

  const selectWalkIn = () => {
    setMode('walkin');
    onChange({ partnerId: null, customerName: 'Walk-in customer' });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'walkin' as const, label: 'Walk-in', icon: UserRound },
          { id: 'search' as const, label: 'Find', icon: Search },
          { id: 'new' as const, label: 'New', icon: Plus },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                if (tab.id === 'walkin') selectWalkIn();
              }}
              className={cn(
                'flex flex-col items-center gap-1.5 rounded-2xl border py-3.5 text-xs font-semibold transition active:scale-[0.97]',
                active
                  ? 'border-emerald-600 bg-emerald-700 text-white shadow-md'
                  : 'border-stone-200 bg-white text-stone-600',
              )}
            >
              <Icon size={20} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {mode === 'walkin' && (
        <div className="rounded-2xl bg-gradient-to-br from-stone-100 to-stone-50 p-5 text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-sm">
            <UserRound size={28} className="text-stone-500" />
          </div>
          <p className="font-semibold text-stone-900">Walk-in customer</p>
          <p className="text-xs text-stone-500">No mobile or account needed</p>
          <label className="block text-left">
            <span className="text-2xs font-medium text-stone-500 uppercase tracking-wide">Name on bill</span>
            <input
              value={value.customerName}
              onChange={(e) => onChange({ ...value, partnerId: null, customerName: e.target.value })}
              className="mt-1.5 w-full rounded-xl border-0 bg-white px-4 py-3.5 text-base font-medium shadow-sm focus:ring-2 focus:ring-emerald-600/30 outline-none"
              placeholder="Walk-in customer"
            />
          </label>
        </div>
      )}

      {mode === 'search' && (
        <div className="space-y-3">
          {value.partnerId ? (
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-700 p-4 text-white shadow-md">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/20">
                <User size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold truncate">{value.customerName}</p>
                {value.mobile ? (
                  <p className="text-sm text-emerald-100 font-mono">{value.mobile}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => onChange({ partnerId: null, customerName: 'Walk-in customer' })}
                className="rounded-full bg-white/20 p-2"
              >
                <X size={18} />
              </button>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name or mobile…"
                  className="w-full rounded-2xl border-0 bg-white py-4 pl-11 pr-4 text-base shadow-sm ring-1 ring-stone-200 focus:ring-2 focus:ring-emerald-600/40 outline-none"
                />
              </div>
              {debounced.length >= 2 && (
                <ul className="rounded-2xl bg-white shadow-sm ring-1 ring-stone-100 overflow-hidden divide-y divide-stone-100">
                  {searchQ.isLoading ? (
                    <li className="px-4 py-4 text-sm text-stone-500">Searching…</li>
                  ) : hits.length ? (
                    hits.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              partnerId: p.id,
                              customerName: p.displayName,
                              mobile: p.mobile,
                            })
                          }
                          className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-stone-50"
                        >
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                            <User size={18} />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-stone-900">{p.displayName}</p>
                            {p.mobile ? (
                              <p className="text-xs text-stone-500 font-mono">{p.mobile}</p>
                            ) : null}
                          </div>
                        </button>
                      </li>
                    ))
                  ) : (
                    <li className="px-4 py-4 text-sm text-stone-500">No match — try New tab</li>
                  )}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      {mode === 'new' && (
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-100 space-y-3">
          <p className="font-semibold text-stone-900">Quick add customer</p>
          <label className="block">
            <span className="text-2xs text-stone-500">Full name</span>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-3 text-base outline-none focus:border-emerald-600"
              placeholder="Customer name"
            />
          </label>
          <label className="block">
            <span className="text-2xs text-stone-500">Mobile</span>
            <div className="relative mt-1">
              <Phone size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                value={newMobile}
                onChange={(e) => setNewMobile(e.target.value)}
                inputMode="numeric"
                className="w-full rounded-xl border border-stone-200 py-3 pl-9 pr-3 text-base font-mono outline-none focus:border-emerald-600"
                placeholder="10-digit mobile"
              />
            </div>
          </label>
          <button
            type="button"
            disabled={createM.isPending}
            onClick={() => createM.mutate()}
            className="w-full rounded-2xl bg-emerald-800 py-3.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {createM.isPending ? 'Saving…' : 'Save & use on bill'}
          </button>
        </div>
      )}
    </div>
  );
}
