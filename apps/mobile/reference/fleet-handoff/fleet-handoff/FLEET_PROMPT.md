# Fleet & odometer: Cursor Composer handoff

## Install
1. Copy `fleetscreen/`, `reference/` and `.cursor/rules/hivery-fleet.mdc` into the mobile project (share one `theme.ts`).
2. Libraries already used by earlier screens: reanimated, expo-linear-gradient, lucide-react-native.
3. Render:
```tsx
const { data, save } = useFleetAdapter(api, branchCode);
if (!data) return <Loading />;
return <FleetScreen data={data} monthLabel="October 2026" onBack={navigation.goBack}
  onCapture={ocrCaptureOdometer}              // existing camera + OCR: returns number[] (best first)
  onSave={save} onMaintenance={v => navigation.navigate('Maintenance', { vehicleId: v.id })}
  onShare={shareMonthlyReportPdf} />;
```

## Composer prompt (paste as is)
```
Rebuild the Fleet & odometer screen exactly like reference/hivery-fleet-odometer.html and the PNGs (fl1 = today entry, fl2 = reading sheet with detected km, fl3 and fl4 = report).
Code exists in fleetscreen/. Rules: .cursor/rules/hivery-fleet.mdc.
1. Keep layout, spacing, colors, copy unchanged. White + green. No new libraries.
2. Create ONE adapter (fleetscreen/useFleetAdapter.ts, start from the .example). Load vehicles and ALL readings of the current month for the branch in one request each (add a month-range endpoint if missing and tell me). endKm null = end reading missing.
3. Wire onCapture to our existing dashboard-photo OCR (return all detected numbers), onSave to the existing save start/end reading API (keep photo upload), onMaintenance to the existing Maintenance screen.
4. Add the Report tab exactly as in the HTML: month total, today, days run, avg/day, daily bars, vehicle-wise, day-wise per date. Use fleetStats.ts for all numbers.
5. Delete the old UI: the long instruction paragraph, the date card with "Tap to pick date", the single plain card per vehicle, and the sentence-case "Start reading" pill. Fix vehicle type text "CAr" to Title Case.
6. Past dates are read-only (no buttons). Only today can be edited.
Done when: the report total equals the sum of all vehicle day-wise km, tapping a bar or a vehicle changes the view, start/end validation messages show, and the amber pending chip disappears once all end readings are saved.
```

## What changed
| Before | After |
|---|---|
| Only today's start/end entry, no report | Report tab: month total, today, days run, avg per day |
| No km driven number | DRIVEN km shown per vehicle per day, hero shows today's total |
| Long instruction text and "Tap to pick date · 2026-10-27" | Clean date stepper, readings flow explains itself (Start → End → Day completed) |
| One flat card | Service bar (amber when under 1,000 km), START → END box, buttons follow the step |
| Typing km only | Capture photo, tap detected km, or type; validation vs last approved / start |
| No vehicle comparison | Vehicle-wise share bars and day-wise list with each vehicle's start → end → km |

## Checklist
- [ ] Month total = sum of day-wise km for all vehicles.
- [ ] Missing end reading shows amber "End missing" on past days, "Running" for today.
- [ ] End reading cannot be below start; start cannot be below last approved.
- [ ] Past date view has no edit buttons.
