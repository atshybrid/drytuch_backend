-- PO = estimate only (no ledger). GRN QC = purchase payable (single debit, 0% GST farmer honey).
-- Fixes double-counted PO estimate + GRN reversal rows.

DELETE FROM manufacture.partner_ledger_entries
WHERE entry_type = 'PO_PAYABLE';

UPDATE manufacture.partner_ledger_entries
SET
  credit = 0,
  notes = CASE
    WHEN notes LIKE '%PO estimate%' THEN
      regexp_replace(notes, ' — actual ₹[0-9.]+ \(PO estimate ₹[0-9.]+ netted\)', ' — purchase (QC approved)')
    ELSE notes
  END
WHERE entry_type = 'GRN_PAYABLE' AND credit > 0;

-- Recalculate running balance per partner (chronological)
WITH ordered AS (
  SELECT
    id,
    SUM(debit - credit) OVER (
      PARTITION BY tenant_id, partner_id
      ORDER BY entry_date ASC, created_at ASC
      ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS new_balance
  FROM manufacture.partner_ledger_entries
)
UPDATE manufacture.partner_ledger_entries e
SET balance_after = o.new_balance
FROM ordered o
WHERE e.id = o.id;
