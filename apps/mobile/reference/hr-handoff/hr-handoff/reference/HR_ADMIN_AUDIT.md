**AUDIT ONLY** — repo nunchi verify chesina snapshot (Manufacturing HRM). API base: `GET/POST … /api/v1/manufacturing/hrm/…`.

---

## G. Cross-cutting (read first)

| Topic | Web | Backend | Permission | Mobile | Gaps |
|--------|-----|---------|------------|--------|------|
| **Permission keys** | `mfg-permissions.ts` | `@RequirePermissions` on controller | See list below | `branch-permissions.ts` | `manufacture.hrm.attendance.approve` seeded but **no separate mobile gate**; corrections use `hrm.manage` on web |
| **`manufacture.hrm.*` keys** | — | DB seeds | `manufacture.hrm.read`, `manufacture.hrm.manage`, `manufacture.hrm.attendance.self`, `manufacture.hrm.attendance.approve`, `manufacture.hrm.leave.self` | Same strings in JWT | Owner bypass: `manufacture.manage` → all |
| **Related (not `hrm.*`)** | Branch desk, expenses | Many routes | `manufacture.branch.manage`, `manufacture.reports`, `manufacture.manage` | Branch-scoped leave if `branch.manage` without `hrm.manage` | Branch manager **cannot** approve leave on mobile (by design in `mfgCanLeaveApprove`) |
| **Mobile shell** | — | — | `getBranchNavProfile()` | **Owner** = `manufacture.manage` → Inbox / Reports / Plant / More. **No dedicated “HR admin” tab shell.** HR with only `hrm.read`+`hrm.manage` → usually **staff** profile unless also `branch.manage` or owner | Company-wide HR admin UX **not modeled** on mobile |
| **Notifications** | — | **NOT PRESENT** (no HRM push/SMS/WhatsApp/email hooks found in API) | — | Inbox aggregates API calls only | All HR alerts = pull/inbox |
| **HR audit log** | — | **NOT PRESENT** (no generic “who changed employee/payroll” table) | — | — | `createdBy`/`reviewedBy` on some rows only |
| **HR dashboards (web)** | `/manufacturing` factory pulse, HRM pages | Report endpoints with `manufacture.reports` + `hrm.read` | `manufacture.reports`, `hrm.read` | Owner **Reports hub**, not HR KPIs | No mobile headcount/attrition dashboard |
| **List conventions** | Query params on web client | e.g. `activeOnly`, `departmentId`, `retailBranchId`, `workforceScope`, `status` | — | Mostly **branch id** on leave/payroll summary | No standard cursor pagination on `hrm/employees` |

**Web HR nav (real routes):** `hrm-sub-nav.tsx` → People `/manufacturing/hrm/employees`, Attendance `/hrm/attendance`, Incentives `/hrm/incentives`, Leave `/hrm?tab=leave`, Payroll `/hrm/payroll`, HR settings `/hrm/settings`, HR setup `/hrm?tab=masters`, Approvals `/manufacturing/branches/staff/pending`. Mobile web: `/m/manufacturing/hrm/employees/*`.

---

## A. Employee master

