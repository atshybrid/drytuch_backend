-- Align PostgreSQL enum type names with Prisma (@schema enums use PascalCase, e.g. identity."WarehouseKind")

-- identity.WarehouseKind
DO $$ BEGIN
  CREATE TYPE identity."WarehouseKind" AS ENUM ('FACTORY', 'DEPOT', 'BRANCH_STORE', 'TRANSIT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'identity' AND t.typname = 'warehouse_kind'
  ) THEN
    ALTER TABLE identity.warehouses ALTER COLUMN warehouse_kind DROP DEFAULT;
    ALTER TABLE identity.warehouses
      ALTER COLUMN warehouse_kind TYPE identity."WarehouseKind"
      USING warehouse_kind::text::identity."WarehouseKind";
    ALTER TABLE identity.warehouses
      ALTER COLUMN warehouse_kind SET DEFAULT 'FACTORY'::identity."WarehouseKind";
    DROP TYPE identity.warehouse_kind;
  END IF;
END $$;

-- manufacture.ManufactureStockTransferStatus
DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureStockTransferStatus" AS ENUM (
    'DRAFT', 'APPROVED', 'DISPATCHED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureStockTransferDocType" AS ENUM ('DELIVERY_CHALLAN', 'STOCK_TRANSFER_INVOICE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureWarehouseStaffRole" AS ENUM ('KEEPER', 'SUPERVISOR', 'RECEIVER', 'DISPATCHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'manufacture' AND t.typname = 'stock_transfer_status'
  ) THEN
    ALTER TABLE manufacture.stock_transfers ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE manufacture.stock_transfers
      ALTER COLUMN status TYPE manufacture."ManufactureStockTransferStatus"
      USING status::text::manufacture."ManufactureStockTransferStatus";
    ALTER TABLE manufacture.stock_transfers
      ALTER COLUMN status SET DEFAULT 'DRAFT'::manufacture."ManufactureStockTransferStatus";
    DROP TYPE manufacture.stock_transfer_status;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'manufacture' AND t.typname = 'stock_transfer_doc_type'
  ) THEN
    ALTER TABLE manufacture.stock_transfers
      ALTER COLUMN document_type TYPE manufacture."ManufactureStockTransferDocType"
      USING document_type::text::manufacture."ManufactureStockTransferDocType";
    DROP TYPE manufacture.stock_transfer_doc_type;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'manufacture' AND t.typname = 'warehouse_staff_role'
  ) THEN
    ALTER TABLE manufacture.employee_warehouses ALTER COLUMN staff_role DROP DEFAULT;
    ALTER TABLE manufacture.employee_warehouses
      ALTER COLUMN staff_role TYPE manufacture."ManufactureWarehouseStaffRole"
      USING staff_role::text::manufacture."ManufactureWarehouseStaffRole";
    ALTER TABLE manufacture.employee_warehouses
      ALTER COLUMN staff_role SET DEFAULT 'KEEPER'::manufacture."ManufactureWarehouseStaffRole";
    DROP TYPE manufacture.warehouse_staff_role;
  END IF;
END $$;
