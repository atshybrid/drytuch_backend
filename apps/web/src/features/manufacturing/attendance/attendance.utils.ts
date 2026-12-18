import { getManufacturingToken } from '@/lib/api/manufacturing';
import type { AttendanceRecord, AttendanceUiState } from './attendance.types';

export function istToday() {
  const d = new Date();
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
}

export function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function getAuthUserId() {
  const token = getManufacturingToken();
  if (!token) return null;
  const payload = decodeJwtPayload(token);
  return typeof payload?.sub === 'string' ? payload.sub : null;
}

const LINKED_EMP_KEY = 'gumasta_mfg_employee_id';

export function getLinkedEmployeeId() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(LINKED_EMP_KEY);
}

export function setLinkedEmployeeId(id: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LINKED_EMP_KEY, id);
}

function cacheKey(employeeId: string, workDate: string) {
  return `mfg_att_cache_${employeeId}_${workDate}`;
}

export function readAttendanceCache(employeeId: string, workDate: string): AttendanceRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(cacheKey(employeeId, workDate));
    return raw ? (JSON.parse(raw) as AttendanceRecord) : null;
  } catch {
    return null;
  }
}

export function writeAttendanceCache(employeeId: string, workDate: string, record: AttendanceRecord) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(cacheKey(employeeId, workDate), JSON.stringify(record));
}

export function deriveAttendanceUiState(record?: AttendanceRecord | null): AttendanceUiState {
  if (!record?.checkIn) return 'NOT_CHECKED_IN';
  if (record.checkIn && !record.checkOut) return 'CHECKED_IN';
  return 'COMPLETED';
}

export function formatAttendanceTime(value?: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function formatWorkDate(value?: string | null) {
  if (!value) return '—';
  return new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatWorkingHours(hours?: number | null, checkIn?: string | null, checkOut?: string | null) {
  if (hours != null && hours > 0) {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  if (checkIn && checkOut) {
    const ms = new Date(checkOut).getTime() - new Date(checkIn).getTime();
    if (ms <= 0) return '—';
    const totalMin = Math.round(ms / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return `${h}h ${m}m`;
  }
  return '—';
}

export function normalizeAttendance(raw: Record<string, unknown>): AttendanceRecord {
  const employee = raw.employee as AttendanceRecord['employee'];
  const shift = raw.shift as AttendanceRecord['shift'];
  return {
    id: String(raw.id),
    employeeId: String(raw.employeeId),
    workDate: String(raw.workDate),
    status: String(raw.status ?? 'PRESENT'),
    checkIn: raw.checkIn as string | null | undefined,
    checkOut: raw.checkOut as string | null | undefined,
    hoursWorked: raw.hoursWorked != null ? Number(raw.hoursWorked) : null,
    shift: shift ?? null,
    latitude: raw.latitude != null ? Number(raw.latitude) : null,
    longitude: raw.longitude != null ? Number(raw.longitude) : null,
    locationNote: raw.locationNote as string | null | undefined,
    checkInPhotoUrl: raw.checkInPhotoUrl as string | null | undefined,
    notes: raw.notes as string | null | undefined,
    employee,
  };
}

export function attendanceErrorMessage(error: unknown) {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('403') || msg.includes('forbidden') || msg.includes('permission')) {
      return 'You do not have permission for this attendance action.';
    }
    if (msg.includes('network') || msg.includes('fetch')) {
      return 'Network error — check your connection and try again.';
    }
    if (msg.includes('face')) return error.message;
    if (msg.includes('geofence') || msg.includes('outside')) return error.message;
    if (msg.includes('device')) return error.message;
    return error.message;
  }
  return 'Attendance action failed. Please try again.';
}
