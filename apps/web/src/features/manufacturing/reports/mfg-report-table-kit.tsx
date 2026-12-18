'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Download, Printer, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MfgBtn, MfgCard, MfgInput, MfgResponsiveTable } from '@/components/manufacturing/manufacturing-ui';

export function istMonthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function istTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function downloadCsvText(csv: string, filename: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeCsvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Build CSV from column defs and row objects (exports full `rows`, not just visible page). */
export function rowsToCsv<T>(
  rows: T[],
  columns: { key: keyof T | ((row: T) => unknown); header: string }[],
): string {
  const header = columns.map((c) => escapeCsvCell(c.header)).join(',');
  const lines = rows.map((row) =>
    columns
      .map((c) => {
        const val = typeof c.key === 'function' ? c.key(row) : row[c.key];
        return escapeCsvCell(val);
      })
      .join(','),
  );
  return [header, ...lines].join('\n');
}

const DEFAULT_PAGE_SIZE = 25;
const LOAD_MORE_STEP = 50;

export function useReportTableState<T>(rows: T[], searchFn?: (row: T, q: string) => boolean) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [lazyLimit, setLazyLimit] = useState(LOAD_MORE_STEP);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !searchFn) return rows;
    return rows.filter((r) => searchFn(r, q));
  }, [rows, search, searchFn]);

  useEffect(() => {
    setPage(1);
    setLazyLimit(LOAD_MORE_STEP);
  }, [search, rows.length]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);

  const paged = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  const lazyVisible = useMemo(() => filtered.slice(0, lazyLimit), [filtered, lazyLimit]);

  return {
    search,
    setSearch,
    filtered,
    paged,
    lazyVisible,
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    pageCount,
    total: filtered.length,
    lazyLimit,
    loadMore: () => setLazyLimit((n) => Math.min(filtered.length, n + LOAD_MORE_STEP)),
    hasMoreLazy: lazyLimit < filtered.length,
  };
}

