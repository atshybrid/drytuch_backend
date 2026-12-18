-- Purchase GST classification-driven architecture

-- CRM: supplier type
DO $$ BEGIN
  CREATE TYPE crm."SupplierType" AS ENUM (
    'REGISTERED', 'UNREGISTERED', 'COMPOSITION', 'FARMER_AGRICULTURIST', 'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE crm.business_partners
  ADD COLUMN IF NOT EXISTS supplier_type crm."SupplierType",
  ADD COLUMN IF NOT EXISTS state_code varchar(2);

-- Master: taxability
DO $$ BEGIN
  CREATE TYPE master."GstTaxability" AS ENUM ('EXEMPT', 'NIL_RATED', 'NON_GST', 'TAXABLE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Purchase: return classification + GSTR-2B status
DO $$ BEGIN
  CREATE TYPE purchase."GstReturnClassification" AS ENUM (
    'RCM_INWARD', 'EXEMPT_INWARD', 'NIL_RATED_INWARD', 'NON_GST_INWARD',
    'NORMAL_REGISTERED_INWARD', 'NORMAL_UNREGISTERED_INWARD'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE purchase."Gstr2bStatus" AS ENUM (
    'NOT_APPLICABLE', 'PENDING', 'MATCHED', 'PARTIAL', 'MISMATCHED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS master.gst_tax_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid,
  code varchar(40) NOT NULL,
  version int NOT NULL DEFAULT 1,
  name varchar(120) NOT NULL,
  description text,
  rcm_applicable boolean NOT NULL DEFAULT false,
  itc_eligible boolean NOT NULL DEFAULT false,
  return_classification purchase."GstReturnClassification" NOT NULL,
  gstr3b_table_mapping varchar(80),
  conditions jsonb,
  effective_from date NOT NULL,
  effective_to date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code, version)
);

CREATE INDEX IF NOT EXISTS gst_tax_rules_tenant ON master.gst_tax_rules(tenant_id, is_active);

CREATE TABLE IF NOT EXISTS master.product_gst_classifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  tenant_product_variant_id uuid,
  tenant_product_id uuid,
  hsn_code varchar(20) NOT NULL,
  gst_rate_percent numeric(5, 2) NOT NULL,
  taxability master."GstTaxability" NOT NULL DEFAULT 'TAXABLE',
  cess_rate_percent numeric(5, 2) NOT NULL DEFAULT 0,
  default_rcm_applicable boolean NOT NULL DEFAULT false,
  tax_rule_id uuid REFERENCES master.gst_tax_rules(id),
  effective_from date NOT NULL,
  effective_to date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_gst_class_tenant_variant
  ON master.product_gst_classifications(tenant_id, tenant_product_variant_id, effective_from);
CREATE INDEX IF NOT EXISTS product_gst_class_tenant_product
  ON master.product_gst_classifications(tenant_id, tenant_product_id, effective_from);

-- Purchase invoice GST snapshot fields
ALTER TABLE purchase.purchase_invoices
  ADD COLUMN IF NOT EXISTS place_of_supply varchar(120),
  ADD COLUMN IF NOT EXISTS place_of_supply_state_code varchar(2),
  ADD COLUMN IF NOT EXISTS is_reverse_charge boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS supplier_type_snapshot crm."SupplierType",
  ADD COLUMN IF NOT EXISTS registration_type_snapshot crm."RegistrationType",
  ADD COLUMN IF NOT EXISTS supplier_gstin_snapshot varchar(15),
  ADD COLUMN IF NOT EXISTS supplier_pan_snapshot varchar(10),
  ADD COLUMN IF NOT EXISTS supplier_state_code_snapshot varchar(2),
  ADD COLUMN IF NOT EXISTS return_classification purchase."GstReturnClassification",
  ADD COLUMN IF NOT EXISTS itc_eligible boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS itc_igst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS itc_cgst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS itc_sgst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rcm_taxable_value numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rcm_igst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rcm_cgst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rcm_sgst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gstr2b_status purchase."Gstr2bStatus" NOT NULL DEFAULT 'NOT_APPLICABLE',
  ADD COLUMN IF NOT EXISTS gstr3b_table_mapping varchar(80),
  ADD COLUMN IF NOT EXISTS tax_rule_id uuid,
  ADD COLUMN IF NOT EXISTS tax_rule_version int,
  ADD COLUMN IF NOT EXISTS tax_calculated_at timestamptz;

CREATE INDEX IF NOT EXISTS purchase_invoices_return_class
  ON purchase.purchase_invoices(tenant_id, return_classification);
CREATE INDEX IF NOT EXISTS purchase_invoices_gstr2b
  ON purchase.purchase_invoices(tenant_id, gstr2b_status);

ALTER TABLE purchase.purchase_invoice_lines
  ADD COLUMN IF NOT EXISTS hsn_code varchar(20),
  ADD COLUMN IF NOT EXISTS gst_rate_percent numeric(5, 2),
  ADD COLUMN IF NOT EXISTS taxability master."GstTaxability",
  ADD COLUMN IF NOT EXISTS taxable_value numeric(14, 2),
  ADD COLUMN IF NOT EXISTS igst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cess_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS supplier_gst_charged numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rcm_applicable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS rcm_igst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rcm_cgst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rcm_sgst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS itc_eligible boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS return_classification purchase."GstReturnClassification",
  ADD COLUMN IF NOT EXISTS tax_rule_id uuid,
  ADD COLUMN IF NOT EXISTS tax_rule_version int,
  ADD COLUMN IF NOT EXISTS tax_calculated_at timestamptz;

CREATE INDEX IF NOT EXISTS purchase_invoice_lines_hsn ON purchase.purchase_invoice_lines(hsn_code);

-- Seed default global tax rules (tenant_id NULL = platform defaults)
INSERT INTO master.gst_tax_rules (
  tenant_id, code, version, name, description,
  rcm_applicable, itc_eligible, return_classification, gstr3b_table_mapping,
  effective_from, conditions
)
SELECT NULL, v.code, 1, v.name, v.description,
  v.rcm_applicable, v.itc_eligible, v.return_classification::purchase."GstReturnClassification",
  v.gstr3b_table_mapping, '2020-01-01'::date, v.conditions::jsonb
FROM (VALUES
  ('TAXABLE_REGISTERED', 'Taxable — registered supplier', 'Normal taxable inward from registered supplier', false, true, 'NORMAL_REGISTERED_INWARD', '4(A)(5)', '{"taxability":["TAXABLE"],"registrationTypes":["REGISTERED"]}'),
  ('TAXABLE_UNREGISTERED', 'Taxable — unregistered (no RCM)', 'Taxable inward from unregistered supplier without RCM', false, false, 'NORMAL_UNREGISTERED_INWARD', NULL, '{"taxability":["TAXABLE"],"registrationTypes":["UNREGISTERED","FARMER_AGRICULTURIST"],"rcmRequired":false}'),
  ('TAXABLE_RCM', 'Taxable — reverse charge', 'RCM applicable taxable inward supply', true, true, 'RCM_INWARD', '3.1(d)+4(A)(3)', '{"taxability":["TAXABLE"],"rcmRequired":true}'),
  ('EXEMPT_INWARD', 'Exempt inward', 'Exempt inward supply — Table 5', false, false, 'EXEMPT_INWARD', 'Table 5', '{"taxability":["EXEMPT"]}'),
  ('NIL_RATED_INWARD', 'Nil-rated inward', 'Nil-rated inward supply — Table 5', false, false, 'NIL_RATED_INWARD', 'Table 5', '{"taxability":["NIL_RATED"]}'),
  ('NON_GST_INWARD', 'Non-GST inward', 'Non-GST inward supply — Table 5', false, false, 'NON_GST_INWARD', 'Table 5', '{"taxability":["NON_GST"]}')
) AS v(code, name, description, rcm_applicable, itc_eligible, return_classification, gstr3b_table_mapping, conditions)
WHERE NOT EXISTS (
  SELECT 1 FROM master.gst_tax_rules r WHERE r.tenant_id IS NULL AND r.code = v.code AND r.version = 1
);
