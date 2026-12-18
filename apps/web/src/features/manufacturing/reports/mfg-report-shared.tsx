'use client';

import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Camera, X } from 'lucide-react';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { resolveUploadMediaUrl } from '@/lib/api/config';
import { MfgPageHeader } from '@/components/manufacturing/manufacturing-ui';
import {
  MfgReportExportActions,
  MfgReportFilterBar,
  istMonthStart,
  istTodayIso,
  useReportTableState,
} from '@/features/manufacturing/reports/mfg-report-table-kit';

export function ReportPhotoLightbox({ urls, onClose }: { urls: string[]; onClose: () => void }) {
  const src = urls[0] ? resolveUploadMediaUrl(urls[0]) : null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal
      onClick={onClose}
    >
      <button
        type="button"
        className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
        onClick={onClose}
        aria-label="Close"
      >
        <X size={22} />
      </button>
      <div className="max-h-[90vh] max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Proof" className="mx-auto max-h-[85vh] w-auto rounded-lg object-contain" />
        ) : (
          <p className="text-center text-white">No image</p>
        )}
      </div>
    </div>
  );
}

export function useReportPeriodAndBranch() {
  const [from, setFrom] = useState(istMonthStart());
  const [to, setTo] = useState(istTodayIso());
  const [branchId, setBranchId] = useState('');

  const branchesQ = useQuery({
    queryKey: ['mfg-retail-branches-list'],
    queryFn: () => manufacturingApi.retailBranches('ACTIVE'),
  });
  const branches = (branchesQ.data?.branches ?? []) as Array<{ id: string; name: string; code: string }>;

  return { from, setFrom, to, setTo, branchId, setBranchId, branches, branchesLoading: branchesQ.isLoading };
}

export function paginationFromState(state: ReturnType<typeof useReportTableState<unknown>>) {
  return {
    total: state.total,
    mode: 'pages' as const,
    page: state.page,
    pageCount: state.pageCount,
    pageSize: state.pageSize,
    onPage: state.setPage,
    onPageSize: state.setPageSize,
  };
}

export function lazyPaginationFromState(state: ReturnType<typeof useReportTableState<unknown>>) {
  return {
    ...paginationFromState(state),
    mode: 'lazy' as const,
    lazyShown: state.lazyVisible.length,
    onLoadMore: state.loadMore,
    hasMoreLazy: state.hasMoreLazy,
  };
}

export function MfgStandaloneReportPage({
  title,
  subtitle,
  reportLabel,
  from,
  to,
  onFrom,
  onTo,
  branchId,
  onBranchId,
  branches,
  showOutletFilter = true,
  search,
  onSearch,
  searchPlaceholder,
  onRefresh,
  refreshing,
  onPrint,
  onCsv,
  filterExtra,
  children,
}: {
  title: string;
  subtitle: string;
  reportLabel: string;
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  branchId?: string;
  onBranchId?: (v: string) => void;
  branches?: { id: string; name: string; code?: string }[];
  showOutletFilter?: boolean;
  search?: string;
  onSearch?: (v: string) => void;
  searchPlaceholder?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  onPrint?: () => void;
  onCsv?: () => void;
  filterExtra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-6 pb-12 print:pb-0" data-mfg-desk>
      <div className="flex flex-wrap items-start gap-3 print:hidden">
        <MfgPageHeader
          eyebrow="Reports"
          title={title}
          subtitle={subtitle}
          breadcrumb={[
            { label: 'Report center', href: '/manufacturing/reports' },
            { label: reportLabel },
          ]}
        />
        <div className="ml-auto w-full sm:w-auto">
          <MfgReportExportActions onPrint={onPrint} onCsv={onCsv} />
        </div>
      </div>

      <MfgReportFilterBar
        from={from}
        to={to}
        onFrom={onFrom}
        onTo={onTo}
        branchId={showOutletFilter ? branchId : undefined}
        onBranchId={showOutletFilter ? onBranchId : undefined}
        branches={showOutletFilter ? branches : undefined}
        search={search}
        onSearch={onSearch}
        searchPlaceholder={searchPlaceholder}
        onRefresh={onRefresh}
        refreshing={refreshing}
        extra={filterExtra}
      />

      {children}
    </div>
  );
}

export function PhotoLinks({
  startUrl,
  endUrl,
  onOpen,
}: {
  startUrl?: string | null;
  endUrl?: string | null;
  onOpen: (urls: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {startUrl ? (
        <button
          type="button"
          className="text-xs text-emerald-800 underline inline-flex items-center gap-0.5"
          onClick={() => onOpen([startUrl])}
        >
          <Camera size={12} /> Start
        </button>
      ) : null}
      {endUrl ? (
        <button
          type="button"
          className="text-xs text-emerald-800 underline inline-flex items-center gap-0.5"
          onClick={() => onOpen([endUrl])}
        >
          <Camera size={12} /> End
        </button>
      ) : null}
    </div>
  );
}
