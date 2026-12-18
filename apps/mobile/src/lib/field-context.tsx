import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { manufacturingApi } from './api';
import { unwrapData } from './unwrap';

export type FieldWorkSite = {
  id: string;
  name: string;
  code: string;
  siteType: string;
  latitude: number | null;
  longitude: number | null;
  geofenceRadiusM: number | null;
};

export type FieldRouteStop = {
  stopId: string;
  sortOrder: number;
  workSiteId: string;
  name: string;
  code: string;
  latitude: number | null;
  longitude: number | null;
  geofenceRadiusM: number | null;
  address?: string | null;
  visitedAt: string | null;
};

export type FieldRouteToday = {
  route: { id: string; code: string; name: string; scheduleDays: string | null } | null;
  progress: { total: number; visited: number } | null;
  stops: FieldRouteStop[];
  message?: string;
};

export type FieldDeskContext = {
  employee: {
    id: string;
    fullName: string;
    employeeCode: string;
    roleCode?: string | null;
    legalEntityId?: string | null;
    legalEntityName?: string | null;
  };
  warehouse: { id: string; name: string; code: string } | null;
  workSites: FieldWorkSite[];
  vehicle: {
    id: string;
    registrationNo: string;
    nickname: string | null;
    currentOdometerKm: number;
    fleetRetailBranchId: string | null;
  } | null;
  today: {
    visitPunchCount: number;
    billCount?: number;
    salesTotal?: number;
    balanceDueTotal?: number;
    openBillCount?: number;
    pendingPaymentApprovals?: number;
  };
  pendingCashHandover: { id: string; status: string; amountInr: number } | null;
};

type State = {
  desk: FieldDeskContext | null;
  routeToday: FieldRouteToday | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  nextRouteStop: FieldRouteStop | null;
};

const Ctx = createContext<State | null>(null);

function parseRoutePayload(data: Record<string, unknown>): FieldRouteToday {
  const routeRaw = data.route as Record<string, unknown> | null | undefined;
  const progressRaw = data.progress as { total?: number; visited?: number } | undefined;
  const stopsRaw = (data.stops as Array<Record<string, unknown>> | undefined) ?? [];
  const stops: FieldRouteStop[] = stopsRaw.map((s) => ({
    stopId: String(s.stopId ?? s.id ?? ''),
    sortOrder: Number(s.sortOrder ?? 0),
    workSiteId: String(s.workSiteId),
    name: String(s.name),
    code: String(s.code),
    latitude: s.latitude != null ? Number(s.latitude) : null,
    longitude: s.longitude != null ? Number(s.longitude) : null,
    geofenceRadiusM: s.geofenceRadiusM != null ? Number(s.geofenceRadiusM) : null,
    address: s.address != null ? String(s.address) : null,
    visitedAt: s.visitedAt ? String(s.visitedAt) : null,
  }));
  return {
    route: routeRaw
      ? {
          id: String(routeRaw.id),
          code: String(routeRaw.code),
          name: String(routeRaw.name),
          scheduleDays: routeRaw.scheduleDays != null ? String(routeRaw.scheduleDays) : null,
        }
      : null,
    progress: progressRaw
      ? { total: Number(progressRaw.total ?? stops.length), visited: Number(progressRaw.visited ?? 0) }
      : stops.length
        ? { total: stops.length, visited: stops.filter((x) => x.visitedAt).length }
        : null,
    stops,
    message: data.message != null ? String(data.message) : undefined,
  };
}

export function pickNextUnvisitedStop(routeToday: FieldRouteToday | null): FieldRouteStop | null {
  if (!routeToday?.stops.length) return null;
  return routeToday.stops.find((s) => !s.visitedAt) ?? null;
}

export function FieldProvider({ children }: { children: React.ReactNode }) {
  const [desk, setDesk] = useState<FieldDeskContext | null>(null);
  const [routeToday, setRouteToday] = useState<FieldRouteToday | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const deskRef = useRef<FieldDeskContext | null>(null);
  deskRef.current = desk;

  const refresh = useCallback(async () => {
    const showBlockingLoader = deskRef.current === null;
    if (showBlockingLoader) setLoading(true);
    setError(null);
    try {
      const [deskRes, routeRes] = await Promise.all([
        manufacturingApi.fieldDeskMe(),
        manufacturingApi.fieldMyRoute().catch(() => null),
      ]);
      const data = unwrapData<FieldDeskContext>(deskRes.data);
      setDesk(data);
      if (routeRes?.data) {
        const routeData = unwrapData<Record<string, unknown>>(routeRes.data);
        setRouteToday(parseRoutePayload(routeData));
      } else {
        setRouteToday(null);
      }
    } catch (e) {
      if (deskRef.current === null) {
        setDesk(null);
        setRouteToday(null);
      }
      setError(e instanceof Error ? e.message : 'Could not load field desk');
    } finally {
      if (showBlockingLoader) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const nextRouteStop = useMemo(() => pickNextUnvisitedStop(routeToday), [routeToday]);

  const value = useMemo(
    () => ({ desk, routeToday, loading, error, refresh, nextRouteStop }),
    [desk, routeToday, loading, error, refresh, nextRouteStop],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFieldDesk() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useFieldDesk requires FieldProvider');
  return ctx;
}
