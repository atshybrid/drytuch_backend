// DATA CONTRACT for Face Attendance. UI only: camera + animation. Matching/anti-spoofing is YOUR backend / face SDK.
export type FaceKind = 'in' | 'out';
export interface FaceResult {
  ok: boolean;
  matchPct?: number;            // 0..100 shown in the match step and tags
  pendingHr?: boolean;          // photo sent for HR approval (no auto punch)
  name: string;
  timeLabel: string;            // "11:52"
  subtitle?: string;            // "Nani Honey · Counter 1" / "Worked 8h 12m today"
  tags?: { label: string; tone?: 'ok' | 'warn' | 'bad' }[]; // On time, Late 12m, Location verified…
  error?: string;               // shown when ok=false
  httpStatus?: number;          // ApiError status for voice / UI classification
}
export interface FaceAttendanceProps {
  kind: FaceKind;
  userName: string;
  branchName: string;
  locationLabel: string;        // "Location verified · 12 m"
  clockLabel: string;           // "11:52"
  /** Called at the match step with the captured selfie. Do liveness + recognition server-side, return the result. */
  onVerify: (photoUri: string, kind: FaceKind) => Promise<FaceResult>;
  /** When face match fails — upload same selfie for HR to approve attendance. */
  onHrVerify?: (photoUri: string, kind: FaceKind) => Promise<FaceResult>;
  onHrVerifySuccess?: () => void | Promise<void>;
  onDone: (r: FaceResult) => void;
  onClose: () => void;
  /** Branch setting: one photo, skip blink/turn/liveness animation */
  quickPunch?: boolean;
}
