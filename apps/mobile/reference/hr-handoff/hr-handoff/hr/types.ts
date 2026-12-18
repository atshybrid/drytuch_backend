// Data contract for HR mobile. Base: /api/v1/manufacturing/hrm  (names from the Cursor audit)
export type AttendanceStatus='PRESENT'|'ABSENT'|'HALF_DAY'|'LEAVE'|'HOLIDAY'|'ON_DUTY';
export type LeaveStatus='PENDING'|'APPROVED'|'REJECTED'|'CANCELLED';
export type PayrollRunStatus='DRAFT'|'APPROVED'|'PAID';
export type ExitStatus='PENDING'|'IN_PROGRESS'|'CLEARED';
export type FaceStatus='PENDING'|'ACTIVE'|'REJECTED'|'REVOKED';
export type HrRole='employee'|'branchManager'|'hr';
export interface HrPerms{ read:boolean; manage:boolean; attendanceSelf:boolean; attendanceApprove:boolean; leaveSelf:boolean; branchManage:boolean; mfgManage:boolean }
export interface PunchEvent{ at:string; kind:'IN'|'OUT'; faceConfidence?:number; insideGeofence:boolean; manual?:boolean; voided?:boolean }
export interface AttendanceDay{ date:string; status:AttendanceStatus; punches:PunchEvent[]; correctionPending?:boolean }
export interface LeaveRequest{ id:string; employeeId:string; employeeName:string; type:string; from:string; to:string; days:number; status:LeaveStatus; balanceBefore:number; balanceAfter:number }
export interface Correction{ id:string; employeeName:string; date:string; kind:'MISSED_IN'|'MISSED_OUT'|'WRONG_TIME'; requestedTime:string; reason:string; status:'PENDING'|'APPROVED'|'REJECTED' }
export interface PayslipLine{ label:string; amount:number }
export interface Payslip{ month:string; status:PayrollRunStatus|'PREVIEW'; earnings:PayslipLine[]; deductions:PayslipLine[]; gross:number; net:number; payableDays:number }
export interface InboxCounts{ face:number; flags:number; corrections:number; leave:number; movements:number; exit:number }
export interface HrActions{
  punch(kind:'IN'|'OUT'):Promise<{ok:true}|{ok:false;reason:'GEOFENCE'|'FACE'|'OTHER'}>;
  requestCorrection(date:string,c:Omit<Correction,'id'|'status'|'employeeName'>):Promise<void>;
  decideLeave(id:string,approve:boolean):Promise<void>;
  decideCorrection(id:string,approve:boolean):Promise<void>;
  manualPunch(employeeId:string,kind:'IN'|'OUT',time:string,reason:string):Promise<void>;
  voidCheckout(employeeId:string,date:string):Promise<void>;
  decideFace(id:string,approve:boolean):Promise<void>;
  setExitItem(id:string,item:string,done:boolean):Promise<void>;
  markExitCleared(id:string):Promise<void>;
}

// ---- HR admin additions (names from reference/HR_ADMIN_AUDIT.md) ----
export type DocType='AADHAAR'|'PAN'|'PHOTO'|'BANK_ACCOUNT'|'OFFER_LETTER'|'AGREEMENT'|'EXPERIENCE_CERTIFICATE'|'OTHER';
export type AdvanceRecovery='AUTO_CAP'|'FIXED_MONTHLY'|'ONE_TIME';
export type AdvanceStatus='OPEN'|'PARTIALLY_RECOVERED'|'CLOSED';
export type DeductionType='FINE'|'ADVANCE_RECOVERY'|'OTHER';
export type DeductionSchedule='ONE_TIME'|'MONTHLY';
export type MovementType='TRANSFER'|'DEPUTATION';
export type FlagSeverity='LOW'|'MEDIUM'|'HIGH';
export type IncentiveRunStatus='DRAFT'|'FINALIZED'|'PAID';
/** PATCH hrm/face/enrollments/:id/review body decision 'APPROVED' | 'REJECTED' -> stored status 'ACTIVE' | 'REJECTED' */
export interface FaceReviewBody{ decision:'APPROVED'|'REJECTED' }
export interface PayrollLinePatch{ incentives?:number; branchIncentive?:number; tdsDeduction?:number; fineDeduction?:number; advanceRecovery?:number; advanceInterest?:number; otherDeduction?:number; manualAdjustment?:number; notes?:string }
export interface ReviewLeaveBody{ status:'APPROVED'|'REJECTED'; rejectionReason?:string; retailBranchId?:string }
export interface ShiftDto{ code:string; name:string; startTime:string; endTime:string; graceMinutes:number; isActive?:boolean } // no weekly off / break
export interface WorkSiteDto{ name:string; latitude:number; longitude:number; geofenceRadiusM:number }
export const HRM_ENDPOINTS={
 employees:'GET/POST hrm/employees · GET/PUT/DELETE hrm/employees/:id · POST :id/invite · POST :id/documents · GET :id/id-card',
 org:'hrm/departments · hrm/designations · hrm/shifts · hrm/work-sites · GET hrm/geo-config · GET hrm/roles',
 attendance:'GET/POST hrm/attendance · GET punches · GET/POST corrections, PATCH corrections/:id · GET flags, PATCH flags/review, hr-verify · GET face/enrollments/pending, PATCH review · POST/DELETE hrm/devices',
 leave:'hrm/leave/types · policies · balances (POST init, PATCH :id) · GET/POST requests, PATCH requests/:id, POST requests/:id/revoke',
 payroll:'GET payroll/preview · POST payroll/runs · GET runs, runs/:id · PATCH runs/:id/status {APPROVED|PAID} · PATCH runs/:runId/lines/:lineId · GET/POST advances · GET/POST deductions',
 lifecycle:'GET/POST hrm/employee-movements, :id/approve, :id/reject · GET/POST hrm/exit, PATCH hrm/exit/:id',
} as const;
