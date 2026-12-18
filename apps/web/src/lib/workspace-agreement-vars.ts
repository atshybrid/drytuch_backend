/** Lease agreement {{variables}} — keep in sync with API workspace-lease.util.ts */
export const LEASE_TEMPLATE_VARIABLES: Array<{ key: string; label: string }> = [
  { key: 'propertyName', label: 'Property name' },
  { key: 'propertyAddress', label: 'Full address' },
  { key: 'propertyGstin', label: 'Property GSTIN (with label)' },
  { key: 'lesseeLabel', label: 'Tenant name (B2B/B2C)' },
  { key: 'lesseeGstinBlock', label: 'Tenant GSTIN line' },
  { key: 'unitNo', label: 'Office number' },
  { key: 'buildingName', label: 'Building' },
  { key: 'areaSft', label: 'Area SFT' },
  { key: 'rentLabel', label: 'Rent description' },
  { key: 'monthlyRent', label: 'Monthly rent ₹' },
  { key: 'camLabel', label: 'CAM description' },
  { key: 'camMonthly', label: 'Monthly CAM ₹' },
  { key: 'powerNote', label: 'Electricity note' },
  { key: 'billingGstin', label: 'Invoice GSTIN (unit)' },
  { key: 'gstPercent', label: 'GST %' },
  { key: 'termClause', label: 'Lease term paragraph' },
  { key: 'securityDeposit', label: 'Deposit ₹' },
  { key: 'escalationClause', label: 'Escalation (HTML list item)' },
  { key: 'leaseNo', label: 'Lease number' },
  { key: 'today', label: 'Today’s date' },
];

export const DEFAULT_LEASE_TEMPLATE_HINT = `Use {{variableName}} in your HTML. Example:
<h2>Lease — {{unitNo}}</h2>
<p>Tenant: {{lesseeLabel}} · Rent: {{monthlyRent}}/mo</p>`;
