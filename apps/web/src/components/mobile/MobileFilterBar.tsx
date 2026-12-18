'use client';

import { Filter, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = {
  search: string;
  onSearchChange: (value: string) => void;
  onFilterPress?: () => void;
  placeholder?: string;
  className?: string;
};

export function MobileFilterBar({
  search,
  onSearchChange,
  onFilterPress,
  placeholder = 'Search…',
  className,
}: Props) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          className="min-h-11 w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-9 pr-3 text-sm"
        />
      </div>
      {onFilterPress ? (
        <button
          type="button"
          onClick={onFilterPress}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700"
          aria-label="Filters"
        >
          <Filter size={18} />
        </button>
      ) : null}
    </div>
  );
}
