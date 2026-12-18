import type { FleetData, Reading } from './types';

export const driven = (r?: Reading) => (r && r.endKm != null ? r.endKm - r.startKm : 0);
export const byDate = (rs: Reading[], date: string, vehicleId = 'all') =>
  rs.filter((r) => r.date === date && (vehicleId === 'all' || r.vehicleId === vehicleId));
export const dayTotal = (rs: Reading[], date: string, vehicleId = 'all') =>
  byDate(rs, date, vehicleId).reduce((a, r) => a + driven(r), 0);
export const monthTotal = (rs: Reading[], vehicleId = 'all') =>
  rs.filter((r) => vehicleId === 'all' || r.vehicleId === vehicleId).reduce((a, r) => a + driven(r), 0);
export const daysRun = (rs: Reading[], vehicleId = 'all') =>
  new Set(
    rs.filter((r) => (vehicleId === 'all' || r.vehicleId === vehicleId) && driven(r) > 0).map((r) => r.date),
  ).size;
export const datesWithReadings = (rs: Reading[], vehicleId = 'all') =>
  Array.from(
    new Set(rs.filter((r) => vehicleId === 'all' || r.vehicleId === vehicleId).map((r) => r.date)),
  ).sort().reverse();
export const daysInMonth = (iso: string) => {
  const [y, m] = iso.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};
export const isoOf = (iso: string, day: number) => iso.slice(0, 8) + String(day).padStart(2, '0');
export const fmtKm = (n: number) => n.toLocaleString('en-IN');

export const todaySummary = (d: FleetData) => {
  const rs = byDate(d.readings, d.entryDateISO);
  return {
    km: rs.reduce((a, r) => a + driven(r), 0),
    done: rs.filter((r) => r.endKm != null).length,
    pending: rs.filter((r) => r.endKm == null).length,
    total: d.vehicles.length,
  };
};

export function shiftIsoDate(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function formatEntryDateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
