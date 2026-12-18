# HR admin: shared components and the reuse contract

Everything in the HR admin shell is built from the parts below. They live in `hr/ui/` (+ `hr/SlideToConfirm.tsx`, `hr/theme.ts`).
**Rule 1:** before writing any JSX, find the part here. **Rule 2:** if a part almost fits, add a prop to it, never copy it. **Rule 3:** a new screen is a composition file (see `hr/screens/PayrollRunScreen.example.tsx`), it should contain almost no styling.

| Part | File | Use it for | Do not |
|---|---|---|---|
| `Card`, `RowGroup`, `Section` | primitives | Every grouped block and heading | Hand-style a white box |
| `Row` | primitives | Every list line: employees, leave, advances, deductions, payslips, documents, shifts, sites, More menu | Build another row. Use `pills`, `right`, `chevron` |
| `Pill` (ok / warn / mute) | primitives | Status. green = fine, amber = needs action, grey = locked or neutral | Use red. Red is only for destructive text, and we have none |
| `Avatar` | primitives | Initial or icon circle | |
| `Btn` (primary / secondary / caution) | primitives | All buttons. `caution` = Deactivate, Remove, Void-like actions | Make a red button |
| `ChipRow` (+ count) | primitives | Segments and filters: Day/Month, branch, inbox segments, leave tabs | Add tab bars inside a page |
| `StatTiles` | primitives | Today counts, attendance month stats, payroll gross/deductions/net | |
| `KV` | primitives | Label/value lines in sheets and profile | |
| `Banner` (warn / lock / info) | primitives | "N items need you" (warn), missing permission (lock), explanations (info) | Hide a feature silently when permission is missing. Show `lock` |
| `Hint` | primitives | Grey one-line footnote, including "stays on the web" notes | |
| `EmptyState` | primitives | "All clear" and "Nothing yet" | |
| `PageHeader` | primitives | Every pushed page: back, title, sub, optional action | |
| `Stepper3` | primitives | Payroll run DRAFT→APPROVED→PAID. Incentive run DRAFT→FINALIZED→PAID via `labels` | |
| `BottomSheet` | sheets | Container for every sheet | Use `Modal` or `Alert` directly |
| `FormSheet` + `Field[]` | sheets | **Every** form (see list below) | Create a new form screen |
| `ConfirmSheet` (slide) | sheets | Approve run, Mark paid, Deactivate, Unbind phone, Remove master, Set up balances | Use a plain confirm button for these |
| `toast()` / `ToastHost` | sheets | One-line success after any save | `Alert.alert` |
| `ApprovalCard` | patterns | Leave, correction, face enrolment, flag, movement, new staff | One card per type |
| `MasterListPage` | patterns | Departments, Designations, Shifts, Work sites, Leave types and any future master | A new CRUD list screen |
| `MonthCalendar` | MonthCalendar | Employee own month, employee inside HR admin, manager team calendar (marks via `status()`) | |
| `SlideToConfirm` | root | Only through `ConfirmSheet` | |

## Forms that must be a `FormSheet` (fields are data, not new UI)
Add employee, Edit employee, Compensation, Upload document, Invite to app, Start exit, Manual punch, Mark attendance, New advance, New deduction, Create payroll run, Payroll line, Apply leave for staff, Decline with reason, Revoke leave, Leave balances, New movement, every master item.

## Adding a new thing (checklist for Composer)
1. Is it a list? `RowGroup` + `Row`. Needs filters? `ChipRow`.
2. Is it something someone must approve? `ApprovalCard` inside the inbox segment list.
3. Is it a create/edit? `FormSheet` with a `Field[]`.
4. Can it not be undone, or does it move money? `ConfirmSheet`.
5. Is it a CRUD master? `MasterListPage`.
6. Has a lifecycle? Copy `PayrollRunScreen.example.tsx` shape: status → `nextAction()` in `hrRules.ts` → one primary button → `ConfirmSheet`.
7. Still missing something? Extend the part with a prop, update this file, then use it.

## Look and feel (all from `theme.ts`)
White cards on pale green, dark green primary, amber = needs action, grey = locked. Min touch target 44px, buttons 48px. Tabular numbers for all money and counts. Title Case for headings, sentence case for sentences. Money shown as `₹` with Indian grouping via `inr()`.
