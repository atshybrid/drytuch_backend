-- Add bank proof doc type (safe to re-run).
ALTER TYPE manufacture."ManufactureEmployeeDocType" ADD VALUE IF NOT EXISTS 'BANK_ACCOUNT';
