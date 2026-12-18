// EXAMPLE ONLY. Cursor: wire to the app's REAL face attendance API. Keep the returned shape (FaceAttendanceProps).
import type { FaceAttendanceProps, FaceKind, FaceResult } from './types';
export function useFaceAdapter(nav: any, kind: FaceKind): FaceAttendanceProps {
  return {
    kind, userName: 'Rachana', branchName: 'Nani Honey', locationLabel: 'Location verified · 12 m', clockLabel: new Date().toTimeString().slice(0, 5),
    onVerify: async (photoUri, k): Promise<FaceResult> => {
      // TODO upload photoUri to the existing attendance endpoint (face match + liveness + geofence server-side).
      // Map the response → FaceResult. ok=false for no match / spoof / outside geofence, with error text.
      return { ok: true, matchPct: 98, name: 'Rachana', timeLabel: new Date().toTimeString().slice(0, 5), subtitle: 'Nani Honey · Counter 1', tags: [{ label: 'On time' }, { label: 'Face match 98%' }, { label: 'Location verified' }] };
    },
    onDone: () => nav.goBack(),   // Biller Home refreshes attendance (checkInMin/checkOutMin) on focus
    onClose: () => nav.goBack(),
  };
}
