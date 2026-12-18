'use client';

import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MobileBottomSheet } from '@/components/mobile/MobileBottomSheet';
import type { SelectOption } from '@/lib/forms/form-types';
import { useMemo, useState } from 'react';

type Props = {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  error?: string;
  disabled?: boolean;
};

export function MobilePickerField({
  id,
  label,
  value,
  onChange,
  options,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  error,
  disabled,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.description?.toLowerCase().includes(q),
    );
  }, [options, query]);

  return (
    <>
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          'flex min-h-11 w-full items-center justify-between rounded-xl border bg-white px-3 text-sm',
          error ? 'border-red-300' : 'border-stone-200',
        )}
      >
        <span className={cn('truncate text-left', !selected && 'text-stone-400')}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronRight size={16} className="shrink-0 text-stone-400" />
      </button>

      <MobileBottomSheet open={open} onClose={() => setOpen(false)} title={label}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={searchPlaceholder}
          className="mb-3 min-h-11 w-full rounded-xl border border-stone-200 px-3 text-sm"
        />
        <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
          {filtered.map((opt) => (
            <li key={opt.value}>
              <button
                type="button"
                disabled={opt.disabled}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  setQuery('');
                }}
                className={cn(
                  'flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-left text-sm',
                  opt.value === value ? 'bg-emerald-50 font-semibold text-emerald-900' : 'hover:bg-stone-50',
                )}
              >
                <span>
                  {opt.label}
                  {opt.description ? (
                    <span className="block text-xs font-normal text-stone-500">{opt.description}</span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </MobileBottomSheet>
    </>
  );
}
