# Manufacturing trade branch — counter API (implemented)

Base: `/api/v1/manufacturing/retail-branches/:branchId/counter`  
Auth: Bearer + tenant context. Responses wrapped as `{ data: ... }` (standard Gumasta envelope).

---

## 1) GET `/counter/today`

**Request:** no body.

**Sample response `data`:**

```json
{
  "billingStatus": "NOT_OPENED",
  "billingOpen": false,
  "businessDate": "2025-09-22",
  "todayCalendarDate": "2025-09-22",
  "displayDate": "Mon, 22 Sept, 2025",
  "requiresPriorSettlement": false,
  "pendingSettlementDate": null,
  "awaitingManagerApproval": false,
  "permissions": {
    "mustOpenCounterToBill": true,
    "canOpenCounter": true,
    "canCloseCounter": true,
    "canBillWithoutCounterOpen": false,
    "canApproveCounterSettlement": false
  },
  "session": null,
  "staleSession": null,
  "shiftTotals": {
    "cashSales": 0,
    "upiSales": 0,
    "cardSales": 0,
    "otherSales": 0,
    "totalSales": 0,
    "billCount": 0,
    "cashExpenses": 0,
    "returns": 0,
    "expectedCashInDrawer": 0,
    "netHandoverCash": 0
  },
  "salesTrend": {
    "totalSalesPctVsYesterday": null,
    "billCountPctVsYesterday": null
  }
}
```

**Counter OPEN (biller, today):**

```json
{
  "billingStatus": "OPEN",
  "billingOpen": true,
  "businessDate": "2025-09-22",
  "todayCalendarDate": "2025-09-22",
  "permissions": { "mustOpenCounterToBill": true, "canOpenCounter": true, "canCloseCounter": true, "canBillWithoutCounterOpen": false, "canApproveCounterSettlement": false },
  "session": {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "retailBranchId": "…",
    "employeeUserId": "…",
    "employeeName": "Ravi Kumar",
    "businessDate": "2025-09-22",
    "status": "OPEN",
    "openedAt": "2025-09-22T09:04:00.000Z",
    "openingCash": 5000,
    "runningMinutes": 72
  },
  "staleSession": null,
  "shiftTotals": {
    "cashSales": 32400,
    "upiSales": 46800,
    "cardSales": 5300,
    "otherSales": 0,
    "totalSales": 84500,
    "billCount": 42,
    "cashExpenses": 3450,
    "returns": 1250,
    "expectedCashInDrawer": 33650,
    "netHandoverCash": 33650
  }
}
```

**OPEN_STALE (yesterday shift still open):**

```json
{
  "billingStatus": "OPEN_STALE",
  "billingOpen": true,
  "businessDate": "2025-09-21",
  "todayCalendarDate": "2025-09-22",
  "requiresPriorSettlement": true,
  "session": null,
  "staleSession": {
    "id": "…",
    "employeeName": "Ravi Kumar",
    "businessDate": "2025-09-21",
    "status": "OPEN",
    "openingCash": 3000,
    "openedAt": "2025-09-21T09:00:00.000Z"
  },
  "shiftTotals": { "cashSales": 32400, "upiSales": 46800, "…": "…" }
}
```

**CLOSED_PENDING (biller handover waiting manager):**

```json
{
  "billingStatus": "CLOSED_PENDING",
  "billingOpen": false,
  "awaitingManagerApproval": true,
  "pendingSettlementDate": "2025-09-21",
  "requiresPriorSettlement": true,
  "permissions": { "canOpenCounter": false, "mustOpenCounterToBill": true, "…": "…" }
}
```

---

## 2) POST `/counter/open`

**Request body:**

```json
{
  "openingCash": 5000,
  "businessDate": "2025-09-22",
  "notes": "Morning float"
}
```

`businessDate` / `notes` optional.

**Success `data`:**

```json
{
  "session": {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "retailBranchId": "branch-uuid",
    "employeeUserId": "user-uuid",
    "employeeName": "Ravi Kumar",
    "businessDate": "2025-09-22",
    "status": "OPEN",
    "openedAt": "2025-09-22T03:34:00.000Z",
    "openingCash": 5000
  },
  "billingStatus": "OPEN",
  "billingOpen": true,
  "openedAt": "2025-09-22T03:34:00.000Z"
}
```

**Errors (400/403 body):**

| error | HTTP | message (example) |
|-------|------|-------------------|
| `PRIOR_SETTLEMENT_PENDING` | 400 | Prior settlement must be approved… |
| `STALE_SHIFT_MUST_CLOSE` | 400 | Counter still open for 2025-09-21… |
| `COUNTER_ALREADY_OPEN` | 400 | Counter already open |
| `OPENING_CASH_INVALID` | 400 | Opening cash must be zero or positive |
| `COUNTER_OPEN_NOT_ALLOWED` | 403 | You are not allowed to open counter |

---

## 3) POST `/counter/close`

**Request body:**

```json
{
  "actualCash": 33650,
  "businessDate": "2025-09-21",
  "notes": "Handed to manager"
}
```

**Success (biller → pending):**

```json
{
  "settlement": {
    "id": "session-uuid",
    "status": "CLOSED_PENDING",
    "businessDate": "2025-09-21",
    "expectedCash": 33650,
    "actualCash": 33650,
    "variance": 0,
    "shiftTotals": {
      "cashSales": 32400,
      "upiSales": 46800,
      "cardSales": 5300,
      "returns": 1250,
      "cashExpenses": 3450,
      "netHandoverCash": 33650
    }
  },
  "billingStatus": "CLOSED_PENDING",
  "billingOpen": false
}
```

**Manager close:** `status` / `billingStatus` → `APPROVED` / `CLOSED` immediately.

**Errors:**

| error | When |
|-------|------|
| `COUNTER_NOT_OPEN` | No OPEN session |
| `COUNTER_CLOSE_NOT_ALLOWED` | 403 permission |

---

## 4) POST `/counter/settlements/:settlementId/approve`

**Request body:**

```json
{
  "approved": true,
  "remarks": "Cash verified"
}
```

**Success:**

```json
{
  "settlementId": "session-uuid",
  "status": "APPROVED",
  "billingStatus": "CLOSED",
  "billingOpen": false
}
```

Reject: `"approved": false` → `status: "REJECTED"`.

**Errors:** `NOT_APPROVER` (403), `SETTLEMENT_NOT_FOUND` (404), `ALREADY_APPROVED` (400).

---

## 5) Billing guard — `POST /manufacturing/sales/bills`

When `retailBranchId` set and user is biller (not `manufacture.branch.manage`):

**400 example:**

```json
{
  "statusCode": 400,
  "message": "Your counter is not open. Open counter with opening cash before billing.",
  "error": "COUNTER_NOT_OPEN"
}
```

Other codes: `PRIOR_SETTLEMENT_PENDING`, `STALE_SHIFT_MUST_CLOSE`.

---

## Mobile wiring

| Hook / screen | API |
|---------------|-----|
| `useBranchCounterDesk` | GET today, POST open/close |
| `BranchSaleScreen` | GET today + sales report |
| `BranchBillingGateScreen` | GET today → route; POST open |
| `BranchCounterHandoverScreen` | POST close |

**DB:** table `manufacture.retail_branch_counter_sessions`. Run migration SQL if not applied:

`packages/database/prisma/migrations/20260921120000_retail_branch_counter_sessions/migration.sql`
