# Gumasta — Offer & Appointment Letters (Cursor integration guide)

Use this **one step at a time**. Do not paste “build the whole feature” in one shot.

Visual + PDF source of truth: `reference/idcard/lib/letters.js` (same repo path as ID cards: `reference/idcard/lib/template.js`).

Optional standalone studio zip: `id-card-studio` → copy `lib/letters.js`, `lib/generator.js`, `public/letters.html` into `reference/idcard/` (already done if you pulled latest repo).

If your zip includes a **`gumasta/`** folder (`letters.service.ts`, `LetterEditorScreen.tsx`, …), treat those as **reference implementations** and adapt paths marked `ADAPT` to Nest + Prisma + `@gumasta/mobile-api`.

---

## 1. When to use which letter

| Letter | Typical use |
|--------|-------------|
| **Offer** | Before joining — CTC, joining date, offer validity, acceptance block. Annexure A salary. |
| **Appointment** | After offer accepted / on joining — full terms (probation, notice, IP, policies). Same Annexure A. |

**Salary rules (auto from annual CTC)** — see `computeSalary()` in `reference/idcard/lib/letters.js`:

- Basic = `basicPct` % of CTC (default 40)
- HRA = `hraPct` % of Basic (40; 50 for metro)
- Employer PF 12% (cap when `pfCapped`)
- Gratuity 4.81% of Basic
- Special allowance = balance
- Take-home ≈ gross − employee PF − PT (₹200/mo above ₹20k gross)

HR can override any field in `overrides` JSON; load merges **employee + company + payroll** then applies overrides.

---

## 2. Product flow (mobile + API)

1. **Load** — `GET …/employees/:id/letters/:type` → merged form (master data + saved overrides + status).
2. **Edit** — HR changes fields; CTC recalculates take-home client-side (`POST …/letters/salary` or local `computeSalary`).
3. **Save** — `PATCH …/letters/:type` → only changed keys in `overrides` column.
4. **Preview** — `GET …/letters/:type/preview.html` → WebView (draft shows ref as `DRAFT` until issued).
5. **PDF** — `GET …/letters/:type.pdf` → Puppeteer A4 (same HTML as preview).
6. **Issue** — `POST …/letters/:type/issue` → assigns ref `GF/HR/YYYY/NNNN`, status `ISSUED`, locked; further PATCH → **409**.

Permissions: `manufacture.hrm.manage` (same family as ID card export).

---

## 3. Architecture in Gumasta

| Layer | Location |
|-------|----------|
| HTML/PDF template | `reference/idcard/lib/letters.js` (do not fork layout into TS) |
| Bridge | `apps/api/.../manufacturing-hrm-letter-template.bridge.ts` (mirror id-card bridge) |
| Service | `apps/api/.../manufacturing-hrm-letters.service.ts` — merge, save, preview, pdf, issue |
| Routes | `manufacturing.controller.ts` under `hrm/employees/:id/letters/…` |
| DB | `manufacture.employee_letters`, `manufacture.hrm_letter_ref_sequences` |
| Mobile API | `packages/mobile-api` — `hrmEmployeeLetter*` methods |
| Mobile UI | `apps/mobile/.../HrLetterEditorScreen.tsx` — tabs offer/appointment, WebView, share PDF |

---

## 4. Cursor prompts (paste in order)

### Prompt 1 — Database (Step 1)

```
Add manufacture employee letter tables to Gumasta:
- Use packages/database/prisma/schema.prisma models ManufactureEmployeeLetter and ManufactureHrmLetterRefSequence (already scaffolded if present).
- Apply infrastructure/local/manual_employee_letters.sql on local Docker Postgres (DATABASE_URL from root .env).
- Run prisma generate only; do not wipe data.
- Confirm unique (tenant_id, employee_id, letter_type) and overrides jsonb default {}.
```

**Local apply:**

