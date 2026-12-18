# Manufacturing industry — complete business flow (Gumasta ERP)

Platform knowledge for RAG and AI assistants. **Live amounts, bill numbers, and stock qty** always come from APIs (desk, treasury, reports), not from this document.

## 1. Organisation & scope

- **Tenant** = one company subscription; **industry** = MANUFACTURING.
- **Legal entities** = GST child companies; each **retail branch** maps to one legal entity.
- **Depot / factory** = production and central stock; **retail branches** sell FG at counter/POS.
- **Branch isolation**: every sale, stock, cash, and attendance action is scoped by `retail_branch_id`. Never mix branches without explicit transfer workflows.

## 2. Master data → operations chain

1. **Products & BOM** — FG variants, raw materials, processing recipes.
2. **Procurement** — PO, GRN, supplier bills (GST input).
3. **Processing / production** — consume RM, produce FG batches, tank/lot traceability where enabled.
4. **Warehouse & transfer** — depot stock → branch stock request → approve → receive at branch.
5. **Branch on-hand** — what POS can sell; returns to depot go through **return request → approve → depot receive** (stock does not change until depot receives).

## 3. Branch counter & retail sales (day)

**Start day**

- Manager opens **counter session** with opening cash (optional).
- Staff bill on **POS** (cash / UPI / card / split).

**Cash timing (ledger)**

- **Cash bill approved** → one **SALE_RECEIPT** ledger line (same transaction as the sale / receipt).
- Physical cash may still sit in the **biller drawer** until handover; treasury treats open-counter cash separately for deposit caps.

**End shift / handover**

- Biller counts drawer; manager **approves handover** → counter session **closed** (variance on session only).
- Handover is **not** a second ledger transaction — no “count short” OUT lines.
- Count mismatch → fix on **Biller counters** (variance / recount), not a fake expense line.

**Manager safe & bank**

- **Manager safe balance** = authoritative ledger cash at branch (not “period in minus expense” alone).
- **Cash transfer to bank** — pending → approve → posted; branch-scoped lists must filter by branch id, not whole GST unit.
- Deposit max and safe limits use **treasury APIs**, not day-book net shortcut.

## 4. Money: in, out, transfer (day book semantics)

| Kind | Meaning |
|------|---------|
| **Money IN** | Sales receipts (after handover rules), other income |
| **Money OUT** | Approved branch **expenses** (rent, utilities, etc.) |
| **Transfer** | Counter handover, cash deposit, counter-to-counter — one logical event, often two DB legs merged in UI |
| **Handover adjust** | Ledger sync for count variance — **not** expense |

**Branch day book / daily desk** — one IST day: sales by product/staff/invoice, payment split, stock in, ledger by account, day expenses, month book hints (incentive, rent, branch expenses).

## 5. HRM (manufacturing)

- Employees, branches, roles, MPIN/mobile login.
- **Attendance** — punch/face per work date; permissions `manufacture.hrm.*`.
- **Payroll** — salary components, runs (numbers from payroll APIs).
- **Letters / ID** — templates; issuance tracked in HRM.

## 6. Incentives, audit, field

- **Branch incentives** — rules and monthly calculations on branch P&L inputs.
- **Branch auditor desk** — read-focused compliance views.
- **Field / fleet** (if enabled) — routes, vehicle docs, supply bills, e-way.

## 7. GST & finance (reporting)

- Retail bills carry **output GST**; desk shows collected tax for period.
- Full **GSTR / payable** needs reconciliation with purchase input credit (not desk total alone).
- **Inter-company** and org finance for multi-entity groups.

## 8. Manufacturing web vs mobile

- **Web** — owner/HO: masters, procurement, transfers, reports, accounts, agent desk.
- **Mobile branch desk** — sales, stock request/receive/return, cash ledger, attendance; uses **platform API** host, tenant at login.

## 9. AI agent (manufacturing)

- Questions like “today sales”, “low stock branch”, “cash examination”, “discount by employee” → **metric routing** + **live branch P&L / treasury**.
- Glossary chunks explain *what* a metric means; RAG from rules + this flow doc explains *process*.
- Telugu and English questions supported; permissions gate sensitive topics.

## 10. What not to store in vectors

- Individual invoice lines, customer mobile, full GSTIN dumps, payroll bank accounts.
- Use **search/report APIs** for transactional lookup.

## Keywords (retrieval)

manufacturing flow branch counter handover POS retail sale transfer stock request depot FG cash safe manager bank deposit expense day book GST incentive attendance payroll COF multi entity child company branch desk agent Treasury period handover adjust shortage హాండోవర్ నగదు ఖర్చు అమ్మకాలు శాఖ
