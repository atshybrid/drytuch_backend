// Example only: wire to the real hrm endpoints. Pattern = optimistic update + rollback on failure.
import{useState,useCallback}from'react';
import type{LeaveRequest}from'./types';
const BASE='/api/v1/manufacturing/hrm';
export function useLeaveInbox(api:{get:(u:string)=>Promise<any>;post:(u:string,b?:any)=>Promise<any>}){
 const[rows,setRows]=useState<LeaveRequest[]>([]);
 const load=useCallback(async()=>setRows(await api.get(`${BASE}/leave?status=PENDING`)),[api]);
 const decide=useCallback(async(id:string,approve:boolean)=>{const prev=rows;setRows(r=>r.filter(x=>x.id!==id));
  try{await api.post(`${BASE}/leave/${id}/${approve?'approve':'reject'}`)}catch(e){setRows(prev);throw e}},[rows,api]);
 return{rows,load,decide};
}
// Endpoints to confirm against the repo: attendance punch, corrections POST, id-card GET hrm/employees/:id/id-card,
// payslips, face enrolment review, flags, movements, exit clearance.
