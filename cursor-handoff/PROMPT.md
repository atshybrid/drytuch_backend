# Cursor Composer prompt (paste in Agent/Composer, with the folder attached)

Task: Rebuild my Sales/POS module UI to match the attached design EXACTLY, wired into my existing app flow.

Step 0 — Explore first (don't write code yet): find my current Sales/POS screens, navigation setup (where Sales is registered), theme/colors, API/state layer, and printer code. Summarize in 6 bullets, then proceed.

Source of truth:
- `reference/hivery-pos.html` (interactive; behaviour + animation) and `reference/screens/1..11.png` (visuals).
- `pos/*.tsx` + `ui.tsx` = ready React Native implementation. Copy into my project (e.g. `src/features/pos/` and `src/ui/`), fix import paths, follow `.cursor/rules/hivery-pos.mdc`.

Do:
1. Register `PosFlow` (PosNavigator) where my current Sales route is; keep the existing route name and params.
2. Replace sample data in `store.tsx` with my real items/customers/bills API; keep my auth, types and endpoints.
3. Connect `onPaid(bill)` to my create-invoice API; connect Print to my existing printer service (adapter in `printer.ts`).
4. Map `T` tokens to my theme if one exists. Install only missing deps from the rules file.
5. Keep animations as in reference (spring cart bar, swipe remove, discount expand, payment success, thermal feed).

Acceptance: flow = Items grid → Customer sheet → Review (+discount) → Payment → Print animation → Bills list; TypeScript compiles; no existing screen outside Sales changed; side-by-side with screenshots matches.
Don't: redesign, rename my routes/APIs, add new libraries unasked, hardcode hex colors.
