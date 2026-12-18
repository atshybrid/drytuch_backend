/** PeriOne / NIC e-way bill sandbox credentials (GST state code → GSTIN). */
export type EwaySandboxCredential = {
  gstin: string;
  username: string;
  password: string;
  stateName: string;
};

/**
 * Keys are GST state codes (first 2 digits of GSTIN), per PeriOne NIC sandbox sheet.
 * Karnataka is GST code 29 (not administrative code 28).
 */
export const EWAY_SANDBOX_BY_GST_STATE: Record<string, EwaySandboxCredential> = {
  '01': { stateName: 'Jammu & Kashmir', gstin: '01AARFB4347G004', username: 'Bjk', password: 'Bjk@123' },
  '02': { stateName: 'Himachal Pradesh', gstin: '02AARFB4347G005', username: 'Bhp', password: 'Bhp@123' },
  '03': { stateName: 'Punjab', gstin: '03AARFB4347G006', username: 'Bpu', password: 'Bpu@123' },
  '04': { stateName: 'Chandigarh', gstin: '04AARFB4347G007', username: 'Bch', password: 'Bch@123' },
  '05': { stateName: 'Uttarakhand', gstin: '05AARFB4347G008', username: 'Buk', password: 'Buk@123' },
  '06': { stateName: 'Haryana', gstin: '06AARFB4347G009', username: 'Bhr', password: 'Bhr@123' },
  '07': { stateName: 'Delhi', gstin: '07AARFB4347G010', username: 'Bdl', password: 'Bdl@123' },
  '08': { stateName: 'Rajasthan', gstin: '08AARFB4347G011', username: 'Brj', password: 'Brj@123' },
  '09': { stateName: 'Uttar Pradesh', gstin: '09AARFB4347G012', username: 'Bup', password: 'Bup@123' },
  '10': { stateName: 'Bihar', gstin: '10AARFB4347G013', username: 'Bbr', password: 'Bbr@123' },
  '11': { stateName: 'Sikkim', gstin: '11AARFB4347G014', username: 'Bsk', password: 'Bsk@123' },
  '12': { stateName: 'Arunachal Pradesh', gstin: '12AARFB4347G015', username: 'Bar', password: 'Bar@123' },
  '13': { stateName: 'Nagaland', gstin: '13AARFB4347G016', username: 'Bnl', password: 'Bnl@123' },
  '14': { stateName: 'Manipur', gstin: '14AARFB4347G017', username: 'Bmn', password: 'Bmn@123' },
  '15': { stateName: 'Mizoram', gstin: '15AARFB4347G018', username: 'Bmz', password: 'Bmz@123' },
  '16': { stateName: 'Tripura', gstin: '16AARFB4347G019', username: 'Btr', password: 'Btr@123' },
  '17': { stateName: 'Meghalaya', gstin: '17AARFB4347G020', username: 'Bml', password: 'Bml@123' },
  '18': { stateName: 'Assam', gstin: '18AARFB4347G021', username: 'Bas', password: 'Bas@123' },
  '19': { stateName: 'West Bengal', gstin: '19AARFB4347G022', username: 'Bwb', password: 'Bwb@123' },
  '20': { stateName: 'Jharkhand', gstin: '20AARFB4347G023', username: 'Bjh', password: 'Bjh@123' },
  '21': { stateName: 'Odisha', gstin: '21AARFB4347G025', username: 'Bor', password: 'Bor@123' },
  '22': { stateName: 'Chhattisgarh', gstin: '22AARFB4347G026', username: 'Bcg', password: 'Bcg@123' },
  '23': { stateName: 'Madhya Pradesh', gstin: '23AARFB4347G027', username: 'Bmp', password: 'Bmp@123' },
  '24': { stateName: 'Gujarat', gstin: '24AARFB4347G028', username: 'Bgj', password: 'Bgj@123' },
  '25': { stateName: 'Daman & Diu', gstin: '25AARFB4347G029', username: 'Bdd', password: 'Bdd@123' },
  '26': { stateName: 'Dadra & Nagar Haveli', gstin: '26AARFB4347G030', username: 'Bdn', password: 'Bdn@123' },
  '27': { stateName: 'Maharashtra', gstin: '27AARFB4347G024', username: 'Bmh', password: 'Bmh@123' },
  '29': { stateName: 'Karnataka', gstin: '29AARFB4347G000', username: 'Bluefox', password: 'Bluefox@123' },
  '30': { stateName: 'Goa', gstin: '30AARFB4347G031', username: 'Bga', password: 'Bga@123' },
  '31': { stateName: 'Lakshadweep', gstin: '31AARFB4347G032', username: 'Bld', password: 'Bld@123' },
  '32': { stateName: 'Kerala', gstin: '32AARFB4347G033', username: 'Bkl', password: 'Bkl@123' },
  '33': { stateName: 'Tamil Nadu', gstin: '33AARFB4347G034', username: 'Btn', password: 'Btn@123' },
  '34': { stateName: 'Puducherry', gstin: '34AARFB4347G035', username: 'Bpy', password: 'Bpy@123' },
  '35': { stateName: 'Andaman & Nicobar', gstin: '35AARFB4347G036', username: 'Ban', password: 'Ban@123' },
  '36': { stateName: 'Telangana', gstin: '36AARFB4347G037', username: 'Btg', password: 'Btg@123' },
  '37': { stateName: 'Andhra Pradesh', gstin: '37AARFB4347G038', username: 'Bap', password: 'Bap@123' },
};

export function listEwaySandboxStates(): Array<{ gstStateCode: string; stateName: string; gstin: string }> {
  return Object.entries(EWAY_SANDBOX_BY_GST_STATE).map(([gstStateCode, row]) => ({
    gstStateCode,
    stateName: row.stateName,
    gstin: row.gstin,
  }));
}

export function resolveEwaySandboxCredential(gstStateCode?: string | null): EwaySandboxCredential | null {
  const code = (gstStateCode ?? '').trim().padStart(2, '0').slice(0, 2);
  return EWAY_SANDBOX_BY_GST_STATE[code] ?? null;
}

export function resolveEwaySandboxByGstin(gstin?: string | null): EwaySandboxCredential | null {
  const code = (gstin ?? '').trim().slice(0, 2);
  if (!/^\d{2}$/.test(code)) return null;
  return resolveEwaySandboxCredential(code);
}

/** PeriOne sandbox auth is per NIC test GSTIN — payload must use the same GSTINs. */
export function applySandboxPayloadGstins(
  payload: Record<string, unknown>,
  opts?: { isInterState?: boolean },
): Record<string, unknown> {
  const fromState = String(payload.fromStateCode ?? '').padStart(2, '0').slice(0, 2);
  const toState = String(payload.toStateCode ?? '').padStart(2, '0').slice(0, 2);
  const fromSandbox = resolveEwaySandboxCredential(fromState);
  const toGstinRaw = String(payload.toGstin ?? '').trim().toUpperCase();
  const next = { ...payload };

  if (fromSandbox) next.fromGstin = fromSandbox.gstin;

  if (!toGstinRaw || toGstinRaw === 'URP') {
    next.toGstin = 'URP';
  } else if (opts?.isInterState && fromState !== toState) {
    const toSandbox = resolveEwaySandboxCredential(toState);
    if (toSandbox) next.toGstin = toSandbox.gstin;
  } else if (fromSandbox) {
    next.toGstin = fromSandbox.gstin;
  }

  return next;
}
