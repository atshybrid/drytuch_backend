import { getApiUrl } from '@/lib/api/config';
import { getManufacturingToken } from '@/lib/api/manufacturing';

export type PincodeLookupResult = {
  pincode: string;
  city: string;
  district: string;
  state: string;
  stateCode: string | null;
  postOffices?: Array<{ name: string; branchType: string; block?: string }>;
};

/** Direct India Post API (storefront / public flows). */
export async function lookupPincodeDirect(pin: string): Promise<PincodeLookupResult | null> {
  const normalized = pin.replace(/\D/g, '').slice(0, 6);
  if (normalized.length !== 6) return null;
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${normalized}`);
    const data = (await res.json()) as Array<{
      Status: string;
      PostOffice?: Array<{ Name: string; District: string; State: string; Block?: string; BranchType?: string }>;
    }>;
    const office = data?.[0]?.PostOffice?.[0];
    if (!office) return null;
    const district = office.District?.trim() || '';
    const state = office.State?.trim() || '';
    return {
      pincode: normalized,
      city: district || office.Name?.trim() || '',
      district,
      state,
      stateCode: null,
      postOffices: data[0].PostOffice?.map((o) => ({
        name: o.Name,
        branchType: o.BranchType ?? '',
        block: o.Block,
      })),
    };
  } catch {
    return null;
  }
}

/** Manufacturing desk — via API (includes state code mapping). */
export async function lookupPincodeMfg(pin: string): Promise<PincodeLookupResult> {
  const normalized = pin.replace(/\D/g, '').slice(0, 6);
  const token = getManufacturingToken();
  const res = await fetch(`${getApiUrl()}/api/v1/manufacturing/org/pincode/${normalized}`, {
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const json = (await res.json()) as { data?: PincodeLookupResult; message?: string };
  if (!res.ok) throw new Error(json.message ?? 'Pincode lookup failed');
  return (json.data ?? json) as PincodeLookupResult;
}