| Feature | Web UI | API | Body / response (high level) | Permission | Mobile | Gaps |
|---------|--------|-----|------------------------------|------------|--------|------|
| **Create employee** | `/hrm/employees/new`, `/m/.../new` | `POST hrm/employees` | **Mandatory:** `fullName`. Optional: DTO fields below + `warehouseAssignments[]`, `enableLoginAccess` | `hrm.manage` **or** `branch.manage` | `BranchAddEmployeeScreen` → `createEmployee()` | Mobile **branch-oriented** create; no full edit form |
| **Edit employee** | `/hrm/employees/[id]/edit` | `PUT hrm/employees/:id` | `UpdateMfgEmployeeDto` (partial mirror of create + `isActive`, branch links via other APIs) | `hrm.manage` | **NOT PRESENT** | — |
| **Deactivate** | Edit form | `DELETE hrm/employees/:id` | Soft deactivate (`isActive`) | `hrm.manage` | **NOT PRESENT** | — |
| **Get one / list** | People table, command desk | `GET hrm/employees`, `GET hrm/employees/:id` | Query: `activeOnly`, `departmentId`, `employeeType`, `fieldOnly`, `legalEntityId`, `workPlacement`, `retailBranchId`, `workforceScope`=`branch`\|`company`. Response: `employees[]` / rich `employee` + `documentChecklist`, balances, etc. | `hrm.read` or `branch.manage` | Team via **`GET retail-branches/:id`** staff embed, not `hrm/employees` | No company-wide people list on mobile |
| **Fields in DB/DTO** | Forms | — | Personal: `fullName`, `mobile`, `email`, `dateOfBirth`, `address`, `emergencyContact`, `emergencyMobile`. Job: `departmentId`, `designationId`, `shiftId`, `roleCode`, `workPlacement`, `legalEntityId`, `employeeType`, `isFieldStaff`, `workLocation`, `territory`. Pay: `wageType`, `dailyWage`, `monthlySalary`, `salaryBasic/Hra/Ta/Da`, `tdsRatePct`, `pfEnabled`, `esiEnabled`, `incentiveEligible`, `incentivePaySeparately`. Statutory IDs: `panNo`, `aadhaarNo`, bank fields. Dates: `joinedAt`, probation/agreement/resign/last working. | — | Profile self: `hrmMyEmployee()` | **`reportingManager` NOT PRESENT**. **UAN / PF / ESI account numbers NOT PRESENT** (only boolean flags). **Joining ≠ separate from `joinedAt`** |
| **Validations** | UI | Service | Mobile 10-digit if login role `MFG_*`; duplicate mobile check `assertEmployeeMobileAvailable`; dept/designation UUID must exist | — | Add employee validates mobile pattern | — |
| **Employee code** | Auto display | `allocateUniqueEntityCode(..., 'EMP', …)` | Unique `tenantId+employeeCode` | — | Shown from branch staff | — |
| **Bulk CSV/Excel import** | **NOT PRESENT** | **NOT PRESENT** | — | — | — | — |
| **Documents (HR upload)** | Employee edit / HR workspace | `POST hrm/employees/:id/documents`, `DELETE …/documents/:docId`, `POST hrm/documents/uploads` (multipart) | `CreateMfgEmployeeDocumentDto`: `docType`, `title`, `fileUrl`, `fileName?`, `expiresAt?`. Types enum: `AADHAAR`, `PAN`, `PHOTO`, `BANK_ACCOUNT`, `OFFER_LETTER`, `AGREEMENT`, `EXPERIENCE_CERTIFICATE`, `OTHER` | `hrm.manage` | Self: `hrmAddMyEmployeeDocument`, delete, upload helper | **No verification status / verifier** — checklist only (`buildDocumentChecklist`) |
| **ID card** | Settings panel + employee actions | `GET hrm/employees/:id/id-card` | PDF + QR payload (employee metadata in service) | `hrm.read` or `branch.manage` | `shareEmployeeIdCardPdf/Qr` from `BranchTeamScreen` | — |
| **History / timeline** | Partial (experiences on employee) | `POST/DELETE hrm/employees/:id/experience` | Experience rows | `hrm.manage` | **NOT PRESENT** | **No promotion/salary revision timeline model** — only movements + payroll lines |
| **Invite app login** | Web | `POST hrm/employees/:id/invite` | Provisions user + role | `hrm.manage` | **NOT PRESENT** | — |
| **Warehouse assignment** | Web | `GET/PUT hrm/employees/:id/warehouses` | Assignment DTOs | read / manage | **NOT PRESENT** | — |

---

## B. Organisation setup

| Feature | Web UI | API | Permission | Mobile | Gaps |
|---------|--------|-----|------------|--------|------|
| **Departments** | `/hrm?tab=masters`, settings | `GET/POST/PUT/DELETE hrm/departments` | read / manage | **NOT PRESENT** | — |
| **Designations** | Masters | `GET/POST/PUT/DELETE hrm/designations` (+ `departmentId`, `leavePolicyId` on model) | read+branch.manage / manage | `hrmDesignations()` in add employee only | No CRUD UI |
| **Shifts** | Masters / settings | `GET/POST/PUT/DELETE hrm/shifts` | Fields: `code`, `name`, `startTime`, `endTime`, `graceMinutes`, `isActive` | **NOT PRESENT** | **No weekly off / break fields on shift model** |
| **Grades** | **NOT PRESENT** | **NOT PRESENT** | — | — | — |
| **Branches/plants/depots** | `/manufacturing/branches/*` | Retail branch CRUD elsewhere (`retail-branches`, org) | `branch.manage`, `hrm.manage` for some HR flows | Branch context only | HR mobile tied to **one selected branch** |
| **Geofence** | Branch settings + `HrmFactoryGeoConfig` | `GET hrm/geo-config`; work sites have `latitude`, `longitude`, `geofenceRadiusM` | `hrm.read`; work site CRUD `hrm.manage` | Self sites: `hrmMyWorkSites()` | Factory vs outlet rules split across branch config + work sites |
| **Holiday calendar** | **NOT PRESENT** | **NOT PRESENT** | — | — | Attendance enum has `HOLIDAY` status only |
| **Weekly off rules** | **NOT PRESENT** | **NOT PRESENT** | — | — | — |
| **Work sites / rosters** | HR settings / attendance | `GET/POST/PATCH/DELETE hrm/work-sites`, `POST work-sites/:id/assign`, `GET/POST hrm/rosters` | manage | Field visits use sites | No HR admin mobile |
| **HRM roles catalog** | Team setup | `GET hrm/roles` | `hrm.read` | **NOT PRESENT** | — |

