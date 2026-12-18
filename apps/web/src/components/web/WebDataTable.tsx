'use client';

import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnSizingState,
  type OnChangeFn,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { useMemo, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { WebColumnVisibility } from './WebColumnVisibility';
import { WebPagination } from './WebPagination';
import { WebTableEmpty } from './WebTableEmpty';
import { WebTableError } from './WebTableError';
import { WebTableSkeleton } from './WebTableSkeleton';

export type WebDataTableProps<T> = {
  columns: ColumnDef<T, unknown>[];
  data: T[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  pagination?: PaginationState;
  onPaginationChange?: OnChangeFn<PaginationState>;
  pageCount?: number;
  manualPagination?: boolean;
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
  manualSorting?: boolean;
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;
  columnVisibility?: VisibilityState;
  onColumnVisibilityChange?: OnChangeFn<VisibilityState>;
  columnSizing?: ColumnSizingState;
  onColumnSizingChange?: OnChangeFn<ColumnSizingState>;
  enableRowSelection?: boolean;
  globalFilter?: string;
  onGlobalFilterChange?: (value: string) => void;
  manualFiltering?: boolean;
  getRowId?: (row: T) => string;
  toolbar?: ReactNode;
  totalRows?: number;
  showColumnVisibility?: boolean;
  showPagination?: boolean;
  pageSizeOptions?: number[];
  className?: string;
};

export function WebDataTable<T>({
  columns,
  data,
  loading,
  error,
  onRetry,
  emptyTitle,
  emptyDescription,
  pagination,
  onPaginationChange,
  pageCount,
  manualPagination = false,
  sorting,
  onSortingChange,
  manualSorting = false,
  rowSelection,
  onRowSelectionChange,
  columnVisibility,
  onColumnVisibilityChange,
  columnSizing,
  onColumnSizingChange,
  enableRowSelection = false,
  globalFilter,
  onGlobalFilterChange,
  manualFiltering = false,
  getRowId,
  toolbar,
  totalRows,
  showColumnVisibility = true,
  showPagination = true,
  pageSizeOptions,
  className,
}: WebDataTableProps<T>) {
  const safeData = useMemo(
    () => (Array.isArray(data) ? data.filter((row): row is T => row != null) : []),
    [data],
  );
  const tableData = loading ? [] : safeData;

  const table = useReactTable({
    data: tableData,
    columns,
    state: {
      pagination,
      sorting,
      rowSelection,
      columnVisibility,
      columnSizing,
      globalFilter,
    },
    onPaginationChange,
    onSortingChange,
    onRowSelectionChange,
    onColumnVisibilityChange,
    onColumnSizingChange,
    onGlobalFilterChange,
    manualPagination,
    manualSorting,
    manualFiltering,
    enableSorting: !manualSorting,
    pageCount,
    enableRowSelection,
    getRowId: getRowId ?? ((row, index) => {
      const id = (row as { id?: string })?.id;
      return id != null && id !== '' ? String(id) : String(index);
    }),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: manualSorting ? undefined : getSortedRowModel(),
    getPaginationRowModel: manualPagination ? undefined : getPaginationRowModel(),
    getFilteredRowModel: manualFiltering ? undefined : getFilteredRowModel(),
    columnResizeMode: 'onChange',
  });

  const total = totalRows ?? safeData.length;
  const currentPage = pagination?.pageIndex ?? 0;
  const pageSize = pagination?.pageSize ?? (safeData.length || 10);
  const computedPageCount = pageCount ?? table.getPageCount();

  if (loading) return <WebTableSkeleton cols={Math.min(columns.length, 6)} />;
  if (error) return <WebTableError message={error} onRetry={onRetry} />;

  const headerGroups = table.getHeaderGroups();
  const rows = table.getRowModel().rows;

  return (
    <div className={cn('space-y-3', className)}>
      {(toolbar || showColumnVisibility) ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">{toolbar}</div>
          {showColumnVisibility ? <WebColumnVisibility table={table} /> : null}
        </div>
      ) : null}

      {!rows.length ? (
        <WebTableEmpty title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
          <table className="w-full min-w-full text-sm">
            <thead className="sticky top-0 z-10 bg-emerald-50/95 backdrop-blur-sm">
              {headerGroups.map((headerGroup) => (
                <tr key={headerGroup.id} className="border-b border-emerald-100">
                  {headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      scope="col"
                      className="relative px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-emerald-900"
                      style={{ width: header.getSize() }}
                    >
                      {header.isPlaceholder ? null : (
                        <button
                          type="button"
                          className={cn(
                            'inline-flex items-center gap-1',
                            header.column.getCanSort() && 'cursor-pointer select-none hover:text-emerald-950',
                          )}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {{
                            asc: ' ↑',
                            desc: ' ↓',
                          }[header.column.getIsSorted() as string] ?? null}
                        </button>
                      )}
                      {header.column.getCanResize() ? (
                        <div
                          onMouseDown={header.getResizeHandler()}
                          onTouchStart={header.getResizeHandler()}
                          className={cn(
                            'absolute right-0 top-0 h-full w-1 cursor-col-resize touch-none bg-emerald-200/0 hover:bg-emerald-300/80',
                            header.column.getIsResizing() && 'bg-emerald-400',
                          )}
                        />
                      ) : null}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className={cn(
                    'border-b border-stone-100 last:border-0 hover:bg-stone-50/60',
                    row.getIsSelected() && 'bg-emerald-50/40',
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-2.5 text-stone-800" style={{ width: cell.column.getSize() }}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showPagination && pagination && onPaginationChange ? (
        <WebPagination
          page={currentPage + 1}
          pageSize={pageSize}
          total={total}
          totalPages={computedPageCount}
          onPageChange={(p) => onPaginationChange({ pageIndex: p - 1, pageSize })}
          onPageSizeChange={(size) => onPaginationChange({ pageIndex: 0, pageSize: size })}
          pageSizeOptions={pageSizeOptions}
        />
      ) : null}
    </div>
  );
}
