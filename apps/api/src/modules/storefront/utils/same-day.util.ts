/**
 * Same-day local delivery (e.g. Hyderabad by bike rider via Borzo, or the shop's own rider).
 * Stored in StoreSettings.sameDayConfig (JSON). Same-day is always prepaid — no COD.
 */
/** BORZO = API booking; DELHIVERY_LOCAL = booked in the Delhivery Direct app (no public API); MANUAL = own rider. */
export type SameDayProvider = 'BORZO' | 'DELHIVERY_LOCAL' | 'MANUAL';
export type SameDayFeeMode = 'FLAT' | 'LIVE';

export type SameDayConfig = {
  enabled: boolean;
  provider: SameDayProvider;
  /** Pincode prefixes served, e.g. ["500"] = Hyderabad + Secunderabad */
  pincodePrefixes: string[];
  /** Extra exact pincodes served (outside prefixes) */
  pincodes: string[];
  /** Pincodes never served even if prefix matches */
  excludedPincodes: string[];
  /** Orders paid before this hour (IST, 0–23) go out today */
  cutoffHour: number;
  feeMode: SameDayFeeMode;
  /** FLAT fee, and the fallback when a LIVE quote fails */
  fee: number;
  /** Free same-day above this cart value (null = never free) */
  freeAbove: number | null;
  /** Customer-facing promise, e.g. "Today by 9 PM" */
  etaLabel: string;
  /** Borzo vehicle: 8 = motorbike (≤20 kg) */
  vehicleTypeId: number;
  pickup: {
    name: string;
    phone: string;
    address: string;
    note?: string;
  };
};

export const DEFAULT_SAME_DAY: SameDayConfig = {
  enabled: false,
  provider: 'MANUAL',
  pincodePrefixes: ['500'],
  pincodes: [],
  excludedPincodes: [],
  cutoffHour: 15,
  feeMode: 'FLAT',
  fee: 149,
  freeAbove: null,
  etaLabel: 'Today by 9 PM',
  vehicleTypeId: 8,
  pickup: { name: '', phone: '', address: '' },
};

function strList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === 'string') return v.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
  return [];
}

export function parseSameDayConfig(raw: unknown): SameDayConfig {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pickup = r.pickup && typeof r.pickup === 'object' ? (r.pickup as Record<string, unknown>) : {};
  const num = (v: unknown, d: number) => (v === '' || v == null || !Number.isFinite(Number(v)) ? d : Number(v));
  const prefixes = strList(r.pincodePrefixes);
  return {
    enabled: r.enabled === true,
    provider: (['BORZO', 'DELHIVERY_LOCAL'] as const).find((p) => p === String(r.provider ?? '').toUpperCase()) ?? 'MANUAL',
    pincodePrefixes: prefixes.length ? prefixes : DEFAULT_SAME_DAY.pincodePrefixes,
    pincodes: strList(r.pincodes),
    excludedPincodes: strList(r.excludedPincodes),
    cutoffHour: Math.min(23, Math.max(0, Math.round(num(r.cutoffHour, DEFAULT_SAME_DAY.cutoffHour)))),
    feeMode: String(r.feeMode ?? '').toUpperCase() === 'LIVE' ? 'LIVE' : 'FLAT',
    fee: Math.max(0, num(r.fee, DEFAULT_SAME_DAY.fee)),
    freeAbove: r.freeAbove == null || r.freeAbove === '' ? null : Math.max(0, num(r.freeAbove, 0)),
    etaLabel: String(r.etaLabel ?? '').trim() || DEFAULT_SAME_DAY.etaLabel,
    vehicleTypeId: Math.round(num(r.vehicleTypeId, DEFAULT_SAME_DAY.vehicleTypeId)),
    pickup: {
      name: String(pickup.name ?? '').trim(),
      phone: String(pickup.phone ?? '').trim(),
      address: String(pickup.address ?? '').trim(),
      ...(pickup.note ? { note: String(pickup.note).trim() } : {}),
    },
  };
}

/** Current hour/minute in India (IST, UTC+5:30), independent of server TZ. */
export function istClock(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return { hour: ist.getUTCHours(), minute: ist.getUTCMinutes() };
}

export type SameDayEligibility = { available: boolean; reason: string | null };

export function sameDayEligibility(
  cfg: SameDayConfig,
  input: { pincode?: string | null; now?: Date; hasDropship?: boolean },
): SameDayEligibility {
  if (!cfg.enabled) return { available: false, reason: 'Same-day delivery is not offered' };
  const pin = String(input.pincode ?? '').replace(/\D/g, '');
  if (pin.length !== 6) return { available: false, reason: 'Enter a 6-digit pincode' };
  if (cfg.excludedPincodes.includes(pin)) {
    return { available: false, reason: 'Same-day not available for this pincode' };
  }
  const inArea = cfg.pincodes.includes(pin) || cfg.pincodePrefixes.some((p) => pin.startsWith(p));
  if (!inArea) return { available: false, reason: 'Same-day is only for our local delivery area' };
  if (input.hasDropship) {
    return { available: false, reason: 'Some items ship from our partner — standard delivery only' };
  }
  const { hour } = istClock(input.now);
  if (hour >= cfg.cutoffHour) {
    const h = cfg.cutoffHour % 12 || 12;
    const ampm = cfg.cutoffHour < 12 ? 'AM' : 'PM';
    return { available: false, reason: `Same-day orders close at ${h} ${ampm} — order tomorrow morning` };
  }
  return { available: true, reason: null };
}

/** Flat same-day fee after the free-above rule. */
export function sameDayFlatFee(cfg: SameDayConfig, merchandiseAmount: number) {
  if (cfg.freeAbove != null && cfg.freeAbove > 0 && merchandiseAmount >= cfg.freeAbove) return 0;
  return Math.round(cfg.fee * 100) / 100;
}

/** Customer-safe view (no pickup phone/address). */
export function publicSameDay(cfg: SameDayConfig) {
  return {
    enabled: cfg.enabled,
    cutoffHour: cfg.cutoffHour,
    etaLabel: cfg.etaLabel,
    fee: cfg.fee,
    freeAbove: cfg.freeAbove,
  };
}
