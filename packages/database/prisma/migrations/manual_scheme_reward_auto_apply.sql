-- Scheme reward EARNED is informational; balance changes only on REWARD USED (applied to bills).
-- Recalculate partner ledger balances excluding SCHEME_REWARD_EARNED from running total.

WITH ordered AS (
  SELECT
    id,
    SUM(
      CASE
        WHEN entry_type = 'SCHEME_REWARD_EARNED' THEN 0
        ELSE debit - credit
      END
    ) OVER (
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
