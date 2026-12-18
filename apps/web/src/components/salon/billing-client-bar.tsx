'use client';

import { useEffect, useRef, useState } from 'react';
import { Package, Plus, Search, UserPlus, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api/client';
import { salonApi } from '@/lib/api/salon';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';
import {
  SalonFieldLabel,
  SalonTouchButton,
} from '@/components/salon/salon-ui';
import { QuickAddClientModal } from '@/components/salon/billing-quick-client';
import { BillingPaymentChips } from '@/components/salon/billing-service-cards';

type ClientRow = { id: string; name: string; mobile: string };

function BillingClientSearch({
  clientId,
  onClientChange,
  compact,
}: {
  clientId: string;
  onClientChange: (id: string) => void;
  compact?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 280);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: selectedData } = useQuery({
    queryKey: ['salon-client', clientId],
    queryFn: () => salonApi.client(clientId),
    enabled: Boolean(clientId),
  });

  const { data: searchData, isFetching } = useQuery({
    queryKey: ['salon-clients', debouncedQuery],
    queryFn: () => salonApi.clients(debouncedQuery || undefined),
    enabled: open,
  });

  const selected = selectedData?.client as { name?: string; mobile?: string } | undefined;
  const results: ClientRow[] = (searchData?.clients ?? []).map((c) => ({
    id: String(c.id),
    name: String(c.name),
    mobile: String(c.mobile),
  }));

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  function pick(id: string) {
    onClientChange(id);
    setQuery('');
    setDebouncedQuery('');
    setOpen(false);
  }

  function clearSelection() {
    onClientChange('');
    setQuery('');
    setDebouncedQuery('');
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  const showSelectedChip = Boolean(clientId && !open && !query);

  return (
    <div ref={rootRef} className="relative min-w-0 flex-1">
      {showSelectedChip ? (
        <div
          className={cn(
            'flex items-center gap-2 rounded-xl border border-[#1F4D3A]/15 bg-white px-3',
            compact ? 'min-h-10 py-1.5' : 'min-h-12 py-2',
          )}
        >
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#1A2420]">
            {selected?.name ?? 'Customer selected'}
            {selected?.mobile ? (
              <span className="ml-1.5 font-normal text-[#5C6B63]">{selected.mobile}</span>
            ) : null}
          </span>
          <button
            type="button"
            onClick={clearSelection}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5C6B63] hover:bg-[#1F4D3A]/8"
            aria-label="Change customer"
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search
            size={compact ? 16 : 18}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5C6B63]"
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setOpen(false);
                return;
              }
              if (e.key === 'Enter' && results[0]) {
                e.preventDefault();
                pick(results[0].id);
              }
            }}
            placeholder="Search customer — name or mobile"
            className={cn(
              'salon-touch-input w-full !pl-9',
              compact && '!min-h-10 !py-2 !text-sm',
            )}
            autoComplete="off"
          />
        </div>
      )}

      {open && !showSelectedChip && (
        <ul
          className="absolute left-0 right-0 top-[calc(100%+0.35rem)] z-50 max-h-56 overflow-y-auto rounded-xl border border-[#1F4D3A]/12 bg-white py-1 shadow-[0_16px_40px_-20px_rgba(31,77,58,0.55)]"
          role="listbox"
        >
          {isFetching && (
            <li className="px-3 py-2.5 text-sm text-[#5C6B63]">Searching…</li>
          )}
          {!isFetching &&
            results.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={c.id === clientId}
                  onClick={() => pick(c.id)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm touch-manipulation hover:bg-[#1F4D3A]/6',
                    c.id === clientId && 'bg-[#1F4D3A]/8 font-semibold text-[#1F4D3A]',
                  )}
                >
                  <span className="truncate font-medium text-[#1A2420]">{c.name}</span>
                  <span className="shrink-0 text-xs text-[#5C6B63]">{c.mobile}</span>
                </button>
              </li>
            ))}
          {!isFetching && results.length === 0 && (
            <li className="px-3 py-3 text-center text-sm text-[#5C6B63]">
              {debouncedQuery ? 'No customer found — try mobile number' : 'Type name or mobile'}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

type Props = {
  clientId: string;
  onClientChange: (id: string) => void;
  compact?: boolean;
};

export function BillingClientBar({ clientId, onClientChange, compact }: Props) {
  const qc = useQueryClient();
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [showPackageSell, setShowPackageSell] = useState(false);
  const [packagePay, setPackagePay] = useState('UPI');

  const { data: packages } = useQuery({
    queryKey: ['salon-packages'],
    queryFn: salonApi.packages,
    enabled: showPackageSell,
  });

  const sell = useMutation({
    mutationFn: (packageId: string) =>
      salonApi.sellPackage(packageId, { clientId, paymentMethod: packagePay }),
    onSuccess: () => {
      toast.success('Package sold — membership activated');
      qc.invalidateQueries({ queryKey: ['salon-memberships'] });
      qc.invalidateQueries({ queryKey: ['salon-client-memberships', clientId] });
      qc.invalidateQueries({ queryKey: ['salon-invoices'] });
      setShowPackageSell(false);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  const { data: selectedData } = useQuery({
    queryKey: ['salon-client', clientId],
    queryFn: () => salonApi.client(clientId),
    enabled: Boolean(clientId),
  });

  const selectedClient = selectedData?.client as { name?: string } | undefined;

  return (
    <>
      <div
        className={
          compact
            ? 'rounded-xl border border-[#1F4D3A]/10 bg-white/90 px-3 py-2 shadow-sm'
            : 'rounded-2xl border border-[#1F4D3A]/10 bg-white/90 p-4 shadow-sm'
        }
      >
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[180px] flex-1">
            {!compact && <SalonFieldLabel>Step 1 · Client</SalonFieldLabel>}
            <div className="flex gap-2">
              <BillingClientSearch
                compact={compact}
                clientId={clientId}
                onClientChange={onClientChange}
              />
              <SalonTouchButton
                type="button"
                variant="ghost"
                className="!w-auto !min-w-10 !px-2.5 !min-h-10"
                onClick={() => setShowQuickAdd(true)}
                title="Quick add client"
              >
                <UserPlus size={compact ? 18 : 20} />
              </SalonTouchButton>
            </div>
          </div>
          {clientId && selectedClient && (
            <SalonTouchButton
              type="button"
              variant="secondary"
              className="!w-auto !min-h-10 !text-xs"
              onClick={() => setShowPackageSell((v) => !v)}
            >
              <Package size={14} className="mr-1 inline" />
              Sell package
            </SalonTouchButton>
          )}
        </div>

        {showPackageSell && clientId && (
          <div className="mt-4 space-y-3 border-t border-[#1F4D3A]/10 pt-4">
            <p className="text-sm text-[#5C6B63]">
              Sell prepaid package to <strong>{selectedClient?.name}</strong> — creates membership +
              GST invoice
            </p>
            <BillingPaymentChips value={packagePay} onChange={setPackagePay} />
            <div className="grid gap-2 sm:grid-cols-2">
              {(packages?.packages ?? []).map((p) => (
                <button
                  key={String(p.id)}
                  type="button"
                  disabled={sell.isPending}
                  onClick={() => sell.mutate(String(p.id))}
                  className="flex items-center justify-between rounded-2xl border border-[#1F4D3A]/12 bg-[#F7F3EC] p-3 text-left transition active:scale-[0.99] hover:border-[#1F4D3A]/30"
                >
                  <div>
                    <p className="font-semibold text-[#1A2420]">{String(p.name)}</p>
                    <p className="text-xs text-[#5C6B63]">{String(p.validityDays)} days</p>
                  </div>
                  <span className="font-[family-name:var(--font-display)] text-lg text-[#1F4D3A]">
                    {formatInr(Number(p.price))}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <QuickAddClientModal
        open={showQuickAdd}
        onClose={() => setShowQuickAdd(false)}
        onCreated={(c) => {
          onClientChange(c.id);
          qc.invalidateQueries({ queryKey: ['salon-clients'] });
        }}
      />
    </>
  );
}

export function BillingStepTabs({
  step,
  clientReady,
  compact,
  billingOnly,
}: {
  step: number;
  clientReady: boolean;
  compact?: boolean;
  billingOnly?: boolean;
}) {
  const steps = billingOnly
    ? [
        { n: 1, label: 'Client' },
        { n: 2, label: 'Services', disabled: !clientReady },
        { n: 3, label: 'Pay' },
      ]
    : [
        { n: 1, label: 'Client' },
        { n: 2, label: 'Room', disabled: !clientReady },
        { n: 3, label: 'Services' },
        { n: 4, label: 'Pay' },
      ];
  const displayStep = billingOnly
    ? step >= 4
      ? 3
      : step >= 3
        ? 2
        : step
    : step;
  return (
    <div className="flex gap-1 overflow-x-auto pb-0.5 [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden">
      {steps.map((s) => (
        <div
          key={s.n}
          className={`flex shrink-0 items-center gap-1.5 rounded-full font-semibold ${
            compact ? 'px-2.5 py-1 text-2xs' : 'px-3 py-1.5 text-xs'
          } ${
            displayStep >= s.n
              ? 'bg-[#1F4D3A] text-[#F7F3EC]'
              : s.disabled
                ? 'bg-gray-100 text-gray-400'
                : 'bg-white text-[#5C6B63] border border-[#1F4D3A]/10'
          }`}
        >
          <span
            className={`flex items-center justify-center rounded-full bg-black/10 ${
              compact ? 'h-4 w-4 text-3xs' : 'h-5 w-5 text-2xs'
            }`}
          >
            {s.n}
          </span>
          {s.label}
        </div>
      ))}
    </div>
  );
}

export function AddRoomInline({ onAdded }: { onAdded?: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const qc = useQueryClient();

  const create = useMutation({
    mutationFn: () => salonApi.createRoom({ name: name.trim(), code: code.trim().toUpperCase() }),
    onSuccess: () => {
      toast.success('Room added');
      qc.invalidateQueries({ queryKey: ['salon-rooms'] });
      setName('');
      setCode('');
      setOpen(false);
      onAdded?.();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Failed'),
  });

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 text-xs font-medium text-[#1F4D3A] underline"
      >
        <Plus size={14} /> Add room
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-end gap-2 rounded-xl bg-[#F7F3EC] p-2">
      <input
        className="salon-touch-input !min-h-9 !py-1 !text-sm"
        placeholder="Room name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        className="salon-touch-input !min-h-9 !w-20 !py-1 !text-sm"
        placeholder="Code"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
      />
      <SalonTouchButton
        type="button"
        variant="primary"
        className="!min-h-9 !w-auto !px-3 !text-xs"
        disabled={!name || !code || create.isPending}
        onClick={() => create.mutate()}
      >
        Save
      </SalonTouchButton>
      <button type="button" className="text-xs text-[#5C6B63]" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </div>
  );
}
