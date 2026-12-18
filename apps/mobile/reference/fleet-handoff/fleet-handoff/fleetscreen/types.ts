// Data contract. Map existing vehicle + odometer APIs in ONE adapter. Do not rename fields.
export type Vehicle = { id: string; plate: string; type: string; lastApprovedKm: number; serviceRemainingKm: number; serviceEveryKm: number };   // plate "AP34J3112", type "Car" (title case, fix "CAr")
export type Reading = { vehicleId: string; date: string; startKm: number; endKm: number | null };   // date "2026-10-27"; endKm null = end reading missing; km driven = endKm - startKm
export type FleetData = { branchCode: string; vehicles: Vehicle[]; readings: Reading[]; todayISO: string };  // readings = ALL readings of the selected month for all vehicles (and today)
export type ReadingKind = 'start' | 'end';
export type SaveReading = { vehicleId: string; date: string; kind: ReadingKind; km: number; photoUri?: string };
