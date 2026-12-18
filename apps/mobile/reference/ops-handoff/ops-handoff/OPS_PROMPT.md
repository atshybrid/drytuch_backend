# Branch operations: Cursor Composer handoff

## Install
1. Copy `opsscreen/`, `reference/` and `.cursor/rules/hivery-ops.mdc` into the mobile project (share one `theme.ts`; keep `red`, `redSoft`).
2. Libraries already used earlier: reanimated, svg, expo-linear-gradient, lucide-react-native. (If lucide has no `SimCard`, use `Smartphone`.)
3. Render:
```tsx
const { data, save } = useOpsAdapter(api, branchCode);
if (!data) return <Loading />;
return <OpsScreen data={data} onShare={shareOpsReportPdf} onPickPhoto={openCameraReturnUri /* existing camera, returns uri or null */} onSave={save} />;
```

## Composer prompt (paste as is)
```
Rebuild the Branch operations screen exactly like reference/hivery-branch-operations.html and the PNGs (op1 = today, op2 = log sheet, op3 and op4 = report).
Code exists in opsscreen/. Rules: .cursor/rules/hivery-ops.mdc.
1. Keep layout, spacing, colors, copy unchanged. White + green. No new libraries.
2. Create ONE adapter (opsscreen/useOpsAdapter.ts, start from the .example) mapping our tools-service and hygiene APIs to opsscreen/types.ts.
   - Each task needs a frequency (everyDays 1 | 7 | 30). Daily tasks need a dueTime ("10:00"). If our backend has no frequency or due time, add those fields to the task master and tell me what you added. Do NOT hardcode.
   - Load all logs of the current month plus the latest log before the month per task (needed to compute next due and expected dates).
   - Use Asia/Kolkata for today and now.
3. onPickPhoto = our existing camera/photo upload (returns uri). onSave sends photos, checklistDone, amount, note; the server stamps date, time and user.
4. Delete the old UI: the paragraph "Log tool servicing...", the three stat tiles (Items / Overdue / Due), the plain cards with "No record yet / Next due 2026-10-27 / View history", ALL CAPS titles. Keep "View history" as the Report tab's recent entries.
5. Fix the typo "FARM & SHOP CLAENING" at the data source if it is ours.
Done when: tasks regroup after saving an entry (card moves to Done today, hero updates), Daily tasks turn Late after their due time, Weekly/Monthly show Overdue Nd from last log + interval, saving without a photo is impossible, and the report percentages equal done / scheduled from opsStats.ts.
```

## What changed
| Before | After |
|---|---|
| Three tiles (6 Items, 6 Overdue, 0 Due) and everything red | Hero ring "2/6 done today" + "to do" with red (late) and amber (due later) pills |
| "No record yet · Next due 2026-10-27" on every card | Real schedule: Daily with due time, Weekly / Monthly with next due from last log |
| ALL CAPS names, typo, same icon for everything | Title case names, icon per task type, frequency tag + category |
| One flat list | Needs action → Done today → Upcoming |
| "View history" link only | Report tab: monthly compliance, per-task day strip, missed count, recent entries with photos, Share PDF |
| No structure for entry | Log sheet: date/time stamped, photos (required), checklist for hygiene, amount for tools, next-due preview |

## Checklist
- [ ] Daily task flips to "Late · due by HH:MM" after its time; saved entries flip it to Done.
- [ ] Weekly/Monthly next due = last log + 7 / 30 days.
- [ ] Missed days show red in the strip; today is outlined, future days faded.
- [ ] Cannot save without a photo.
