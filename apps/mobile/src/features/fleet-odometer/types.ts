export type FleetVehicleDoc = {
  id: string;
  docType: string;
  documentNo?: string | null;
  issuedOn?: string | null;
  expiresOn?: string | null;
  fileUrl?: string | null;
  notes?: string | null;
  expiryStatus?: 'ok' | 'expiring' | 'expired' | 'unknown';
};

export type Vehicle = {
  id: string;
  plate: string;
  type: string;
  lastApprovedKm: number;
  serviceRemainingKm: number;
  serviceEveryKm: number;
  documents: FleetVehicleDoc[];
};

export type Reading = {
  vehicleId: string;
  date: string;
  startKm: number;
  endKm: number | null;
};

export type FleetData = {
  branchCode: string;
  vehicles: Vehicle[];
  readings: Reading[];
  todayISO: string;
  entryDateISO: string;
};

export type ReadingKind = 'start' | 'end';
export type SaveReading = {
  vehicleId: string;
  date: string;
  kind: ReadingKind;
  km: number;
  photoUri?: string;
  ocrText?: string;
};
