export type LeaseTermsContext = {
  propertyName: string;
  propertyAddress?: string | null;
  propertyCity?: string | null;
  propertyState?: string | null;
  propertyGstin?: string | null;
  lesseeName: string;
  lesseeType: string;
  companyName?: string | null;
  contactPerson?: string | null;
  lesseeGstin?: string | null;
  lesseeAddress?: string | null;
  unitNo: string;
  buildingName: string;
  areaSft: number;
  rentPerSft: number;
  rentBillingMode?: string;
  rentMonthlyLumpsum?: number;
  maintenanceMode?: string;
  maintenancePerSft?: number;
  maintenanceLumpsum?: number;
  powerBillingMode?: string;
  billingGstin?: string | null;
  gstPercentOverride?: number | null;
  startDate: string;
  endDate?: string | null;
  securityDeposit?: number;
  escalationPct?: number | null;
  leaseNo?: string;
};

export const LEASE_TEMPLATE_VARIABLES: Array<{ key: string; label: string; hint?: string }> = [
  { key: 'propertyName', label: 'Property name' },
  { key: 'propertyAddress', label: 'Property address' },
  { key: 'propertyCity', label: 'City' },
  { key: 'propertyState', label: 'State' },
  { key: 'propertyGstin', label: 'Property GSTIN' },
  { key: 'lesseeName', label: 'Tenant name' },
  { key: 'lesseeLabel', label: 'Tenant full label (B2B/B2C)' },
  { key: 'lesseeType', label: 'B2B or B2C' },
  { key: 'companyName', label: 'Company name' },
  { key: 'lesseeGstin', label: 'Tenant GSTIN' },
  { key: 'lesseeAddress', label: 'Tenant billing address' },
  { key: 'unitNo', label: 'Office / unit number' },
  { key: 'buildingName', label: 'Building name' },
  { key: 'areaSft', label: 'Area (SFT)' },
  { key: 'rentLabel', label: 'Rent description' },
  { key: 'monthlyRent', label: 'Monthly rent (₹)' },
  { key: 'camLabel', label: 'CAM description' },
  { key: 'camMonthly', label: 'Monthly CAM (₹)' },
  { key: 'powerNote', label: 'Electricity billing note' },
  { key: 'billingGstin', label: 'GSTIN on invoice (unit override)' },
  { key: 'gstPercent', label: 'GST % for this office' },
  { key: 'startDate', label: 'Lease start date' },
  { key: 'endDate', label: 'Lease end date' },
  { key: 'termClause', label: 'Term paragraph (auto)' },
  { key: 'securityDeposit', label: 'Security deposit (₹)' },
  { key: 'escalationClause', label: 'Rent escalation clause (auto)' },
  { key: 'leaseNo', label: 'Lease number' },
  { key: 'today', label: 'Agreement date (today)' },
];

/** Default agreement — edit in Settings → Agreement. Use {{variable}} placeholders. */
export const DEFAULT_LEASE_TEMPLATE = `<h2>Commercial Office Lease Agreement</h2>
<p>This Agreement is between:</p>
<p><strong>Landlord:</strong> {{propertyName}}{{propertyGstin}}<br/>{{propertyAddress}}</p>
<p><strong>Tenant ({{lesseeType}}):</strong> {{lesseeLabel}}{{lesseeGstinBlock}}{{lesseeAddressBlock}}</p>

<h3>1. Office space</h3>
<ul>
  <li><strong>Office:</strong> {{unitNo}} — {{buildingName}}</li>
  <li><strong>Area:</strong> {{areaSft}} sq. ft.</li>
  <li><strong>Rent:</strong> {{rentLabel}} (excl. GST unless stated)</li>
  <li><strong>CAM:</strong> {{camLabel}}</li>
  <li><strong>Electricity:</strong> {{powerNote}}</li>
</ul>

<h3>2. Term</h3>
<p>{{termClause}}</p>

<h3>3. Rent &amp; payment</h3>
<ul>
  <li>Monthly rent: <strong>{{monthlyRent}}</strong> payable by the 5th of each month.</li>
  <li>CAM: <strong>{{camMonthly}}</strong> per month.</li>
  <li>Late payment: 2% per month on outstanding dues.</li>
  {{escalationClause}}
</ul>

<h3>4. Security deposit</h3>
<p>Refundable deposit: <strong>{{securityDeposit}}</strong> — adjustable on exit after inspection.</p>

<h3>5. GST &amp; invoices</h3>
<p>Tax invoices issued as per GST law. Invoice GSTIN: {{billingGstin}}. GST rate: {{gstPercent}}% on rent &amp; CAM; electricity as per billing policy.</p>

<h3>6. Use &amp; termination</h3>
<ul>
  <li>Lawful office use only. No structural changes without written consent.</li>
  <li>Either party: 30 days written notice to terminate, subject to dues clearance.</li>
</ul>

<p><em>Lease ref: {{leaseNo}} · Dated {{today}}</em></p>`;

