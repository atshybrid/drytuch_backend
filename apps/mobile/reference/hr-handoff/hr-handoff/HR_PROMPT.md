# Cursor Composer prompt: HR mobile

Read `reference/hr.html` (open in browser, switch Employee / Branch manager / HR admin) and `hr/` (types.ts, hrRules.ts, useHrAdapter.example.ts, theme.ts, SlideToConfirm.tsx). Follow `.cursor/rules/hivery-hr.mdc`.

Build three role shells chosen by `pickRole(perms)`:
1. Employee tabs: Today | Attendance | Pay | Me. Face punch sheet (scan, success, outside-geofence error with "Ask HR to verify"), month calendar with day sheet + correction request, payslip list/breakdown (current month = labelled estimate), advance read-only, ID card with QR (GET hrm/employees/:id/id-card), documents checklist.
2. Branch manager tabs: Team | Desk | Approvals | Calendar. Leave approval with overlap warning and balance after; corrections locked without attendance.approve; manual punch and void checkout (reason required); read-only branch payroll preview.
3. HR admin: manages ALL employees. No self punch / "my" screens. Tabs: Home | Attendance | People | Payroll | More. Source of truth: `reference/HR_ADMIN_AUDIT.md`.
   - Home: counts, "N items need you", present by branch, payroll status (tap -> run), This week (agreement expiry from document expiresAt, birthdays and anniversaries from employee dates, derived on device), shortcuts.
   - Attendance: Day | Month + branch chips. GET hrm/attendance for all staff. Row sheet: manual punch (hrmAttendancePunch), "Mark the day" (POST hrm/attendance with status), open employee. NO void-punch endpoint exists: do not build it.
   - People: company-wide GET hrm/employees (workforceScope=company), search, branch chips, Inactive toggle. Add employee (POST, only fullName mandatory, duplicate mobile check, 10-digit mobile), Employee page: Overview (Edit PUT, Invite POST :id/invite, Unbind phone DELETE devices/:id, Start exit POST hrm/exit, Deactivate DELETE slide-to-confirm), Attendance calendar, Leave (balances, apply on behalf, adjust), Pay (compensation fields basic/HRA/TA/DA/tdsRatePct/pfEnabled/esiEnabled/incentiveEligible, payslips), Documents (upload by DocType enum; no verified status).
   - Payroll: runs list; Create run (POST payroll/runs), edit lines while DRAFT (PATCH lines with the PayrollLinePatch fields), Approve then Mark paid via slide-to-confirm (PATCH runs/:id/status). No reverse, no lock-attendance step, no bank file. Advances (POST, recovery AUTO_CAP/FIXED_MONTHLY/ONE_TIME) and Deductions (POST, FINE/ADVANCE_RECOVERY/OTHER, ONE_TIME/MONTHLY).
   - More: HR inbox segments (Faces, Flags, Corrections, Leave, Moves incl. New movement, Staff approvals, Exit), Leave (Pending, All requests with Revoke, Balances with adjust and init), Setup masters (Departments, Designations, Shifts, Work sites and geofence, Leave types: CRUD), Branch incentives (read), Reports (derived, read-only).
   - Mobile today has no HR shell: add getBranchNavProfile branch for hrm.manage users.
Fix while here: (a) leave approval is hidden for branch managers by mfgCanLeaveApprove although PATCH hrm/leave/requests/:id allows branch.manage with retailBranchId: ask the owner and fix or keep; (b) merge duplicate entry points; (c) wire adapters to real endpoints, using optimistic update + rollback.
Backend gaps to list in the PR, not fake in UI: HR push notifications (Updates list is a placeholder), shift-based late, holiday master, regularization wiring, offline punch sync.

Ask me before coding if unclear (open questions from the audit): list-endpoint JSON keys; face match threshold config; PF/ESI/PT formulas; whether line edits are blocked after APPROVED; what pending branch staff approve/reject endpoints are; what DELETE hrm/devices/:id does to the phone; whether POST leave/balances/init overwrites.


## REUSE CONTRACT (read before writing any code)
Read `HR_COMPONENTS.md`, `HR_FLOWS.md`, `HR_SCREEN_MAP.md`. Build order:
1. Copy `hr/ui/*`, `hr/SlideToConfirm.tsx`, `hr/theme.ts`, `hr/hrRules.ts`, `hr/types.ts` into the app. Reuse the app's existing Biller/Manager components where they match (SlideToConfirm, theme, HoneyFab not needed here). Do not create a second copy of anything that already exists in the repo; import the existing one and add a prop.
2. Build the HR shell (tabs Home | Attendance | People | Payroll | More) and gate it with `hrAdminMode`.
3. Build screens as thin compositions using only the shared parts. Every form is a `FormSheet`, every irreversible action is a `ConfirmSheet`, every approval is an `ApprovalCard`, every master is a `MasterListPage`, every list line is a `Row`.
4. Wire adapters per `useHrAdapter.example.ts` (optimistic update + rollback).
5. When you need something new, extend the shared part (new prop) and add one line to `HR_COMPONENTS.md`. Never fork it.
Definition of done: no `Alert.alert`, no screen-local copy of Row/Pill/Btn/sheet, every money or irreversible action slides, every disabled button explains why, tabular numerals for numbers, and the screens match `reference/hr.html`.
