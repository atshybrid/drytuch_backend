import type{AttendanceStatus,HrPerms,LeaveRequest,Payslip}from'./types';
export const inr=(n:number)=>'₹'+Math.round(n).toLocaleString('en-IN');
export const STATUS_LABEL:Record<AttendanceStatus,string>={PRESENT:'Present',HALF_DAY:'Half day',LEAVE:'On leave',ABSENT:'Absent',HOLIDAY:'Holiday',ON_DUTY:'On duty'};
/** Leave approval works for HR and branch managers (API allows branch.manage). Do NOT hide it behind HR-only. */
export const canApproveLeave=(p:HrPerms)=>p.manage||p.mfgManage||p.branchManage;
/** Corrections need attendance.approve; otherwise show locked state, they go to HR. */
export const canApproveCorrection=(p:HrPerms)=>p.attendanceApprove||p.manage||p.mfgManage;
export const canSeeHrInbox=(p:HrPerms)=>p.manage||p.mfgManage;
export const pickRole=(p:HrPerms)=>canSeeHrInbox(p)?'hr':p.branchManage?'branchManager':'employee';
const ov=(a:LeaveRequest,b:LeaveRequest)=>a.id!==b.id&&a.from<=b.to&&b.from<=a.to;
/** Overlap warning text for a pending leave in the same branch. */
export const overlapNote=(l:LeaveRequest,all:LeaveRequest[])=>{const o=all.filter(x=>x.status==='PENDING'||x.status==='APPROVED').find(x=>ov(l,x));return o?`${o.employeeName} is also off ${o.from===o.to?o.from:o.from+' to '+o.to}`:null};
export const payslipTotals=(p:Pick<Payslip,'earnings'|'deductions'>)=>{const gross=p.earnings.reduce((s,x)=>s+x.amount,0),ded=p.deductions.reduce((s,x)=>s+x.amount,0);return{gross,ded,net:gross-ded}};
/** Employees only see APPROVED/PAID payslips; current month is a labelled estimate. */
export const visiblePayslips=(l:Payslip[])=>l.filter(p=>p.status==='APPROVED'||p.status==='PAID'||p.status==='PREVIEW');
export const monthCounts=(days:{status:AttendanceStatus}[])=>days.reduce((r,d)=>{if(d.status==='PRESENT'||d.status==='ON_DUTY')r.present++;else if(d.status==='HALF_DAY')r.half++;else if(d.status==='LEAVE')r.leave++;else if(d.status==='ABSENT')r.absent++;return r},{present:0,half:0,leave:0,absent:0});
export const exitCanClear=(items:{done:boolean}[])=>items.length>0&&items.every(i=>i.done);

// ---- HR admin additions ----
/** No dedicated "void punch" endpoint exists. Do NOT build a void check-out button. Use manual punch or correction. */
export const CAN_VOID_PUNCH=false;
/** Payroll run lines edit: UI only allows DRAFT. Confirm with backend whether it blocks after APPROVED. No reverse exists. */
export const canEditRunLines=(status:'DRAFT'|'APPROVED'|'PAID'|null)=>status==='DRAFT';
export const nextRunAction=(s:'DRAFT'|'APPROVED'|'PAID'|null)=>s===null?'create':s==='DRAFT'?'approve':s==='APPROVED'?'markPaid':'none';
/** HR admin shell: show when user has manufacture.hrm.manage or manufacture.manage. hrm.read only = read-only HR shell (hide every mutate button). */
export const hrAdminMode=(p:{manage:boolean;mfgManage:boolean;read:boolean})=>p.manage||p.mfgManage?'edit':p.read?'readonly':'none';
export const mobileOk=(v:string)=>/^\d{10}$/.test(v);
export const faceDecisionToStatus=(d:'APPROVED'|'REJECTED')=>d==='APPROVED'?'ACTIVE':'REJECTED';