---

## C. Attendance (all employees)

| Feature | Web UI | API | Permission | Mobile | Gaps |
|---------|--------|-----|------------|--------|------|
| **Day records (all staff)** | `/hrm/attendance` → `AttendanceWebTable` | `GET hrm/attendance?from&to&…` | `hrm.read` | **NOT PRESENT** (branch payroll summary only) | No month matrix API name — daily `ManufactureEmployeeAttendance` via GET |
| **Manual mark** | Manual tab / mark panel | `POST hrm/attendance` (`MarkMfgAttendanceDto`) | `hrm.manage` | `BranchManualPunchScreen` → `hrmAttendancePunch` | Mobile punch is **punch API**, not full day mark |
| **Punch list** | Face log | `GET hrm/attendance/punches?from&to&employeeId?` | `hrm.read` or self (+ branch rules) | Self/manager punches | HR all-employee filter on web |
| **Face check-in (server)** | Kiosk panel | `POST hrm/attendance/face-check-in`, `field-check-in` | `hrm.manage` | `BranchFacePunchScreen` | — |
| **Face enroll** | Web panels | `POST hrm/employees/:id/face/enroll`, `GET …/face/enrollment` | manage / self rules | `BranchEmployeeFaceScreen` | — |
| **Face approve queue** | Attendance face approvals | `GET hrm/face/enrollments/pending`, `PATCH …/review` body `{ decision: 'APPROVED' \| 'REJECTED' }` → DB status **`ACTIVE`** / `REJECTED` | `hrm.manage` | `BranchAttendanceScreen` + `usePendingFaceEnrollments` | API decision **`APPROVED`** not equal enum name **`ACTIVE`** |
| **Corrections** | Manual correction tab | `GET/POST hrm/attendance/corrections`, `PATCH …/:id` status **`PENDING`/`APPROVED`/`REJECTED`** | approve permission on patch: `hrm.manage` / `attendance.approve` | **NOT PRESENT** | — |
| **Flags / anomalies** | HR verify panel | `GET hrm/attendance/flags`, `PATCH …/review`, `PATCH …/hr-verify` | manage / approve | **NOT PRESENT** | `flagType` string e.g. `FACE_PUNCH_REJECTED`; severity **`LOW`/`MEDIUM`/`HIGH`** |
| **HR verify request** | Panel | `POST hrm/attendance/hr-verify-request` | manage / self | **NOT PRESENT** | — |
| **Device bind** | **NOT PRESENT** UI found | `POST hrm/devices/bind`, `DELETE hrm/devices/:id` | manage / self | **NOT PRESENT** | No “phone change approval” workflow |
| **Offline sync** | — | `POST hrm/attendance/sync` | manage / self | **NOT PRESENT** | Punch model: `isOfflineSync`, `clientEventId` |
| **Late / OT / half-day** | Computed in payroll/attendance services | `ManufactureAttendanceStatus`: **`PRESENT`/`ABSENT`/`HALF_DAY`/`LEAVE`/`HOLIDAY`/`ON_DUTY`** | — | — | **No configurable OT rules endpoint** — logic in services/utils |
| **Void punch** | **NOT PRESENT** as named | **NOT PRESENT** dedicated endpoint | — | — | — |

---

## D. Leave

