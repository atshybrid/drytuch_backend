-- Role & designation leave policies (manufacture schema).

CREATE TABLE IF NOT EXISTS manufacture.leave_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  code varchar(30) NOT NULL,
  name varchar(120) NOT NULL,
  description text,
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS manufacture.leave_policy_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id uuid NOT NULL REFERENCES manufacture.leave_policies(id) ON DELETE CASCADE,
  leave_type_id uuid NOT NULL REFERENCES manufacture.leave_types(id),
  annual_days numeric(5,1) NOT NULL DEFAULT 0,
  UNIQUE (policy_id, leave_type_id)
);

CREATE TABLE IF NOT EXISTS manufacture.leave_policy_role_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  policy_id uuid NOT NULL REFERENCES manufacture.leave_policies(id) ON DELETE CASCADE,
  role_code varchar(50) NOT NULL,
  UNIQUE (tenant_id, role_code)
);

ALTER TABLE manufacture.designations
  ADD COLUMN IF NOT EXISTS leave_policy_id uuid REFERENCES manufacture.leave_policies(id);

CREATE INDEX IF NOT EXISTS leave_policies_tenant_idx ON manufacture.leave_policies (tenant_id);
CREATE INDEX IF NOT EXISTS leave_policy_role_rules_tenant_idx ON manufacture.leave_policy_role_rules (tenant_id);
