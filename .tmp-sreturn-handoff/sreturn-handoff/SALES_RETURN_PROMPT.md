# Sales return (customer): Cursor Composer handoff

## Install
1. Copy `salesreturn/`, `reference/` and `.cursor/rules/hivery-sales-return.mdc` into the mobile project (share one `theme.ts` and one `SlideToConfirm.tsx` with billerhome/; keep `red`, `redSoft`).
2. Libraries already used earlier: reanimated, gesture-handler, expo-haptics, expo-linear-gradient, lucide-react-native.
3. Render:
```tsx
const { data, submit } = useSalesReturnAdapter(api);
if (!data) return <Loading />;
return <SalesReturnScreen data={data} onBack={navigation.goBack} onScan={openBillQrScanner}
  onSubmit={submit} onShareReceipt={r => shareCreditNote(r.no)} />;
```

## Composer prompt (paste as is)
```
Build the customer Sales return flow exactly like reference/hivery-sales-return.html and the PNGs (sr1 find bill, sr2 select items, sr3 refund, sr4 old bill needing approval, sr5 done, sr6 history).
Code exists in salesreturn/. Rules: .cursor/rules/hivery-sales-return.mdc.
1. Keep layout, spacing, colors, copy unchanged. White + green. No new libraries.
2. Create ONE adapter (salesreturn/useSalesReturnAdapter.ts, start from the .example) mapping our bills (last 30 days), bill lines with already-returned qty, today's returns, return policy and the submit-return API to salesreturn/types.ts.
   - Policy values come from settings (return window days, cash refund limit, approver). If missing, add them to branch settings and tell me. Do NOT hardcode 7 and 1000 anywhere except the example.
   - submitReturn must be atomic on the server: creates the credit note, adds back stock (or writes off), and refunds via the chosen method. If approval is needed the server creates a pending request (REQ-xxxx) and changes nothing yet. The server must re-validate qty <= sold - returned and the approval rules.
3. Wire onScan to the existing bill QR/barcode scanner (returns a bill id and opens items step), Exchange to the existing New bill screen with the credit applied, Share receipt to the existing share/print.
4. Add the manager side: pending sales-return requests appear in the manager's approvals with Approve / Reject (reuse the existing approval screens if present). Tell me if it does not exist.
5. Delete or replace any old sales-return UI.
Done when: partial returns work (second return on same bill is capped), Changed mind adds stock back and Damaged writes off, an old bill or a cash refund above the limit shows "Manager approval needed" and the button changes to "Send for approval", slide-to-refund works otherwise, and History lists today's returns with status.
```

## What the flow does
| Step | Screen |
|---|---|
| 1 Find bill | Search bill no / phone / name, scan QR, chips Today / Yesterday / Older, "Outside return window" tag |
| 2 Items | Qty stepper per line (max sold - returned), Select all, reason chips, "Add back to stock" switch |
| 3 Refund | Refund amount hero + breakdown, method cards (Original / Cash / Store credit / Exchange), manager approval banner, slide to refund |
| Done | Credit note number, amount, via, stock effect, Share receipt |
| History | Refunded today total, completed vs pending, list with status |

## Checklist
- [ ] Cannot return more than sold minus already returned.
- [ ] Reason sets default stock effect; override works.
- [ ] Old bill (over 7 days) or cash refund over ₹1,000 forces "Send for approval".
- [ ] Server re-checks rules; no stock/cash change while pending.
- [ ] Exchange and Share receipt wired to existing screens.
