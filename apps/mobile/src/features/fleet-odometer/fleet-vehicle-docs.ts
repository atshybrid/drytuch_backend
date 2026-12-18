import { API_BASE_URL } from '../../config';
import type { FleetVehicleDoc } from './types';

export type FleetDocSlotKey =
  | 'RC'
  | 'INSURANCE'
  | 'PUCC'
  | 'PERMIT'
  | 'FITNESS'
  | 'DRIVING_LICENCE'
  | 'OTHER';

export type FleetDocSlot = {
  key: FleetDocSlotKey;
  shortLabel: string;
  icon: string;
  find: (docs: FleetVehicleDoc[]) => FleetVehicleDoc | undefined;
};

function isDrivingLicenceOther(d: FleetVehicleDoc): boolean {
  if (d.docType !== 'OTHER') return false;
  const t = `${d.notes ?? ''} ${d.documentNo ?? ''}`.toLowerCase();
  return /\bdl\b|driving|licen|license/.test(t);
}

function otherNonDl(d: FleetVehicleDoc): boolean {
  return d.docType === 'OTHER' && !isDrivingLicenceOther(d);
}

export const FLEET_DOC_SLOTS: FleetDocSlot[] = [
  { key: 'RC', shortLabel: 'RC', icon: 'card-account-details-outline', find: (d) => d.find((x) => x.docType === 'RC') },
  {
    key: 'INSURANCE',
    shortLabel: 'Ins',
    icon: 'shield-check-outline',
    find: (d) => d.find((x) => x.docType === 'INSURANCE'),
  },
  { key: 'PUCC', shortLabel: 'PUCC', icon: 'leaf', find: (d) => d.find((x) => x.docType === 'PUCC') },
  { key: 'PERMIT', shortLabel: 'Permit', icon: 'file-certificate-outline', find: (d) => d.find((x) => x.docType === 'PERMIT') },
  {
    key: 'FITNESS',
    shortLabel: 'Fitness',
    icon: 'clipboard-check-outline',
    find: (d) => d.find((x) => x.docType === 'FITNESS'),
  },
  {
    key: 'DRIVING_LICENCE',
    shortLabel: 'DL',
    icon: 'account-card-details-outline',
    find: (d) => d.find(isDrivingLicenceOther),
  },
  { key: 'OTHER', shortLabel: 'Other', icon: 'file-document-outline', find: (d) => d.find(otherNonDl) },
];

export function resolveFleetDocMediaUrl(fileUrl?: string | null): string | null {
  const raw = fileUrl?.trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  const base = API_BASE_URL.replace(/\/$/, '');
  return raw.startsWith('/') ? `${base}${raw}` : `${base}/${raw}`;
}

export function fleetDocStatusColor(status?: FleetVehicleDoc['expiryStatus']): string {
  if (status === 'expired') return '#dc2626';
  if (status === 'expiring') return '#b7791f';
  if (status === 'ok') return '#15803d';
  return '#64748b';
}

export function fleetDocSlotTitle(key: FleetDocSlotKey): string {
  switch (key) {
    case 'RC':
      return 'Registration (RC)';
    case 'INSURANCE':
      return 'Insurance';
    case 'PUCC':
      return 'PUCC / pollution';
    case 'PERMIT':
      return 'Permit';
    case 'FITNESS':
      return 'Fitness certificate';
    case 'DRIVING_LICENCE':
      return 'Driving licence';
    default:
      return 'Other document';
  }
}
