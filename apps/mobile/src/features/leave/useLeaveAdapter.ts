import { useCallback, useState } from 'react';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { isLopType, statusFromApi } from './leave-format';
import type { ApplyLeaveInput, LeaveScreenData } from './types';

function unwrapPayload<T>(res: { data?: unknown } & Partial<T>): T {
  if (res.data != null) return unwrapData<T>(res.data);
  return res as T;
}

type ApiBalance = {
  id: string;
  allotted: number;
  used: number;
  remaining: number;
  leaveType: { id: string; name: string; code?: string };
};

function mapData(
  employeeLabel: string,
  balances: ApiBalance[],
  types: Array<{ id: string; name: string; code?: string }>,
  requests: Array<Record<string, unknown>>,
): LeaveScreenData {
  const pendingByType: Record<string, number> = {};
  const mappedRequests = requests.map((r) => {
    const lt = r.leaveType as { id?: string; name?: string; code?: string } | undefined;
    const typeId = String(lt?.id ?? '');
    const status = statusFromApi(String(r.status ?? 'PENDING'));
    const days = Number(r.days ?? 0);
    if (status === 'pending' && typeId) {
      pendingByType[typeId] = (pendingByType[typeId] ?? 0) + days;
    }
    return {
      id: String(r.id),
      typeId,
      typeName: String(lt?.name ?? 'Leave'),
      typeCode: String(lt?.code ?? ''),
      status,
      fromDate: String(r.fromDate ?? '').slice(0, 10),
      toDate: String(r.toDate ?? '').slice(0, 10),
      days,
      reason: r.reason != null ? String(r.reason) : null,
    };
  });

  const balanceViews = balances.map((b) => ({
    balanceId: b.id,
    typeId: b.leaveType.id,
    name: b.leaveType.name,
    code: b.leaveType.code ?? '',
    allotted: Number(b.allotted),
    used: Number(b.used),
    remaining: Number(b.remaining),
    pendingDays: pendingByType[b.leaveType.id] ?? 0,
    isLop: isLopType(b.leaveType.name, b.leaveType.code),
  }));

  const typeOptions = types.map((t) => ({
    id: t.id,
    name: t.name,
    code: t.code ?? '',
    isLop: isLopType(t.name, t.code),
  }));

  return {
    employeeLabel,
    balances: balanceViews,
    types: typeOptions,
    requests: mappedRequests,
  };
}

export function useLeaveAdapter(employeeLabel: string) {
  const [data, setData] = useState<LeaveScreenData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [balRes, reqRes, typesRes] = await Promise.all([
        manufacturingApi.hrmMyLeaveBalances(),
        manufacturingApi.hrmMyLeaveRequests(),
        manufacturingApi.hrmLeaveTypes(),
      ]);
      const balData = unwrapPayload<{ balances?: ApiBalance[] }>(balRes);
      const reqData = unwrapPayload<{ requests?: Array<Record<string, unknown>> }>(reqRes);
      const typesData = unwrapPayload<{ types?: Array<{ id: string; name: string; code?: string }> }>(typesRes);
      setData(
        mapData(
          employeeLabel,
          balData.balances ?? [],
          typesData.types ?? [],
          reqData.requests ?? [],
        ),
      );
    } catch {
      setData({
        employeeLabel,
        balances: [],
        types: [],
        requests: [],
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [employeeLabel]);

  const apply = useCallback(
    async (input: ApplyLeaveInput) => {
      await manufacturingApi.applyMyLeave({
        leaveTypeId: input.leaveTypeId,
        fromDate: input.fromDate,
        toDate: input.toDate,
        days: input.days,
        reason: input.reason,
      });
      await load();
    },
    [load],
  );

  const cancel = useCallback(
    async (requestId: string) => {
      await (manufacturingApi as { cancelMyLeaveRequest: (id: string) => Promise<unknown> }).cancelMyLeaveRequest(
        requestId,
      );
      await load();
    },
    [load],
  );

  return { data, loading, refreshing, load, apply, cancel, setRefreshing };
}

export function pendingByTypeFromData(data: LeaveScreenData | null): Record<string, number> {
  const out: Record<string, number> = {};
  if (!data) return out;
  for (const r of data.requests) {
    if (r.status !== 'pending') continue;
    out[r.typeId] = (out[r.typeId] ?? 0) + r.days;
  }
  return out;
}