```bash
bash scripts/local-industry-db.sh status   # confirm DB
psql "$DATABASE_URL" -f infrastructure/local/manual_employee_letters.sql
pnpm --filter @gumasta/database prisma generate
```

If Prisma migrate is used instead of manual SQL, create a additive migration only — no tenant DELETE.

---

### Prompt 2 — Service + merge logic

```
Implement manufacturing-hrm-letters.service.ts:
- loadMergedLetter(tenantId, employeeId, type): build data object matching LETTER_DEFAULTS in reference/idcard/lib/letters.js from ManufactureEmployee, legal entity, hrmConfig (org name, colors, signatory), monthlySalary*12 as ctc when set.
- Deep-merge stored overrides from ManufactureEmployeeLetter.
- saveOverrides: upsert row, status DRAFT, reject if ISSUED (409).
- issueLetter: transaction increment hrm_letter_ref_sequences, set refNo format {legalEntityToken}/HR/{year}/{seq}, status ISSUED, issuedAt/issuedBy.
- previewHtml / pdfBuffer via new letter template bridge calling renderLetterHtml + generateLetterPdf from reference/idcard/lib/generator.js.
Mark ADAPT blocks for column names already on ManufactureEmployee.
Wire into manufacturing-hrm.module.ts.
```

---

### Prompt 3 — Nest routes

```
Add manufacturing.controller routes (Jwt + manufacture.hrm.manage):
GET    hrm/employees/:id/letters/:type
PATCH  hrm/employees/:id/letters/:type
POST   hrm/employees/:id/letters/:type/issue
GET    hrm/employees/:id/letters/:type/preview
GET    hrm/employees/:id/letters/:type.pdf
POST   hrm/letters/salary  (body partial letter data → computeSalary JSON)
Use DTOs in manufacturing.dto.ts; letter type param offer|appointment maps to enum.
```

---

### Prompt 4 — Mobile

```
Add packages/mobile-api hrm letter client methods and HrLetterEditorScreen:
- Entry from HrEmployeeDetailScreen action row "Offer letter" / "Appointment letter".
- Tabs, form fields from merged load, live salary summary, Save / Preview WebView / Share PDF (download to cache + Share) / Issue with confirm.
- Handle 409 when issued — read-only mode.
Reuse HR theme from apps/mobile/src/features/hr/theme.ts; no new color hex outside B tokens.
```

---

### Prompt 5 — Verify

```
Manual test on local API + mobile:
1) Load factory employee, edit CTC, save, preview shows DRAFT ref.
2) PDF share opens WhatsApp-ready file.
3) Issue → ref GF/HR/2026/0001 style, second edit blocked 409.
4) Change employee department on web, reload letter — department updates unless overridden in overrides JSON.
Document any ADAPT lines left in bridge.
```

---

## 5. Field map (LETTER_DEFAULTS → Gumasta)

| Letter field | Gumasta source |
|--------------|----------------|
| candidateName | `ManufactureEmployee.fullName` |
| employeeId | `employeeCode` or id-card display number util |
| designation, department | employee + designationRel |
| workLocation | `workLocation` or branch name |
| ctc | `monthlySalary * 12` or sum of salary components |
| joiningDate | `joinedAt` |
| orgName, colors, signatory | `hrmConfig` / legal entity (same as ID card) |
| pfEnabled | `pfEnabled` |

Full list: `LETTER_DEFAULTS` in `reference/idcard/lib/letters.js`.

---

## 6. Troubleshooting

| Error | Fix |
|-------|-----|
| `letters.js not found` | Copy from id-card-studio zip into `reference/idcard/lib/` |
| Puppeteer fails locally | `CHROME_PATH` or install Chrome; same as ID card PDF |
| 409 on save | Letter issued — duplicate or new employee/type row |
| Empty org block | Fill manufacturing HRM settings / legal entity on web |

Paste **Step 1** errors (psql / prisma) into Cursor chat for a targeted fix.
