import { CafeBillingMode, CafeVenueScale, CafeVenueType } from '@prisma/client';

export type VenueProfilePatch = {
  useTables?: boolean;
  billingMode?: CafeBillingMode;
  deliveryEnabled?: boolean;
  passOtpRequired?: boolean;
  autoKotOnOrder?: boolean;
};

/** Suggested feature defaults when owner picks venue type + scale (hospitality). */
export function buildVenueProfilePatch(
  venueType: CafeVenueType,
  venueScale: CafeVenueScale,
): VenueProfilePatch {
  const base: VenueProfilePatch = {};

  switch (venueType) {
    case CafeVenueType.HOTEL:
      base.useTables = true;
      base.billingMode = CafeBillingMode.BOTH;
      base.deliveryEnabled = true;
      base.passOtpRequired = false;
      base.autoKotOnOrder = true;
      break;
    case CafeVenueType.TIFFIN_CENTER:
      base.useTables = false;
      base.billingMode = CafeBillingMode.TOKEN;
      base.deliveryEnabled = false;
      base.passOtpRequired = true;
      base.autoKotOnOrder = true;
      break;
    case CafeVenueType.CAFE:
    default:
      base.useTables = venueScale !== CafeVenueScale.SMALL;
      base.billingMode = CafeBillingMode.TOKEN;
      base.deliveryEnabled = venueScale === CafeVenueScale.LARGE;
      base.passOtpRequired = venueScale !== CafeVenueScale.LARGE;
      base.autoKotOnOrder = true;
      break;
  }

  if (venueScale === CafeVenueScale.LARGE) {
    base.deliveryEnabled = true;
    if (venueType === CafeVenueType.CAFE) {
      base.billingMode = CafeBillingMode.BOTH;
    }
  }

  return base;
}
