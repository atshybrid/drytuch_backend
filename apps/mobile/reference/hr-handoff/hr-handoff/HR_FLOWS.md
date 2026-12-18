# HR admin: advanced flows

Each flow lists the screens it touches, the states, the guard rails and the real endpoint. UI names match `reference/hr.html`.

## 0. Entering the HR shell
`hrAdminMode(perms)` → `edit` (hrm.manage or manufacture.manage) | `readonly` (hrm.read only) | `none`. Readonly hides every create/edit/approve button and shows one `Banner kind="lock"` on Home. Tabs: Home | Attendance | People | Payroll | More. Pushed pages (inbox, employee, run, leave, masters, reports) keep the tab bar and show `PageHeader` with back. Back always returns to the tab that opened it. Deep link `hivery://hr/inbox/leave` opens inbox on that segment.

## 1. Needs-you loop (daily)
Home banner "N items need you" → HR inbox → segment chip with count → `ApprovalCard` → Approve / Decline → card moves to a status pill (Approved/Declined) and count drops → toast. Optimistic update, rollback + inline message on failure (`useHrAdapter.example.ts`). Decline of leave opens `FormSheet` (reason optional). Segments: Faces, Flags, Corrections, Leave, Moves, Staff, Exit.

## 2. New employee → ready to work
1. People → Add → `FormSheet` (name required, mobile 10 digits, duplicate mobile error inline from server, dept, designation, branch, shift, salary).
2. Employee page opens as **Face pending** (amber pill) + documents checklist shows what is missing.
3. Optional: Invite to the app (POST invite) so they can sign in and enrol face. Optional: Upload documents.
4. Employee enrols face on their phone → appears in Inbox → Faces → Approve (`decision: APPROVED` ⇒ status `ACTIVE`).
5. Pill turns green "Enrolled". They can now check in.
Guards: salary and bank details can be added later, but the **pre-run check** (flow 5) warns about missing bank account.

## 3. Attendance anomaly pipeline
Punch (face + geofence) → if face confidence low or outside geofence → **flag** (LOW/MEDIUM/HIGH) → HR inbox → Flags → Mark verified or Dismiss (`hr-verify` / review). Employee missed a punch → **correction request** (PENDING) → manager sees locked card unless `attendance.approve`; HR approves → day record updates. HR can also: Attendance → row → **Mark the day** (POST hrm/attendance) or **Manual punch**. There is no void-punch: fix a wrong punch with a correction or a manual punch. Phone change: Employee → Unbind this phone → ConfirmSheet → they register a new phone.

## 4. Leave lifecycle
Apply (self, or HR "Apply for staff") → PENDING → Approve/Decline (overlap warning "Raju is also asking for 29–30 Oct", balance after approval shown) → APPROVED → optional **Revoke** (reason required, becomes CANCELLED) . Balances: Leave → Balances → person → adjust allotted (reason required). "Set up balances for the year" is a ConfirmSheet. Branch managers: approve with `retailBranchId`; fix the `mfgCanLeaveApprove` gate or confirm with owner.

## 5. Payroll month (the big one)
1. During the month: Advances and Deductions are created from Payroll tab (`FormSheet`). Fixed monthly advances recover automatically.
2. Month end: Payroll → month row ("No run yet · estimate") → **Pre-run check** `Banner`s (derived on device, non-blocking): people with Face pending, missing Bank account document, open flags, pending corrections or leave in the period. Each banner opens the matching inbox segment.
3. **Create draft run** (POST runs) → status DRAFT, stepper at Draft.
4. Tap a person → **Payroll line** `FormSheet` (incentives, branch incentive, manual adjustment, TDS, fine, advance recovery, advance interest, other, notes). Edited rows show "edited".
5. **Approve run** → ConfirmSheet (net payable, warning: lines lock, no reverse) → slide → APPROVED, payslips become visible to staff.
6. Pay from the bank (no file is produced) → **Mark as paid** → slide → PAID.
Open question for backend: are line edits blocked after APPROVED? UI currently only allows DRAFT.

## 6. Movement (transfer / deputation)
Inbox → Moves → New movement (`FormSheet`: person, type, to branch, from, until) → PENDING card → Approve/Reject. On approve the employee's branch context changes from the effective date (backend rule to confirm).

## 7. Exit
Employee → Start exit clearance (`FormSheet`: resigned on, last working day, reason) → Inbox → Exit card with checklist rows → **Mark cleared** only when every item is ticked (button disabled with the reason). After CLEARED: Deactivate (ConfirmSheet). No F&F calculation or letters in the backend yet.

## 8. Setup order
Departments → Designations (need a department) → Shifts → Work sites (lat, lng, radius metres) → Leave types. Employees need a shift, designation and branch work site to check in. A master can be removed from its edit sheet; if employees use it the server error shows inline.

## Cross-cutting UX rules
- Every list: loading skeleton → data → `EmptyState`. Pull to refresh. Long lists paginate client-side until the API offers cursors.
- Every mutation: disable the button, optimistic update, rollback + inline error on failure, toast on success.
- Offline: reads from cache with a grey "Offline" `Banner kind="info"`; mutations are disabled with the reason in the button text.
- Never claim what the backend lacks (holidays, weekly off, grades, bank file, document verification, push notifications, audit log). Show a `Hint` that it stays on the web where useful.
- Notifications do not exist yet: the "Updates" list is pull-only.