| Feature | Web UI | API | Permission | Mobile | Gaps |
|---------|--------|-----|------------|--------|------|
| **Leave types** | Leave desk / masters | `GET/POST/PUT/DELETE hrm/leave/types` | read / manage | `hrmLeaveTypes()` (self flow) | No admin CRUD mobile |
| **Policies / accrual** | `/hrm?tab=leave`, settings | `GET/POST/PATCH hrm/leave/policies`, `PUT policies/role-rules`, `GET policies/preview` | read / manage | **NOT PRESENT** | **Encashment / comp-off / carry-forward NOT PRESENT** in code search |
| **Balances** | Leave desk | `GET hrm/leave/balances`, `POST balances/init`, `PATCH balances/:id` (`allotted`) | read / manage | Self: `hrmMyLeaveBalances()` | No HR adjust on mobile |
| **Requests list** | Leave desk | `GET hrm/leave/requests?status&retailBranchId` | `hrm.read` or `branch.manage` | `hrmLeaveRequests` **branch-scoped** | **No company-wide filter on mobile** |
| **Apply (self)** | — | `POST hrm/leave/me/requests` | `leave.self` / manage | Leave feature adapter | — |
| **Apply on behalf** | Web desk | `POST hrm/leave/requests` (`ApplyMfgLeaveDto` incl. `employeeId`) | `hrm.manage` | **NOT PRESENT** | — |
| **Approve/reject** | Web + branch | `PATCH hrm/leave/requests/:id` (`ReviewMfgLeaveDto`: `status` **`APPROVED`/`REJECTED`**, `rejectionReason?`, `retailBranchId?`) | `hrm.manage` or `branch.manage` (branch must pass `retailBranchId`) | `BranchLeaveApprovalsScreen` → `reviewHrmLeaveRequest` | Owner inbox counts pending leave **per selected branch** only |
| **Cancel / revoke** | Web | `POST me/.../cancel`; `POST requests/:id/revoke` (HR) | self+manage / manage | Self cancel via patch API | Revoke **NOT on mobile** |
| **Status enum** | — | **`PENDING`/`APPROVED`/`REJECTED`/`CANCELLED`** | — | — | — |
| **Company leave calendar** | **NOT PRESENT** | **NOT PRESENT** | — | — | — |

---

## E. Payroll

| Feature | Web UI | API | Permission | Mobile | Gaps |
|---------|--------|-----|------------|--------|------|
| **Salary structure master** | Employee CTC + presets (`designation-compensation-presets.ts`) | Fields on **employee row** (basic/HRA/TA/DA, wage type) — **no separate components master table** | `hrm.manage` to edit employee | Self read via `hrmMyCompensation` | Not a reusable “structure template” API |
| **Preview** | `/hrm/payroll` | `GET hrm/payroll/preview?from&to&legalEntityId&retailBranchId&employeeId` | `hrm.read` or `branch.manage` | **NOT PRESENT** (uses branch summary below) | — |
| **Payroll runs** | Payroll desk | `POST hrm/payroll/runs`, `GET runs`, `GET runs/:id`, `PATCH runs/:id/status` body `{ status: 'APPROVED' \| 'PAID' }`, `PATCH runs/:runId/lines/:lineId` | manage / read | **NOT PRESENT** | Status enum: **`DRAFT`/`APPROVED`/`PAID`** only — **no reverse**, no “lock attendance” step |
| **Line edits** | Web desk | `UpdateMfgPayrollLineDto`: `incentives`, `branchIncentive`, `tdsDeduction`, `fineDeduction`, `advanceRecovery`, `advanceInterest`, `otherDeduction`, `manualAdjustment`, `notes` | manage | — | PF/ESI/PT computed in `manufacturing-hrm-payroll.util.ts` (not fully enumerated here) |
| **Payslip PDF** | Web + employee | `GET hrm/my-payslips`, `GET my-payslips/:lineId` | self + read | `BranchMyPayScreen` | HR bulk payslip send **NOT PRESENT** |
| **Bank transfer file** | **NOT PRESENT** | **NOT PRESENT** | — | — | — |
| **Advances / loans** | HR advanced panels | `GET/POST hrm/advances`; recovery modes **`AUTO_CAP`/`FIXED_MONTHLY`/`ONE_TIME`**; status **`OPEN`/`PARTIALLY_RECOVERED`/`CLOSED`** | manage | **NOT PRESENT** | — |
| **Deductions / fines** | Panels | `GET/POST hrm/deductions`; types **`FINE`/`ADVANCE_RECOVERY`/`OTHER`**; schedule **`ONE_TIME`/`MONTHLY`** | manage | **NOT PRESENT** | — |
| **Branch incentive in payroll** | `/hrm/incentives`, branch pages | Branch incentive runs separate schema (`ManufactureRetailIncentiveRunStatus` **`DRAFT`/`FINALIZED`/`PAID`**) + payroll line `branchIncentive` | — | — | — |
| **F&F settlement** | Exit checklist | `GET/POST hrm/exit`, `PATCH hrm/exit/:id` | manage | **NOT PRESENT** | Checklist keys incl. `experience_letter` in advanced service |
| **Statutory challan / LWF** | **NOT PRESENT** dedicated | Partial calc in payroll util | — | — | **PT slabs / TDS challan exports NOT PRESENT** as named features |
| **Mobile “payroll read-only”** | — | `GET retail-branches/:id/payroll-summary?from&to` | branch desk perms | `BranchEmployeePayrollScreen` | **Not** `hrm/payroll/runs` — branch summary only |

