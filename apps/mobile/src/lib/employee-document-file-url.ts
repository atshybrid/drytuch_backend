import { API_BASE_URL } from '../config';

/** Authenticated stream — same host as API; works with adb reverse / LAN. */
export function employeeDocumentFileApiUrl(docId: string): string {
  return `${API_BASE_URL}/manufacturing/hrm/employees/me/documents/${encodeURIComponent(docId)}/file`;
}
