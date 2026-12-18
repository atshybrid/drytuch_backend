'use client';

import { Columns3 } from 'lucide-react';
import type { Table } from '@tanstack/react-table';
import { useState } from 'react';
import { cn } from '@/lib/utils';

export function WebColumnVisibility<T>({ table }: { table: Table<T> }) {
  const [open, setOpen] = useState(false);
  const columns = table.getAllLeafColumns().filter((c) => c.getCanHide());

  if (!columns.length) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
      >
        <Columns3 size={16} /> Columns
      </button>
      {open ? (
        <>
          <button type="button" className="fixed inset-0 z-40" aria-label="Close" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-52 rounded-xl border border-stone-200 bg-white p-2 shadow-lg">
            {columns.map((column) => (
              <label
                key={column.id}
                className={cn(
                  'flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-stone-50',
                )}
              >
                <input
                  type="checkbox"
                  checked={column.getIsVisible()}
                  onChange={column.getToggleVisibilityHandler()}
                  className="rounded border-stone-300"
                />
                <span className="truncate">{String(column.columnDef.header ?? column.id)}</span>
              </label>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
