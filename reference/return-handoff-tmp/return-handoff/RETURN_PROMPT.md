# Return to depot: Cursor Composer handoff

## Install
1. Copy `returnscreen/`, `reference/` and `.cursor/rules/hivery-return-depot.mdc` into the mobile project. (If `billerhome/theme.ts` already exists, keep one theme and add `red`, `redSoft`.)
2. `npx expo install react-native-reanimated lucide-react-native` (already installed if billerhome/ is in).
3. In the Stock screen, when the "Return" tab is active render:
```tsx
const { data, submit } = useReturnAdapter(api);
if (!data) return <Loading />;
return <ReturnToDepotScreen data={data} query={searchText} onSubmit={submit} />;
```

## Composer prompt (paste as is)
```
Rebuild the Stock > Return tab ("Return to depot") exactly like reference/hivery-return-to-depot.html and the PNGs (rt1 = new return empty, rt2 = items selected, rt3 = review sheet, rt4 = My returns).
Code exists in returnscreen/. Rules: .cursor/rules/hivery-return-depot.mdc.
1. Keep layout, spacing, colors, copy unchanged. White + green. Keep our existing top bar (back + Search name or SKU), the 4 stock tabs and the bottom tab bar. Only the Return tab body changes.
2. Create ONE adapter (returnscreen/useReturnAdapter.ts, start from the .example) mapping our outlet on-hand stock, return list and return-submit APIs to returnscreen/types.ts.
   - ReturnStatus: pending (waiting admin), approved (waiting depot receive), received, rejected (with reject reason).
   - approverLabel: "Manufacturing admin" for the primary factory outlet, "Child company admin" for a child company outlet.
3. Wire the Stock search box text to the `query` prop. Wire onSubmit to the existing return-request API (lines of itemId + qty, reason, notes). Do not change stock numbers locally; reload from the API.
4. Delete the old UI: the long explanation card, the "New return / My returns" pill buttons, the plain item row with the boxed 0 input, and the "Submit 0 line(s) for approval" button.
5. No new libraries or colors.
Done when: stepper is capped at on-hand, "Return all" works, footer says why it is disabled, review sheet then submit creates a Pending approval card in My returns, and the (i) sheet explains who approves.
```

## What changed
| Before | After |
|---|---|
| Long paragraph about primary / child approval flow | 3-step strip (Submit, Approve, Depot) + (i) sheet with the details |
| "New return / My returns" as two floating pills | Segmented control with a count badge for open returns |
| Item = ALL CAPS SKU + boxed "0" input | SKU line + name + On hand + Return all + stepper, selected row turns green |
| No reason selection, free-text only | Reason chips (Damaged, Expired, Excess stock, Wrong item, Other) + optional note |
| "Submit 0 line(s) for approval" always visible | Footer shows items and units, button says what is missing, then Review & submit |
| My returns only a list | Cards with status pill and a 3-step tracker; rejected shows the reason |

## Checklist
- [ ] Cannot select more than on-hand; zero-stock items disabled.
- [ ] Submit goes through a review sheet and shows the approver name.
- [ ] After submit the new card is first in My returns with Pending approval.
- [ ] Stock list on hand does not change until depot receives.
