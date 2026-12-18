'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formInputClass } from '@/lib/forms/input-classes';
import type { SelectOption } from '@/lib/forms/form-types';

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  loading?: boolean;
  onSearch?: (query: string) => void;
  error?: boolean;
};

export function WebSearchSelect({
  id,
  value,
  onChange,
  options,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  emptyLabel = 'No matches',
  disabled,
  loading,
  onSearch,
  error,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [panelRect, setPanelRect] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(
    null,
  );

  const updatePanelRect = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 4;
    const spaceBelow = window.innerHeight - rect.bottom - gap - 12;
    const spaceAbove = rect.top - gap - 12;
    const preferBelow = spaceBelow >= 160 || spaceBelow >= spaceAbove;
    const maxHeight = Math.min(280, Math.max(preferBelow ? spaceBelow : spaceAbove, 120));
    const top = preferBelow ? rect.bottom + gap : rect.top - gap - maxHeight;
    setPanelRect({
      top: Math.max(8, top),
      left: rect.left,
      width: rect.width,
      maxHeight,
    });
  }, []);

  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    if (onSearch) return options;
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.description?.toLowerCase().includes(q),
    );
  }, [onSearch, options, query]);

  useEffect(() => {
    if (!onSearch) return;
    const t = window.setTimeout(() => onSearch(query), 250);
    return () => window.clearTimeout(t);
  }, [onSearch, query]);

  useEffect(() => {
    if (!open) {
      setPanelRect(null);
      return;
    }
    updatePanelRect();
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onReposition = () => updatePanelRect();
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('scroll', onReposition, true);
    window.addEventListener('resize', onReposition);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('scroll', onReposition, true);
      window.removeEventListener('resize', onReposition);
    };
  }, [open, updatePanelRect]);

  const onListWheel = (e: React.WheelEvent<HTMLUListElement>) => {
    const el = listRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    const up = e.deltaY < 0;
    const down = e.deltaY > 0;
    const canUp = scrollTop > 0;
    const canDown = scrollTop + clientHeight < scrollHeight - 1;
    if ((up && canUp) || (down && canDown)) {
      e.stopPropagation();
    }
  };

  return (
    <div ref={rootRef} className="relative z-30">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          formInputClass(error),
          'flex items-center justify-between gap-2 text-left',
          disabled && 'opacity-60',
        )}
      >
        <span className={cn('truncate', !selected && 'text-stone-400')}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown size={16} className="shrink-0 text-stone-400" />
      </button>

      {open && panelRect && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={panelRef}
              className="fixed z-[9999] flex flex-col rounded-xl border border-stone-200 bg-white shadow-lg"
              style={{
                top: panelRect.top,
                left: panelRect.left,
                width: panelRect.width,
                maxHeight: panelRect.maxHeight,
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 border-b border-stone-100 p-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full rounded-lg border border-stone-200 py-2 pl-8 pr-3 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                    autoFocus
                  />
                </div>
              </div>
              <ul
                ref={listRef}
                role="listbox"
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 touch-pan-y"
                style={{ WebkitOverflowScrolling: 'touch' }}
                onWheel={onListWheel}
              >
                {loading ? (
                  <li className="px-3 py-2 text-sm text-stone-500">Loading…</li>
                ) : filtered.length ? (
                  filtered.map((opt) => (
                    <li key={opt.value}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={opt.value === value}
                        disabled={opt.disabled}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          if (opt.disabled) return;
                          onChange(opt.value);
                          setOpen(false);
                          setQuery('');
                        }}
                        className={cn(
                          'w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50',
                          opt.value === value && 'bg-emerald-50 font-semibold text-emerald-900',
                          opt.disabled && 'opacity-50',
                        )}
                      >
                        <span>{opt.label}</span>
                        {opt.description ? (
                          <span className="block text-xs text-stone-500">{opt.description}</span>
                        ) : null}
                      </button>
                    </li>
                  ))
                ) : (
                  <li className="px-3 py-2 text-sm text-stone-500">{emptyLabel}</li>
                )}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