function fmtInr(n: number) {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function monthlyRent(ctx: LeaseTermsContext) {
  if (ctx.rentBillingMode === 'MONTHLY_FLAT') {
    return Math.round(Number(ctx.rentMonthlyLumpsum ?? 0) * 100) / 100;
  }
  return Math.round(Number(ctx.areaSft) * Number(ctx.rentPerSft) * 100) / 100;
}

function camMonthly(ctx: LeaseTermsContext) {
  if (ctx.maintenanceMode === 'LUMPSUM') {
    return Math.round(Number(ctx.maintenanceLumpsum ?? 0) * 100) / 100;
  }
  return Math.round(Number(ctx.areaSft) * Number(ctx.maintenancePerSft ?? 0) * 100) / 100;
}

export function buildLeaseTemplateVars(ctx: LeaseTermsContext): Record<string, string> {
  const lesseeLabel =
    ctx.lesseeType === 'B2B'
      ? `${ctx.companyName || ctx.lesseeName}${ctx.contactPerson ? ` (Contact: ${ctx.contactPerson})` : ''}`
      : ctx.lesseeName;

  const rentAmt = monthlyRent(ctx);
  const camAmt = camMonthly(ctx);

  const rentLabel =
    ctx.rentBillingMode === 'MONTHLY_FLAT'
      ? `${fmtInr(rentAmt)} per month (fixed)`
      : `${fmtInr(Number(ctx.rentPerSft))} per SFT per month (${fmtInr(rentAmt)} total)`;

  const camLabel =
    ctx.maintenanceMode === 'LUMPSUM'
      ? `${fmtInr(camAmt)} per month (fixed CAM)`
      : `${fmtInr(Number(ctx.maintenancePerSft ?? 0))} per SFT (${fmtInr(camAmt)} total)`;

  const powerNote =
    ctx.powerBillingMode === 'MONTHLY_FLAT'
      ? 'Fixed monthly electricity charge as per billing.'
      : 'Metered electricity — billed monthly from meter reading.';

  const termClause = ctx.endDate
    ? `Lease from <strong>${ctx.startDate}</strong> to <strong>${ctx.endDate}</strong>.`
    : `Starts <strong>${ctx.startDate}</strong> — month-to-month until 30 days written notice.`;

  const escalationClause =
    ctx.escalationPct && ctx.escalationPct > 0
      ? `<li>Rent increases <strong>${ctx.escalationPct}%</strong> each year on anniversary.</li>`
      : '';

  const propertyGstin = ctx.propertyGstin ? ` (GSTIN: ${ctx.propertyGstin})` : '';
  const lesseeGstinBlock = ctx.lesseeGstin ? `<br/>GSTIN: ${ctx.lesseeGstin}` : '';
  const lesseeAddressBlock = ctx.lesseeAddress ? `<br/>${ctx.lesseeAddress}` : '';
  const billingGstin =
    ctx.billingGstin?.trim() ||
    ctx.propertyGstin?.trim() ||
    'As per tax invoice';
  const gstPercent =
    ctx.gstPercentOverride != null ? String(ctx.gstPercentOverride) : 'As per property settings';

  const addr = [ctx.propertyAddress, ctx.propertyCity, ctx.propertyState].filter(Boolean).join(', ');

  return {
    propertyName: ctx.propertyName,
    propertyAddress: addr,
    propertyCity: ctx.propertyCity ?? '',
    propertyState: ctx.propertyState ?? '',
    propertyGstin,
    lesseeName: ctx.lesseeName,
    lesseeLabel,
    lesseeType: ctx.lesseeType,
    companyName: ctx.companyName ?? '',
    lesseeGstin: ctx.lesseeGstin ?? '',
    lesseeAddress: ctx.lesseeAddress ?? '',
    lesseeGstinBlock,
    lesseeAddressBlock,
    unitNo: ctx.unitNo,
    buildingName: ctx.buildingName,
    areaSft: String(ctx.areaSft),
    rentPerSft: String(ctx.rentPerSft),
    rentLabel,
    monthlyRent: fmtInr(rentAmt),
    camLabel,
    camMonthly: fmtInr(camAmt),
    powerNote,
    billingGstin,
    gstPercent,
    startDate: ctx.startDate,
    endDate: ctx.endDate ?? 'Month-to-month',
    termClause,
    securityDeposit: fmtInr(ctx.securityDeposit ?? 0),
    escalationClause,
    leaseNo: ctx.leaseNo ?? 'Draft',
    today: new Date().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
  };
}

export function applyLeaseTemplate(
  template: string,
  ctx: LeaseTermsContext,
): string {
  const vars = buildLeaseTemplateVars(ctx);
  let html = template;
  for (const [key, value] of Object.entries(vars)) {
    html = html.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value ?? '');
  }
  return html;
}

/** Legacy fixed HTML — used when no template configured. */
export function renderLeaseTermsHtml(ctx: LeaseTermsContext): string {
  return applyLeaseTemplate(DEFAULT_LEASE_TEMPLATE, ctx);
}

export function renderLeaseFromSettings(
  ctx: LeaseTermsContext,
  customTemplate?: string | null,
): string {
  const tpl = customTemplate?.trim() || DEFAULT_LEASE_TEMPLATE;
  return applyLeaseTemplate(tpl, ctx);
}

export function nextLeaseNo(existingCount: number, prefix = 'WL'): string {
  const n = existingCount + 1;
  return `${prefix}-${String(n).padStart(4, '0')}`;
}
