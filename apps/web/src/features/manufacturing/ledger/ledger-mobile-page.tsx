'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Loader2, Search, Wallet } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { cn, formatInr } from '@/lib/utils';
import { MfgField, MfgInput, MfgSelect } from '@/components/manufacturing/manufacturing-ui';
import { LedgerEntryCard } from './ledger-entry-card';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { ENTRY_FILTERS, type LedgerEntry } from './ledger-shared';

type Partner = {
  id: string;
  displayName: string;
  code: string;
  ledgerSide?: string;
};

const MOBILE_PAGE_SIZE = 20;

export function LedgerMobilePage() {
  const [partnerId, setPartnerId] = useState('');
  const [partnerSearch, setPartnerSearch] = useState('');
  const debouncedPartnerSearch = useDebouncedValue(partnerSearch, 300);
  const [entryFilter, setEntryFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const partnersQ = useQuery({
    queryKey: ['mfg-partners', 'ledger-mobile', debouncedPartnerSearch],
    queryFn: () =>
      manufacturingApi.partners({
        activeOnly: true,
        search: debouncedPartnerSearch.trim() || undefined,
      }),
  });

  const partners = (partnersQ.data?.partners ?? []) as Partner[];
  const selected = partners.find((p) => p.id === partnerId);

  const filteredPartners = partners;

  const ledgerQ = useInfiniteQuery({
    queryKey: ['mfg-ledger', partnerId, entryFilter, dateFrom, dateTo, MOBILE_PAGE_SIZE],
    queryFn: ({ pageParam }) =>
      manufacturingApi.partnerLedger(partnerId, {
        page: pageParam,
        limit: MOBILE_PAGE_SIZE,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        entryType: entryFilter,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const p = lastPage.pagination;
      if (!p || p.page >= p.totalPages) return undefined;
      return p.page + 1;
    },
    enabled: !!partnerId,
  });

  const entries = useMemo(
    () =>
      (ledgerQ.data?.pages ?? []).flatMap(
        (page) => (page.entries ?? []) as LedgerEntry[],
      ),
    [ledgerQ.data?.pages],
  );

  const balance = Number(ledgerQ.data?.pages?.[0]?.balance ?? 0);
  const total = ledgerQ.data?.pages?.[0]?.pagination?.total ?? entries.length;
  const hasMore = Boolean(ledgerQ.hasNextPage);

  const loadMore = useCallback(() => {
    if (ledgerQ.isFetchingNextPage || !ledgerQ.hasNextPage) return;
    ledgerQ.fetchNextPage();
  }, [ledgerQ]);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || !partnerId) return;

    const observer = new IntersectionObserver(
      (items) => {
        if (items[0]?.isIntersecting) loadMore();
      },
      { rootMargin: '120px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore, partnerId, entries.length]);

  return (
    <div className="space-y-4 pb-8">
      <MfgField label="Partner">
        <div className="space-y-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <MfgInput
              className="pl-9"
              placeholder="Search partner…"
              value={partnerSearch}
              onChange={(e) => setPartnerSearch(e.target.value)}
            />
          </div>
          <MfgSelect value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">Select partner…</option>
            {filteredPartners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.displayName}
              </option>
            ))}
          </MfgSelect>
        </div>
      </MfgField>

      {selected ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4">
          <div className="flex items-start gap-3">
            <Wallet size={20} className="text-emerald-700 mt-0.5" />
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-emerald-800/80">
                Current balance
              </p>
              <p className="text-2xl font-bold text-emerald-950 tabular-nums">{formatInr(balance)}</p>
              <p className="text-xs text-emerald-800/70 mt-0.5">
                {selected.displayName} · {total} entries
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {partnerId ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <MfgField label="From">
              <MfgInput type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </MfgField>
            <MfgField label="To">
              <MfgInput type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </MfgField>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {ENTRY_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setEntryFilter(f.id)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-xs font-medium',
                  entryFilter === f.id
                    ? 'bg-emerald-800 text-white'
                    : 'bg-stone-100 text-stone-600',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          {ledgerQ.isLoading ? (
            <div className="flex justify-center py-12 text-stone-500">
              <Loader2 size={24} className="animate-spin" />
            </div>
          ) : entries.length === 0 ? (
            <p className="text-center text-sm text-stone-500 py-10">No ledger entries for this filter.</p>
          ) : (
            <div className="space-y-2">
              {entries.map((e) => (
                <LedgerEntryCard key={e.id} entry={e} />
              ))}

              <div ref={loadMoreRef} className="py-4 flex justify-center min-h-[48px]">
                {ledgerQ.isFetchingNextPage ? (
                  <Loader2 size={20} className="animate-spin text-stone-400" />
                ) : hasMore ? (
                  <button
                    type="button"
                    onClick={loadMore}
                    className="text-sm font-medium text-emerald-800 underline"
                  >
                    Load more
                  </button>
                ) : entries.length > 0 ? (
                  <p className="text-xs text-stone-400">All {total} entries loaded</p>
                ) : null}
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="text-center text-sm text-stone-500 py-10">Select a partner to view ledger.</p>
      )}
    </div>
  );
}
