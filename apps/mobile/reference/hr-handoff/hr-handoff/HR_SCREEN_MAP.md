# Screen → components → endpoint → permission

| Screen (prototype name) | Built from | Endpoint(s) | Permission |
|---|---|---|---|
| Home | StatTiles, Banner(warn), Row (This week), Card tiles, Stepper3 | hrm/employees, hrm/attendance (today), payroll/runs | hrm.read |
| Attendance · Day / Month | ChipRow, StatTiles, Row, MonthCalendar strip | GET hrm/attendance | hrm.read |
| Attendance sheet · Mark / Manual punch | BottomSheet, FormSheet | POST hrm/attendance, hrmAttendancePunch | hrm.manage |
| People list | Row, ChipRow, search | GET hrm/employees?workforceScope=company | hrm.read |
| Add / Edit employee | FormSheet | POST / PUT hrm/employees | hrm.manage |
| Employee page (5 tabs) | PageHeader, ChipRow, KV, Btn, MonthCalendar, RowGroup | GET hrm/employees/:id, id-card, documents, invite, devices | read / manage |
| Compensation | FormSheet, KV | PUT hrm/employees/:id | hrm.manage |
| Documents | Row, FormSheet | POST/DELETE :id/documents, POST hrm/documents/uploads | hrm.manage |
| Payroll tab | Row, Pill, FormSheet (advance, deduction) | GET runs, advances, deductions; POST advances, deductions | read / manage |
| Run page | see `PayrollRunScreen.example.tsx` | POST runs, PATCH runs/:id/status, PATCH runs/:runId/lines/:lineId | hrm.manage |
| More | Row groups | none | |
| HR inbox | ChipRow, ApprovalCard, EmptyState | flags, corrections, face/enrollments/pending, leave/requests, employee-movements, exit, pending staff | manage / approve |
| Leave (Pending / All / Balances) | ChipRow, ApprovalCard, Row, FormSheet, ConfirmSheet | leave/requests, requests/:id, revoke, balances, balances/init | manage |
| Masters (5) | MasterListPage | departments, designations, shifts, work-sites, leave/types | hrm.manage |
| Branch incentives | Row, Pill | /hrm/incentives data (read) | hrm.read |
| Reports | Card, StatTiles, KV | derived from attendance + payroll preview | manufacture.reports |
