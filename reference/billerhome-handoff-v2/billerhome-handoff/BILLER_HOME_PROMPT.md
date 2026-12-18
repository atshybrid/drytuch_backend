# Biller Home v2: Cursor Composer handoff

## Install (3 steps)
1. Copy `billerhome/` (replace the old v1 folder), `reference/` and `.cursor/rules/hivery-biller-home.mdc` into the mobile project.
2. Same libraries as v1 (nothing new): `npx expo install react-native-reanimated react-native-gesture-handler react-native-svg lucide-react-native expo-linear-gradient expo-haptics`
3. Replace the biller Home body (keep the bottom tab bar):
```tsx
const { data, openCounter, closeCounter } = useBillerHomeAdapter(api);
if (!data) return <Loading />;
return <BillerHomeScreen data={data}
  onCheckIn={() => navigation.navigate('FaceCheckIn')}
  onOpenCounter={openCounter} onCloseCounter={closeCounter}   // closeCounter(countedTotal, notes)
  onNewBill={() => navigation.navigate('Sales')} onBell={() => navigation.navigate('Notifications')} />;
```

## Composer prompt (paste as is)
```
Rebuild the biller Home screen exactly like reference/hivery-biller-dashboard-v2.html and the PNGs (bd1/bd2 = counter open, bd3 = ready to open, bd4 = open-counter sheet, bd6 = close settlement, bd7 = count + manager, bd8 = waiting for manager, bd9 = received).
Code already exists in billerhome/ (v2). Rules: .cursor/rules/hivery-biller-home.mdc. It replaces the v1 Home.
1. Keep layout, spacing, colors, copy and animations unchanged. White + green. No new libraries.
2. Create ONE adapter (billerhome/useBillerHomeAdapter.ts, start from the .example) mapping our home, attendance, counter-session, shift, and today-bills APIs to billerhome/types.ts.
   - counter.state: locked (not checked in) | closed | open | done (closed for the day, with closedAt and closeDiff = counted - expected).
   - There is NO sales target. The ring shows shift time left (shiftStart/shiftEnd from the shift API).
   - bills: newest first; mode Cash|UPI|Card; items[] from bill lines (used for Top items).
3. Wire onCheckIn to the existing face attendance flow, onOpenCounter / onCloseCounter to the existing open/close counter APIs (send total and note counts), onNewBill to the existing sales screen. The center FAB in our tab bar calls the same route as New bill.
4. Delete the v1 StatusRow (two small cards), CounterCard and MyDay shift bar. They are replaced by TodayCard and DayFlowCard.
5. Charts are hand-built Views (no chart library). Keep them accessible: accessibilityLabel on each hour bar.
Done when: all four states (Not checked in, Ready to open, Counter open, Day closed) plus both cash sheets behave like the HTML prototype, and a new bill updates the ring, payments, hourly bars, top items and recent list.
```

## What changed vs v1
| v1 | v2 |
|---|---|
| Two small cards: Sales and Attendance | One Today card: shift-time ring (time left), big sales number, bills, avg bill |
| Counter card with three states | Day-flow card: 4-step tracker (Check in → Open → Billing → Close) with one button that always shows the next action |
| Attendance as a separate card | Check-in time shows inside the step tracker (09:58) |
| My day: shift bar + bills | Payments split (Cash/UPI/Card) with expected cash in drawer, By hour bars, Top items, Recent bills |
| Only open counter had cash sheet | Open and Close share one cash sheet; close compares with expected drawer cash |

## Checklist
- [ ] Only ONE primary button per state.
- [ ] Ring, payments bar, hourly bars update after a new bill.
- [ ] Close sheet shows expected = opening cash + today's cash bills.
- [ ] Day closed state shows "Cash matched" or short/extra amount.
- [ ] Before first bill only the empty-state card shows below the day-flow card.

## Center New-bill button (honey)
Use `billerhome/HoneyFab.tsx` as the center button of the existing bottom tab bar (replaces the plain receipt icon). Honeycomb hexagon with ₹, breathing, a honey drop dripping and a soft pulse ring. Same route as New bill. Animation stops when the phone has Reduce Motion on.

## Close counter = settlement + handover to manager (new)
Files: `billerhome/CloseSheet.tsx` (replaces the close mode of CashSheet), DayFlowCard pending state in `parts.tsx`. Prototype: demo chip "Waiting for manager", and open the Close counter sheet from "Counter open".
Flow:
1. Biller taps Close counter. Sheet shows Today's sales (Cash / UPI / Card amounts; UPI and Card = "Paid to bank"), then Cash to hand over = Opening cash + Cash sales = Expected in drawer, then counts notes (steppers) with match/short/extra chip.
2. Footer shows the manager who will receive cash (photo, name, role, Change) and "Slide to send ₹X to Ramesh".
3. Slide creates a handover REQUEST (counter.state = pending). Home shows step Close = "Pending" and an amber "Waiting for Ramesh" row with his photo. Biller cannot bill (counter is closed).
4. Manager confirms receipt in the manager app -> state = done: "Received by Ramesh Kumar at 20:06. Cash matched / short / extra." Refresh via push or 15s polling.
Backend ask for Composer: `closeCounter(countedTotal, notes, managerId)` must create a cash-handover request (amount, counted notes, expected, difference, managerId, sentAt) visible to that manager for Accept/Reject; `home` API returns `counter.handover { amount, manager{id,name,role,photoUrl}, sentAt, receivedAt }` and `managers[]` (branch manager first). If an endpoint does not exist, list what is missing and propose it. Do not fake the confirmation.
