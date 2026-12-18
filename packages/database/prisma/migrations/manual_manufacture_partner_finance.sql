-- Partner finance ledger entry types (customer receipts / sales receivable)
ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'SALE_RECEIVABLE';
ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'RECEIPT';
