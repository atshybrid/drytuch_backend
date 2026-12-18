import { useCallback, useEffect, useState } from 'react';
import { manufacturingApi } from '../../lib/api';
import { unwrapData } from '../../lib/unwrap';
import { todayIso } from '../../lib/format';
import {
  fleetOdometerSaveReading,
  type FleetOdometerReadingType,
} from '../../lib/fleet-odometer-capture-service';
import type { FleetData, FleetVehicleDoc, Reading, SaveReading, Vehicle } from './types';
import { daysInMonth, isoOf } from './fleetStats';

export const EMPTY_FLEET_DATA: FleetData = {
  branchCode: '—',
  vehicles: [],
  readings: [],
  todayISO: todayIso(),
  entryDateISO: todayIso(),
};

type DashboardVehicle = {
  id: string;
  registrationNo: string;
  nickname?: string | null;
  vehicleType?: string;
  currentOdometerKm?: number;
  serviceIntervalKm?: number;
};

type OdometerLogRow = {
  vehicleId: string;
  logDate: string;
  readingType: string;
  odometerKm: number;
  status?: string;
};

function normalizeFleetDoc(raw: Record<string, unknown>): FleetVehicleDoc {
  return {
    id: String(raw.id ?? raw.docType ?? 'doc'),
    docType: String(raw.docType ?? 'OTHER'),
    documentNo: raw.documentNo != null ? String(raw.documentNo) : null,
    issuedOn: raw.issuedOn != null ? String(raw.issuedOn) : null,
    expiresOn: raw.expiresOn != null ? String(raw.expiresOn) : null,
    fileUrl: raw.fileUrl != null ? String(raw.fileUrl) : null,
    notes: raw.notes != null ? String(raw.notes) : null,
    expiryStatus: raw.expiryStatus as FleetVehicleDoc['expiryStatus'],
  };
}

async function loadVehicleDocuments(vehicleId: string): Promise<FleetVehicleDoc[]> {
  try {
    const res = await manufacturingApi.fleetListVehicleDocuments(vehicleId);
    const data = unwrapData<{ documents?: Array<Record<string, unknown>> }>(res.data);
    return (data.documents ?? []).map(normalizeFleetDoc);
  } catch {
    return [];
  }
}

function titleCaseType(raw?: string | null): string {
  const s = (raw ?? 'Vehicle').trim().toLowerCase();
  if (!s) return 'Vehicle';
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

async function listFleetOdometerLogs(branchId: string, from: string, to: string) {
  const api = manufacturingApi as typeof manufacturingApi & {
    fleetListOdometerLogs: (params: {
      retailBranchId?: string;
      from?: string;
      to?: string;
    }) => ReturnType<typeof manufacturingApi.fleetDashboard>;
  };
  return api.fleetListOdometerLogs({ retailBranchId: branchId, from, to });
}

function monthRangeEnd(anchorIso: string): string {
  const today = todayIso();
  const dim = daysInMonth(anchorIso);
  const monthEnd = isoOf(anchorIso, dim);
  return monthEnd > today ? today : monthEnd;
}

function logsToReadings(logs: OdometerLogRow[]): Reading[] {
  const map = new Map<string, { vehicleId: string; date: string; startKm?: number; endKm?: number | null }>();
  for (const l of logs) {
    if (l.status === 'REJECTED') continue;
    const date = l.logDate.slice(0, 10);
    const key = `${l.vehicleId}:${date}`;
    const cur = map.get(key) ?? { vehicleId: l.vehicleId, date, endKm: null };
    if (l.readingType === 'DAY_START') cur.startKm = l.odometerKm;
    if (l.readingType === 'DAY_END') cur.endKm = l.odometerKm;
    map.set(key, cur);
  }
  return Array.from(map.values())
    .filter((r) => r.startKm != null)
    .map((r) => ({
      vehicleId: r.vehicleId,
      date: r.date,
      startKm: r.startKm!,
      endKm: r.endKm ?? null,
    }));
}

export function useFleetAdapter(
  retailBranchId: string | undefined,
  branchCode: string | undefined,
  entryDateISO: string,
) {
  const [data, setData] = useState<FleetData>(EMPTY_FLEET_DATA);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!retailBranchId) {
      setData(EMPTY_FLEET_DATA);
      setLoading(false);
      return;
    }
    const todayISO = todayIso();
    const monthStart = `${todayISO.slice(0, 8)}01`;
    const monthEnd = monthRangeEnd(todayISO);
    setLoading(true);
    try {
      const [dashRes, overviewRes, logsRes] = await Promise.all([
        manufacturingApi.fleetDashboard(retailBranchId, entryDateISO),
        manufacturingApi.fleetOverviewReport(retailBranchId).catch(() => null),
        listFleetOdometerLogs(retailBranchId, monthStart, monthEnd).catch(() => null),
      ]);

      const dash = unwrapData<{ vehicles?: DashboardVehicle[] }>(dashRes.data);
      const overview = overviewRes
        ? unwrapData<{
            vehicles?: Array<{
              id: string;
              serviceKmRemaining?: number | null;
              nextServiceDueKm?: number | null;
            }>;
          }>(overviewRes.data)
        : null;
      const serviceById = new Map(
        (overview?.vehicles ?? []).map((v) => [v.id, v.serviceKmRemaining ?? null]),
      );

      const dashVehicles = dash.vehicles ?? [];
      const docLists = await Promise.all(dashVehicles.map((v) => loadVehicleDocuments(v.id)));

      const vehicles: Vehicle[] = dashVehicles.map((v, i) => {
        const interval = v.serviceIntervalKm && v.serviceIntervalKm > 0 ? v.serviceIntervalKm : 10000;
        const remaining = serviceById.get(v.id);
        const serviceRemainingKm =
          remaining != null && remaining >= 0
            ? remaining
            : Math.max(0, interval - ((v.currentOdometerKm ?? 0) % interval));
        return {
          id: v.id,
          plate: v.registrationNo,
          type: titleCaseType(v.vehicleType ?? v.nickname),
          lastApprovedKm: v.currentOdometerKm ?? 0,
          serviceRemainingKm,
          serviceEveryKm: interval,
          documents: docLists[i] ?? [],
        };
      });

      const logs = logsRes
        ? unwrapData<{ logs?: OdometerLogRow[] }>(logsRes.data).logs ?? []
        : [];
      const readings = logsToReadings(logs);

      setData({
        branchCode: branchCode?.trim() || 'Branch',
        vehicles,
        readings,
        todayISO,
        entryDateISO,
      });
    } catch {
      setData((prev) => ({ ...prev, entryDateISO, todayISO: todayIso() }));
    } finally {
      setLoading(false);
    }
  }, [retailBranchId, branchCode, entryDateISO]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(
    async (r: SaveReading) => {
      if (!retailBranchId) throw new Error('No branch');
      if (!r.photoUri) throw new Error('Capture a dashboard photo first');
      const readingType: FleetOdometerReadingType = r.kind === 'start' ? 'DAY_START' : 'DAY_END';
      await fleetOdometerSaveReading({
        photoUri: r.photoUri!,
        vehicleId: r.vehicleId,
        retailBranchId,
        logDate: r.date,
        readingType,
        selectedKm: r.km,
        liveOcrText: r.ocrText ?? '',
      });
      await load();
    },
    [retailBranchId, load],
  );

  return { data, loading, reload: load, save };
}