---

## F. Lifecycle

| Feature | Web UI | API | Permission | Mobile | Gaps |
|---------|--------|-----|------------|--------|------|
| **Onboarding checklist** | Document checklist on employee | Doc checklist helper | — | Profile docs | Not a workflow engine |
| **Probation / confirmation** | Fields `probationEndDate` on employee | Via `PUT employee` | manage | **NOT PRESENT** | **No confirmation action/status** |
| **Transfer / deputation** | `/hrm/employee-movements` | `GET/POST hrm/employee-movements`, `POST …/:id/approve`, `…/reject` — type **`TRANSFER`/`DEPUTATION`**, status **`PENDING`/`APPROVED`/`REJECTED`/`CANCELLED`** | read / manage | **NOT PRESENT** | — |
| **Resignation / exit** | Exit panels | Employee `resignedAt`, `lastWorkingDate`; exit clearance status **`PENDING`/`IN_PROGRESS`/`CLEARED`** | manage | **NOT PRESENT** | — |
| **Recruitment / KRA / training / helpdesk / announcements / assets** | **NOT PRESENT** | **NOT PRESENT** | — | — | — |

---

## Top 15 backend capabilities with **no** HR admin mobile screen

1. `POST/PATCH hrm/payroll/runs` + line edits + approve/paid  
2. `GET hrm/payroll/preview` (company / entity scoped)  
3. Full `GET hrm/employees` + `PUT/DELETE hrm/employees/:id`  
4. Departments / designations / shifts CRUD  
5. Leave policies, balance init/adjust, apply-on-behalf, revoke  
6. `GET hrm/attendance` all-employee day view + `POST hrm/attendance` manual mark  
7. Attendance corrections + flags + hr-verify flows  
8. Work sites, rosters, `GET hrm/geo-config` admin  
9. `GET/POST hrm/advances`, `hrm/deductions`, `hrm/exit`  
10. Employee movements approve/reject  
11. `POST hrm/employees/:id/invite` + admin document upload on employee  
12. `POST hrm/devices/bind` / device revoke  
13. Pending branch staff approve (`listPendingBranchStaff` / web Approvals page)  
14. `GET hrm/employee-movements` desk  
15. `POST hrm/leave/requests` (on behalf) + company-wide leave list (no `retailBranchId`)

**Mobile partial HR (branch / self, not full admin):** leave approve (`BranchLeaveApprovalsScreen`), face pending review (`BranchAttendanceScreen`), manual punch, add employee, team + ID card, branch payroll summary, owner inbox leave count.

---

## Questions not fully answerable from code alone (without running API)

- Exact **response JSON keys** for every list endpoint (services return `{ employees }`, `{ requests }`, etc., but not all fields documented in OpenAPI).  
- **PF/ESI/PT formula** edge cases and state PT table source.  
- **Face match threshold / liveness** numeric config (likely tenant JSON in `hrm/geo-config` or branch config — needs runtime read).  
- Whether **any** WhatsApp/SMS is triggered outside `apps/api` (e.g. workers) — none in manufacturing HRM module grep.

---

### Design takeaway (meekos kosam)

Mee prototype **Inbox / People / Payroll (RO) / Reports** company-wide HR admin ki **web HRM + backend** tho align avvali; **mobile today** mostly **branch desk + self-service**, `manufacture.hrm.manage` unna HR kuda **dedicated shell ledu** — owner (`manufacture.manage`) inbox matrame, people/payroll runs **web-first**.

Meeru redesign start cheyadaniki ee audit paste chalu; malli same prompt file ga kavali ante cheppandi — `reference/hrm/HR_ADMIN_AUDIT.md` ga save cheyochu (audit-only doc).