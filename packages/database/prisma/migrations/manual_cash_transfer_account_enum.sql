-- cash_transfers.from_account / to_account must match Prisma ManufactureCashAccount (not VARCHAR)

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'manufacture'
      AND table_name = 'cash_transfers'
      AND column_name = 'to_account'
      AND udt_name = 'varchar'
  ) THEN
    ALTER TABLE manufacture.cash_transfers
      ALTER COLUMN from_account DROP DEFAULT,
      ALTER COLUMN to_account DROP DEFAULT;

    ALTER TABLE manufacture.cash_transfers
      ALTER COLUMN from_account TYPE manufacture."ManufactureCashAccount"
        USING from_account::manufacture."ManufactureCashAccount",
      ALTER COLUMN to_account TYPE manufacture."ManufactureCashAccount"
        USING to_account::manufacture."ManufactureCashAccount";

    ALTER TABLE manufacture.cash_transfers
      ALTER COLUMN from_account SET DEFAULT 'CASH'::manufacture."ManufactureCashAccount",
      ALTER COLUMN to_account SET DEFAULT 'BANK'::manufacture."ManufactureCashAccount";
  END IF;
END $$;
