# Cafe: Attendance → Counter → Treasury — audit & migration plan

**Status:** Phase 3 mobile (work-state gate, self attendance, settlement review)  
**Do not** delete date-based `business_date` on sessions; it stays for **accounting/reporting**.  
**Do** stop using calendar carryover as the **primary** UX narrative; use **operator work state**.

---

## 1. Audit — what exists today

### Database (reuse)

| Model | Role today | Target |
|-------|------------|--------|
| `CafeStaff` + `CafeStaffAttendance` | Roster + daily check-in/out (`workDate` IST) | Link to counter ops; gate open/bill/checkout |
| `CafeCashSession` | Per `tenant + businessDate + operatorUserId`, status enum | Add optional `attendanceId`; treat **one OPEN session per operator** as truth |
| `CafeCashHandover` | Close counter → `SUBMITTED`; approve → ledger | Split **submit** vs **receive/approve**; uncleared vs cleared (Phase 2) |
| `CafeTreasuryLedgerEntry` | `COUNTER`, `CASH`, `BANK` | Add `UNCLEARED` or interim account / receive step (Phase 2) |
| `CafeBankDeposit`, expenses, purchases | Partial approval flows | Align with owner approval (mostly exists) |

### API (exists)

- `GET/POST cafe/cash/counter/*` — open, close, today, desk-summary  
- `GET cafe/cash/handovers`, `POST …/approve` — **approve posts COUNTER→CASH immediately** (no uncleared step)  
- `GET cafe/cash/treasury/balances`, ledger via treasury service  
- `GET cafe/dashboard`, `GET cafe/cash/pending-counts`  
- Staff attendance: **manager** `GET/POST cafe/staff/attendance/*` only  
- `CafeStaffAttendanceService` (face + geo) — **implemented but not wired** to `CafeController`

### API gaps (target prompt)

- `GET /cafe/work-state/me` — **authoritative** attendance + counter + billing + checkout (Phase 1)  
- `GET /cafe/attendance/me`, `POST /cafe/attendance/punch` — self service (Phase 1 wire-up)  
- `POST …/handovers/:id/receive` — manager physical receive before cleared cash (Phase 2)  
- Treasury summary: cleared vs uncleared balances (Phase 2)  
- Owner transfer entity if not equivalent to existing flows (audit `CafeBankDeposit` / expenses)

### Mobile (exists)

- Biller: Desk, **Shift**, Passes — counter on Shift / Bill  
- Manager: Desk, Bill, no Shift tab — counter on Bill / Cash handover  
- `CafeCounterGateContext`, `requiresPriorSettlement`, `CafePriorShiftSettlement` — **date-carryover UX**  
- `CafeStaffAttendanceScreen` — **manager roster view**, not employee self check-in UI  
- Finance hub, approvals — partial; treasury labels not uncleared/cleared split

### Permissions

- `cafe.billing`, `cafe.cash.shift`, `cafe.cash.approve`, `cafe.staff` — OK  
- Biller lacks `route.CafeStaffAttendance` in matrix — self attendance needs new capability (Phase 1)

---

## 2. Target state machines (separate enums)

```
Attendance:  NOT_CHECKED_IN | CHECKED_IN | CHECKED_OUT
Counter:     NOT_OPEN | OPEN | CLOSED_PENDING_HANDOVER | CLOSED_SETTLED
Handover:    SUBMITTED | RECEIVED (new) | APPROVED | REJECTED
Treasury:    UNCLEARED → CLEARED (ledger), then BANK / OWNER paths
```

---

## 3. Phased migration (no big-bang rewrite)

### Phase 1 — Work state + gates (current sprint)

1. `GET /cafe/work-state/me` — single response for mobile  
2. Wire `CafeStaffAttendanceService` — self context + face punch  
3. Enforce: **open counter** & **billing** require check-in (when staff roster linked)  
4. Enforce: **check-out** blocked if operator counter `OPEN`  
5. Replace user-facing “close old date before opening today” with **“open session must be closed”** (`OPEN_SESSION_MUST_CLOSE`)  
6. Mobile: consume work-state for labels; biller self-attendance entry (minimal card)

### Phase 2 — Uncleared cash & manager receive (implemented — run SQL migration)

1. `UNCLEARED` treasury account + `COUNTER_HANDOVER_TO_UNCLEARED` / `UNCLEARED_TO_CASH` entry types  
2. `manual_cafe_uncleared_cash.sql` — **run on DB** before ledger posts work  
3. Close/submit handover → COUNTER → UNCLEARED (`unclearedPostedAt`)  
4. `POST /cafe/cash/handovers/:id/receive` — manager physical receipt  
5. `POST …/approve` — UNCLEARED → CASH (cleared), requires receive when uncleared posted  
6. `GET /cafe/cash/treasury/summary` — cleared / uncleared / awaiting receive counts  
7. Mobile: handover detail receive + finance hub treasury summary (partial)

### Phase 3 — UX parity with flow diagram (in progress)

1. Biller operational desk (shift sales, payment split, expected cash) — desk card exists; work-state labels wired  
2. Settlement review step before submit — `CafeShiftSettlementFormCard`  
3. Manager treasury premium layout — partial (Phase 2 finance hub)  
4. Owner bank ledger / transfer flows polish — pending  
5. `GET /cafe/work-state/me` primary in `CafeCounterGateProvider`; desk/bill copy uses blockers  
6. `CafeSelfAttendance` + `POST /cafe/attendance/punch` for billers

### Phase 4 — Config & policy

- `attendanceRequiredForCounter`, `checkoutRequiresManagerApprovedSettlement` on `CafeSettings`  
- Optional `CounterSession.attendanceId` FK

---

## 4. Accounting rule (your core change)

**Today:** `approveHandover` → `postHandoverToCash` (COUNTER → CASH) in one step.  
**Target:** Submit close → **uncleared** only; manager receive + approve → **cleared CASH**.

---

## 5. Testing checklist

- Biller: check-in → open → bill → close → pending → (phase 2 receive) → check-out  
- Biller: check-out while OPEN → `COUNTER_OPEN`  
- Biller: open without check-in → `ATTENDANCE_REQUIRED`  
- Manager: approve biller handover; cannot approve own  
- Manager: open session on old accounting date → message references **session**, not calendar trap  
- Owner: no `counter/open`
