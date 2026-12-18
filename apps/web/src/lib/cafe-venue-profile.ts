export type CafeVenueType = 'CAFE' | 'HOTEL' | 'TIFFIN_CENTER';
export type CafeVenueScale = 'SMALL' | 'MEDIUM' | 'LARGE';

export const VENUE_TYPE_LABELS: Record<CafeVenueType, string> = {
  CAFE: 'Cafe',
  HOTEL: 'Hotel (restaurant / room service)',
  TIFFIN_CENTER: 'Tiffin center',
};

export const VENUE_SCALE_LABELS: Record<CafeVenueScale, string> = {
  SMALL: 'Small (counter + token)',
  MEDIUM: 'Medium (+ tables / passes)',
  LARGE: 'Large (+ delivery / multi-counter)',
};

/** Which settings blocks to emphasize per venue type (UI only). */
export function venueFeatureVisibility(venueType: CafeVenueType) {
  return {
    tokenBilling: venueType !== 'HOTEL',
    tables: venueType === 'HOTEL' || venueType === 'CAFE',
    mealPasses: venueType !== 'HOTEL',
    delivery: venueType === 'HOTEL' || venueType === 'CAFE',
    hotelDesk: venueType === 'HOTEL',
  };
}
