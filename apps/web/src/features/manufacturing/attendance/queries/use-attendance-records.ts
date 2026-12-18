'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { manufacturingApi } from '@/lib/api/manufacturing';
import { mfgCanReadHrm } from '@/lib/mfg-permissions';
import type { AttendanceFilters, AttendanceRecord } from '../attendance.types';
import { normalizeAttendance, readAttendanceCache, writeAttendanceCache } from '../attendance.utils';

export function useAttendanceRecords(filters: AttendanceFilters) {
  const canRead = mfgCanReadHrm();

  const query = useQuery({
    queryKey: ['mfg-hrm-att', filters.from, filters.to, filters.employeeId],
    queryFn: async () => {
      const data = await manufacturingApi.hrmAttendance(filters.from, filters.to, filters.employeeId);
      const rows = ((data as { attendance?: unknown[] })?.attendance ?? [])
        .filter((r): r is Record<string, unknown> => r != null && typeof r === 'object' && 'id' in r)
        .map((r) => normalizeAttendance(r));
      return rows;
    },
    enabled: canRead && Boolean(filters.from && filters.to),
    staleTime: 30_000,
  });

  const records = useMemo(() => {
    const rows = query.data ?? [];
    const search = filters.search?.trim().toLowerCase() ?? '';
    const status = filters.status?.trim() ?? '';

    return rows.filter((r) => {
      if (status && status !== 'all' && r.status !== status) return false;
      if (!search) return true;
      const name = r.employee?.fullName?.toLowerCase() ?? '';
      const code = r.employee?.employeeCode?.toLowerCase() ?? '';
      return name.includes(search) || code.includes(search);
    });
  }, [filters.search, filters.status, query.data]);

  return { ...query, records, canRead };
}

export function useTodayAttendance(employeeId?: string) {
  const today = useMemo(() => {
    const d = new Date();
    const ist = new Date(d.getTime() + 5.5 * 3600000);
    return ist.toISOString().slice(0, 10);
  }, []);

  const canRead = mfgCanReadHrm();

  const query = useQuery({
    queryKey: ['mfg-hrm-att-today', employeeId, today],
    queryFn: async () => {
      if (!employeeId) return null;
      try {
        const data = await manufacturingApi.hrmAttendance(today, today, employeeId);
        const rows = ((data as { attendance?: unknown[] })?.attendance ?? []).map((r) =>
          normalizeAttendance(r as Record<string, unknown>),
        );
        const record = rows[0] ?? null;
        if (record) writeAttendanceCache(employeeId, today, record);
        return record;
      } catch {
        return null;
      }
    },
    enabled: Boolean(employeeId) && canRead,
    staleTime: 15_000,
  });

  const cached = useMemo(() => {
    if (!employeeId) return null;
    return readAttendanceCache(employeeId, today);
  }, [employeeId, today, query.dataUpdatedAt]);

  const record: AttendanceRecord | null = query.data ?? cached ?? null;

  return {
    record,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    refetch: query.refetch,
    canRead,
  };
}
