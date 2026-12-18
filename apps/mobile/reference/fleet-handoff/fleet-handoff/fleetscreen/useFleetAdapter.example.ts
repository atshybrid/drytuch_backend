// ONE adapter. Map our vehicle + odometer APIs. Load ALL readings of the current month (all vehicles) in one call so the report works offline of extra requests.
import { useCallback, useEffect, useState } from 'react';
import { FleetData, SaveReading } from './types';

export function useFleetAdapter(api: { vehicles: (branch: string) => Promise<any[]>; readings: (branch: string, month: string) => Promise<any[]>; saveReading: (r: SaveReading) => Promise<void> }, branchCode: string) {
  const [data, setData] = useState<FleetData | null>(null);
  const load = useCallback(async () => {
    const iso = new Date().toISOString().slice(0, 10); // use branch timezone (Asia/Kolkata), not UTC, if the server stores local dates
    const [vs, rs] = await Promise.all([api.vehicles(branchCode), api.readings(branchCode, iso.slice(0, 7))]);
    setData({ branchCode, todayISO: iso,
      vehicles: vs.map(v => ({ id: String(v.id), plate: v.registrationNo, type: v.vehicleType, lastApprovedKm: v.lastApprovedOdometer ?? 0, serviceRemainingKm: v.serviceRemainingKm ?? 0, serviceEveryKm: v.serviceIntervalKm ?? 10000 })),
      readings: rs.map(r => ({ vehicleId: String(r.vehicleId), date: r.date, startKm: r.startKm, endKm: r.endKm ?? null })) });
  }, [branchCode]);
  useEffect(() => { load(); }, [load]);
  return { data, reload: load, save: async (r: SaveReading) => { await api.saveReading(r); await load(); } };
}
