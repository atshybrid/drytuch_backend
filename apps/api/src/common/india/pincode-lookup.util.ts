import { BadRequestException, NotFoundException } from '@nestjs/common';
import { stateNameToCode } from '@gumasta/common';

export type PincodeLookupResult = {
  pincode: string;
  city: string;
  district: string;
  state: string;
  stateCode: string | null;
  postOffices: Array<{ name: string; branchType: string; block?: string }>;
};

/** Free India Post data via postalpincode.in */
export async function lookupIndianPincode(pin: string): Promise<PincodeLookupResult> {
  const normalized = pin.replace(/\D/g, '').slice(0, 6);
  if (normalized.length !== 6) {
    throw new BadRequestException('Enter a valid 6-digit pincode');
  }

  let res: Response;
  try {
    res = await fetch(`https://api.postalpincode.in/pincode/${normalized}`, {
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new BadRequestException('Pincode service unavailable — try again');
  }

  const data = (await res.json().catch(() => [])) as Array<{
    Status: string;
    Message?: string;
    PostOffice?: Array<{
      Name: string;
      District: string;
      State: string;
      Block?: string;
      BranchType?: string;
    }>;
  }>;

  const row = data?.[0];
  if (!row || row.Status !== 'Success' || !row.PostOffice?.length) {
    throw new NotFoundException(row?.Message ?? 'Pincode not found');
  }

  const office = row.PostOffice[0];
  const district = office.District?.trim() || '';
  const state = office.State?.trim() || '';
  const city = district || office.Name?.trim() || '';

  return {
    pincode: normalized,
    city,
    district,
    state,
    stateCode: stateNameToCode(state),
    postOffices: row.PostOffice.map((o) => ({
      name: o.Name,
      branchType: o.BranchType ?? '',
      block: o.Block,
    })),
  };
}
