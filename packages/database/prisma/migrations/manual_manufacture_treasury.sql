-- Manufacturing treasury: expense approval, custom categories, income, cash book

CREATE TYPE manufacture."ManufactureCashAccount" AS ENUM ('CASH', 'BANK', 'UPI');
CREATE TYPE manufacture."ManufactureCashBookDirection" AS ENUM ('IN', 'OUT');
CREATE TYPE manufacture."ManufactureCashBookSource" AS ENUM (
  'EXPENSE', 'INCOME', 'SALE_RECEIPT', 'PURCHASE_PAYMENT', 'TRANSFER', 'OPENING_BALANCE', 'ADJUSTMENT'
);

CREATE TABLE manufacture.expense_category_defs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(50) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, slug)
);
CREATE INDEX expense_category_defs_tenant_active_idx ON manufacture.expense_category_defs (tenant_id, is_active);

ALTER TABLE manufacture.expenses
  ADD COLUMN category_id UUID REFERENCES manufacture.expense_category_defs(id),
  ADD COLUMN employee_id UUID REFERENCES manufacture.employees(id),
  ADD COLUMN receipt_url VARCHAR(500),
  ADD COLUMN receipt_file_name VARCHAR(200),
  ADD COLUMN approval_status manufacture."ManufacturePaymentApprovalStatus" NOT NULL DEFAULT 'APPROVED',
  ADD COLUMN approved_by UUID,
  ADD COLUMN approved_at TIMESTAMPTZ,
  ADD COLUMN rejected_by UUID,
  ADD COLUMN rejected_at TIMESTAMPTZ,
  ADD COLUMN rejection_reason TEXT,
  ADD COLUMN gst_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN tds_amount DECIMAL(14,2) NOT NULL DEFAULT 0;

UPDATE manufacture.expenses SET approval_status = 'APPROVED' WHERE approval_status IS NULL;

CREATE INDEX expenses_tenant_approval_idx ON manufacture.expenses (tenant_id, approval_status);
CREATE INDEX expenses_tenant_employee_idx ON manufacture.expenses (tenant_id, employee_id);

CREATE TABLE manufacture.other_incomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  income_no VARCHAR(50) NOT NULL,
  income_date DATE NOT NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'OTHER',
  category_id UUID REFERENCES manufacture.expense_category_defs(id),
  amount DECIMAL(14,2) NOT NULL,
  gst_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  received_via VARCHAR(30) NOT NULL DEFAULT 'CASH',
  payer_name VARCHAR(150),
  description TEXT,
  reference_no VARCHAR(80),
  employee_id UUID REFERENCES manufacture.employees(id),
  receipt_url VARCHAR(500),
  receipt_file_name VARCHAR(200),
  approval_status manufacture."ManufacturePaymentApprovalStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  rejected_by UUID,
  rejected_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  UNIQUE (tenant_id, income_no)
);
CREATE INDEX other_incomes_tenant_date_idx ON manufacture.other_incomes (tenant_id, income_date);
CREATE INDEX other_incomes_tenant_approval_idx ON manufacture.other_incomes (tenant_id, approval_status);

CREATE TABLE manufacture.cash_book_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  entry_date DATE NOT NULL,
  account manufacture."ManufactureCashAccount" NOT NULL,
  direction manufacture."ManufactureCashBookDirection" NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  balance_after DECIMAL(14,2) NOT NULL,
  source_type manufacture."ManufactureCashBookSource" NOT NULL,
  source_id UUID,
  ref_no VARCHAR(80),
  narration TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX cash_book_entries_tenant_date_idx ON manufacture.cash_book_entries (tenant_id, entry_date);
CREATE INDEX cash_book_entries_tenant_account_idx ON manufacture.cash_book_entries (tenant_id, account);
CREATE INDEX cash_book_entries_source_idx ON manufacture.cash_book_entries (tenant_id, source_type, source_id);

-- Backfill cash book from existing approved expenses
INSERT INTO manufacture.cash_book_entries (
  tenant_id, entry_date, account, direction, amount, balance_after,
  source_type, source_id, ref_no, narration, created_by, created_at
)
SELECT
  e.tenant_id,
  e.expense_date,
  CASE UPPER(COALESCE(e.paid_via, 'CASH'))
    WHEN 'BANK' THEN 'BANK'::manufacture."ManufactureCashAccount"
    WHEN 'UPI' THEN 'UPI'::manufacture."ManufactureCashAccount"
    ELSE 'CASH'::manufacture."ManufactureCashAccount"
  END,
  'OUT'::manufacture."ManufactureCashBookDirection",
  e.amount,
  0,
  'EXPENSE'::manufacture."ManufactureCashBookSource",
  e.id,
  e.expense_no,
  COALESCE(e.description, e.vendor_name, e.category::text),
  e.created_by,
  e.created_at
FROM manufacture.expenses e
WHERE e.approval_status = 'APPROVED'
  AND NOT EXISTS (
    SELECT 1 FROM manufacture.cash_book_entries c
    WHERE c.tenant_id = e.tenant_id AND c.source_type = 'EXPENSE' AND c.source_id = e.id
  );

-- Recompute running balances per tenant/account
DO $$
DECLARE
  r RECORD;
  bal DECIMAL(14,2);
BEGIN
  FOR r IN
    SELECT DISTINCT tenant_id, account FROM manufacture.cash_book_entries ORDER BY tenant_id, account
  LOOP
    bal := 0;
    UPDATE manufacture.cash_book_entries c
    SET balance_after = sub.new_bal
    FROM (
      SELECT id,
        SUM(CASE WHEN direction = 'IN' THEN amount ELSE -amount END)
          OVER (PARTITION BY tenant_id, account ORDER BY entry_date, created_at, id) AS new_bal
      FROM manufacture.cash_book_entries
      WHERE tenant_id = r.tenant_id AND account = r.account
    ) sub
    WHERE c.id = sub.id;
  END LOOP;
END $$;