export function MfgReportFilterBar({
  from,
  to,
  onFrom,
  onTo,
  branchId,
  onBranchId,
  branches,
  search,
  onSearch,
  searchPlaceholder = 'Search rows…',
  extra,
  onRefresh,
  refreshing,
}: {
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  branchId?: string;
  onBranchId?: (v: string) => void;
  branches?: { id: string; name: string; code?: string }[];
  search?: string;
  onSearch?: (v: string) => void;
  searchPlaceholder?: string;
  extra?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <MfgCard className="p-4 flex flex-wrap gap-3 items-end print:hidden">
      <label className="text-xs font-medium text-stone-600">
        From
        <MfgInput type="date" value={from} onChange={(e) => onFrom(e.target.value)} className="mt-1" />
      </label>
      <label className="text-xs font-medium text-stone-600">
        To
        <MfgInput type="date" value={to} onChange={(e) => onTo(e.target.value)} className="mt-1" />
      </label>
      {branches && onBranchId != null ? (
        <label className="text-xs font-medium text-stone-600 min-w-[200px]">
          Outlet
          <select
            className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            value={branchId ?? ''}
            onChange={(e) => onBranchId(e.target.value)}
          >
            <option value="">All outlets</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
                {b.code ? ` (${b.code})` : ''}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {onSearch != null ? (
        <label className="text-xs font-medium text-stone-600 flex-1 min-w-[200px]">
          Filter
          <div className="mt-1 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <MfgInput
              value={search ?? ''}
              onChange={(e) => onSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className="pl-9"
            />
          </div>
        </label>
      ) : null}
      {extra}
      {onRefresh ? (
        <MfgBtn type="button" onClick={onRefresh} disabled={refreshing}>
          {refreshing ? 'Loading…' : 'Refresh'}
        </MfgBtn>
      ) : null}
    </MfgCard>
  );
}

type PaginationProps = {
  total: number;
  mode: 'pages' | 'lazy';
  page?: number;
  pageCount?: number;
  pageSize?: number;
  onPage?: (p: number) => void;
  onPageSize?: (n: number) => void;
  lazyShown?: number;
  onLoadMore?: () => void;
  hasMoreLazy?: boolean;
};

export function MfgReportPagination({
  total,
  mode,
  page = 1,
  pageCount = 1,
  pageSize = DEFAULT_PAGE_SIZE,
  onPage,
  onPageSize,
  lazyShown = 0,
  onLoadMore,
  hasMoreLazy,
}: PaginationProps) {
  if (total === 0) return null;

  if (mode === 'lazy') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 py-3 print:hidden">
        <p className="text-xs text-stone-600 tabular-nums">
          Showing {Math.min(lazyShown, total)} of {total} rows
        </p>
        {hasMoreLazy ? (
          <MfgBtn type="button" variant="secondary" onClick={onLoadMore}>
            Load more
          </MfgBtn>
        ) : (
          <span className="text-xs text-stone-500">All rows loaded</span>
        )}
      </div>
    );
  }

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3 print:hidden">
      <p className="text-xs text-stone-600 tabular-nums">
        {start}–{end} of {total}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {onPageSize ? (
          <select
            className="rounded-lg border border-stone-200 px-2 py-1 text-xs"
            value={pageSize}
            onChange={(e) => onPageSize(Number(e.target.value))}
          >
            {[25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
        ) : null}
        <MfgBtn type="button" variant="secondary" disabled={page <= 1} onClick={() => onPage?.(page - 1)}>
          <ChevronLeft size={16} />
        </MfgBtn>
        <span className="text-xs font-medium tabular-nums px-1">
          Page {page} / {pageCount}
        </span>
        <MfgBtn type="button" variant="secondary" disabled={page >= pageCount} onClick={() => onPage?.(page + 1)}>
          <ChevronRight size={16} />
        </MfgBtn>
      </div>
    </div>
  );
}

export function MfgReportTableShell({
  title,
  subtitle,
  actions,
  children,
  pagination,
  empty,
  loading,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  pagination?: PaginationProps;
  empty?: ReactNode;
  loading?: boolean;
}) {
  return (
    <MfgCard className="overflow-hidden p-0">
      {title || actions ? (
        <div className="flex flex-wrap items-start gap-2 border-b border-stone-100 px-4 py-3 print:hidden">
          <div className="min-w-0 flex-1">
            {title ? <p className="text-sm font-semibold text-stone-900">{title}</p> : null}
            {subtitle ? <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {loading ? (
        <div className="p-8 text-center text-sm text-stone-500">Loading rows…</div>
      ) : empty ? (
        <div className="p-8">{empty}</div>
      ) : (
        <>
          <MfgResponsiveTable>{children}</MfgResponsiveTable>
          {pagination ? (
            <div className="px-4 border-t border-stone-100">
              <MfgReportPagination {...pagination} />
            </div>
          ) : null}
        </>
      )}
    </MfgCard>
  );
}

export function MfgReportExportActions({
  onPrint,
  onCsv,
  csvLabel = 'Export CSV',
}: {
  onPrint?: () => void;
  onCsv?: () => void;
  csvLabel?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      {onPrint ? (
        <MfgBtn variant="secondary" type="button" onClick={onPrint}>
          <Printer size={14} className="mr-1" /> Print / PDF
        </MfgBtn>
      ) : null}
      {onCsv ? (
        <MfgBtn variant="secondary" type="button" onClick={onCsv}>
          <Download size={14} className="mr-1" /> {csvLabel}
        </MfgBtn>
      ) : null}
    </div>
  );
}

export function MfgReportTabStrip<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={cn(
            'rounded-full px-4 py-2 text-sm font-semibold transition',
            active === t.id ? 'bg-emerald-800 text-white shadow-sm' : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80',
          )}
        >
          {t.label}
          {t.count != null ? (
            <span className={cn('ml-1.5 tabular-nums text-xs', active === t.id ? 'text-emerald-100' : 'text-stone-500')}>
              ({t.count})
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
