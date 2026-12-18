'use client';

import { useMemo, useState } from 'react';
import { Minus, Plus, Search } from 'lucide-react';
import { formatInr } from '@/lib/utils';
import { cn } from '@/lib/utils';

export type BillingService = {
  id: string;
  name: string;
  price: number;
  gstPercent?: number;
  durationMins?: number;
  category?: { id?: string; name?: string };
  sac?: { code?: string };
};

type Props = {
  services: BillingService[];
  cartQty: Record<string, number>;
  onAdd: (serviceId: string) => void;
  onRemove: (serviceId: string) => void;
  compact?: boolean;
};

export function BillingServiceCards({ services, cartQty, onAdd, onRemove, compact }: Props) {
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>('all');

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of services) {
      const id = s.category?.id ?? 'other';
      const name = s.category?.name ?? 'Other';
      map.set(id, name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [services]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (categoryId !== 'all' && (s.category?.id ?? 'other') !== categoryId) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.category?.name?.toLowerCase().includes(q)
      );
    });
  }, [services, search, categoryId]);

  const chipClass = compact
    ? 'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold touch-manipulation active:scale-95'
    : 'shrink-0 rounded-full px-4 py-2 text-sm font-semibold touch-manipulation active:scale-95';

  return (
    <div className={cn('space-y-2', compact && 'space-y-2')}>
      <div className="relative">
        <Search
          size={compact ? 16 : 18}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5C6B63]"
        />
        <input
          type="search"
          placeholder="Search services…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={cn('salon-touch-input !pl-9', compact && '!min-h-10 !py-2 !text-sm')}
        />
      </div>

      {categories.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setCategoryId('all')}
            className={cn(
              chipClass,
              categoryId === 'all'
                ? 'bg-[#1F4D3A] text-[#F7F3EC]'
                : 'bg-white text-[#5C6B63] border border-[#1F4D3A]/12',
            )}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryId(c.id)}
              className={cn(
                chipClass,
                categoryId === c.id
                  ? 'bg-[#1F4D3A] text-[#F7F3EC]'
                  : 'bg-white text-[#5C6B63] border border-[#1F4D3A]/12',
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div
        className={cn(
          'grid gap-2',
          compact
            ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3'
            : 'grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3',
        )}
      >
        {filtered.map((s) => {
          const qty = cartQty[s.id] ?? 0;
          const inCart = qty > 0;
          const gst = Number(s.gstPercent ?? 18);
          const total = Math.round(Number(s.price) * (1 + gst / 100));

          return (
            <div
              key={s.id}
              className={cn(
                'relative flex flex-col rounded-xl border transition touch-manipulation',
                compact ? 'min-h-[5.25rem] p-2' : 'min-h-[7.5rem] rounded-2xl p-3',
                inCart
                  ? 'border-[#1F4D3A] bg-[#1F4D3A]/6 shadow-[0_8px_24px_-12px_rgba(31,77,58,0.45)]'
                  : 'border-[#1F4D3A]/12 bg-white active:scale-[0.98]',
              )}
            >
              {inCart && (
                <span
                  className={cn(
                    'absolute -right-1 -top-1 flex items-center justify-center rounded-full bg-[#C4A484] font-bold text-[#1A2420] shadow',
                    compact ? 'h-5 min-w-5 px-1 text-2xs' : 'h-7 min-w-7 px-1.5 text-xs',
                  )}
                >
                  {qty}
                </span>
              )}

              <button
                type="button"
                onClick={() => onAdd(s.id)}
                className="flex flex-1 flex-col text-left"
              >
                <span
                  className={cn(
                    'line-clamp-2 font-semibold leading-snug text-[#1A2420]',
                    compact ? 'text-xs' : 'text-sm',
                  )}
                >
                  {s.name}
                </span>
                {s.category?.name && !compact && (
                  <span className="mt-1 text-2xs font-medium uppercase tracking-wide text-[#8B6B4A]">
                    {s.category.name}
                  </span>
                )}
                <span
                  className={cn(
                    'mt-auto pt-1 font-[family-name:var(--font-display)] text-[#1F4D3A]',
                    compact ? 'text-base' : 'pt-2 text-lg',
                  )}
                >
                  {formatInr(Number(s.price))}
                </span>
                {!compact && (
                  <span className="text-2xs text-[#5C6B63]">
                    {s.durationMins ? `${s.durationMins} min · ` : ''}
                    GST {gst}% · {formatInr(total)} incl.
                  </span>
                )}
              </button>

              {inCart && (
                <div
                  className={cn(
                    'mt-1.5 flex items-center justify-between gap-1 border-t border-[#1F4D3A]/10 pt-1.5',
                    compact && 'mt-1 pt-1',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onRemove(s.id)}
                    className={cn(
                      'flex items-center justify-center rounded-lg bg-[#1F4D3A]/10 text-[#1F4D3A] active:scale-95',
                      compact ? 'h-7 w-7' : 'h-9 w-9 rounded-xl',
                    )}
                    aria-label="Decrease quantity"
                  >
                    <Minus size={compact ? 14 : 16} />
                  </button>
                  <span className={cn('font-bold text-[#1F4D3A]', compact ? 'text-xs' : 'text-sm')}>
                    {qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => onAdd(s.id)}
                    className={cn(
                      'flex items-center justify-center rounded-lg bg-[#1F4D3A] text-[#F7F3EC] active:scale-95',
                      compact ? 'h-7 w-7' : 'h-9 w-9 rounded-xl',
                    )}
                    aria-label="Increase quantity"
                  >
                    <Plus size={compact ? 14 : 16} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="rounded-2xl border border-dashed border-[#1F4D3A]/20 py-8 text-center text-sm text-[#5C6B63]">
          No services match your search
        </p>
      )}
    </div>
  );
}

const PAYMENTS = ['UPI', 'CASH', 'CARD', 'MEMBERSHIP', 'MIXED'] as const;

export function BillingPaymentChips({
  value,
  onChange,
  compact,
}: {
  value: string;
  onChange: (v: string) => void;
  compact?: boolean;
}) {
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] scrollbar-none [&::-webkit-scrollbar]:hidden">
      {PAYMENTS.map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          className={cn(
            'shrink-0 font-semibold touch-manipulation active:scale-95',
            compact
              ? 'min-h-9 rounded-xl px-3 text-xs'
              : 'min-h-11 rounded-2xl px-4 text-sm',
            value === m
              ? 'bg-[#1F4D3A] text-[#F7F3EC] shadow-sm'
              : 'bg-white text-[#5C6B63] border border-[#1F4D3A]/12',
          )}
        >
          {m}
        </button>
      ))}
    </div>
  );
}

export function BillingCartCards({
  items,
  staff,
  onQty,
  onRemove,
  onStaff,
  compact,
}: {
  items: Array<{
    serviceId: string;
    name: string;
    quantity: number;
    total: number;
    staffId?: string;
  }>;
  staff: Array<{ id: string; name: string; commissionPct?: number | null }>;
  onQty: (serviceId: string, qty: number) => void;
  onRemove: (serviceId: string) => void;
  onStaff: (serviceId: string, staffId: string) => void;
  compact?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-1.5">
      {!compact && (
        <p className="text-caption font-semibold uppercase tracking-wide text-[#5C6B63]">
          Cart · assign therapist per service
        </p>
      )}
      <ul className="space-y-1.5">
        {items.map((l) => (
          <li
            key={l.serviceId}
            className={cn(
              'rounded-xl border border-[#1F4D3A]/10 bg-white/90',
              compact ? 'p-2' : 'rounded-2xl p-3',
            )}
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className={cn('truncate font-semibold text-[#1A2420]', compact && 'text-xs')}>
                    {l.name} ×{l.quantity}
                  </p>
                  <p className={cn('shrink-0 font-medium text-[#1F4D3A]', compact && 'text-xs')}>
                    {formatInr(l.total)}
                  </p>
                </div>
                <select
                  className={cn(
                    'salon-touch-input mt-1.5 !min-h-8 !py-1 !text-xs',
                    compact && '!min-h-7 !text-caption',
                  )}
                  value={l.staffId ?? ''}
                  onChange={(e) => onStaff(l.serviceId, e.target.value)}
                >
                  <option value="">Therapist…</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.commissionPct != null ? ` · ${s.commissionPct}%` : ''}
                    </option>
                  ))}
                </select>
              </div>
              {!compact && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      l.quantity <= 1 ? onRemove(l.serviceId) : onQty(l.serviceId, l.quantity - 1)
                    }
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1F4D3A]/8 text-[#1F4D3A] active:scale-95"
                  >
                    <Minus size={16} />
                  </button>
                  <span className="w-6 text-center text-sm font-bold">{l.quantity}</span>
                  <button
                    type="button"
                    onClick={() => onQty(l.serviceId, l.quantity + 1)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1F4D3A] text-[#F7F3EC] active:scale-95"
                  >
                    <Plus size={16} />
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
