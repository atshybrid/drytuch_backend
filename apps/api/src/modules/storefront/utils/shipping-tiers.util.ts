/**
 * Tiered shipping rules — e.g. below ₹500 full fee, ₹500–1000 50% off, above ₹1000 free.
 */
export type ShippingTierType = 'FULL' | 'PERCENT' | 'FREE' | 'FLAT';

export type ShippingTierRule = {
  /** Inclusive lower bound of cart merchandise (after discount) */
  min: number;
  /** Inclusive upper bound; null = no upper limit */
  max: number | null;
  type: ShippingTierType;
  /** For PERCENT = % off base fee; for FLAT = absolute fee */
  value?: number;
};

/**
 * EXCLUDED = flat store fee at checkout (tiers apply)
 * INCLUDED = shipping baked into price, free at checkout
 * LIVE     = courier rate for this cart weight + pincode (tiers still apply; flat fee is the fallback)
 */
export type ShippingChargeMode = 'EXCLUDED' | 'INCLUDED' | 'LIVE';

export function parseShippingTiers(raw: unknown): ShippingTierRule[] {
  if (!Array.isArray(raw)) return [];
  const out: ShippingTierRule[] = [];
  for (const r of raw) {
    const row = r as Record<string, unknown>;
    const type = String(row.type || 'FULL').toUpperCase() as ShippingTierType;
    if (!['FULL', 'PERCENT', 'FREE', 'FLAT'].includes(type)) continue;
    out.push({
      min: Number(row.min ?? 0),
      max: row.max == null || row.max === '' ? null : Number(row.max),
      type,
      ...(row.value != null ? { value: Number(row.value) } : {}),
    });
  }
  return out.sort((a, b) => a.min - b.min);
}

export function defaultShippingTiers(): ShippingTierRule[] {
  return [
    { min: 0, max: 499.99, type: 'FULL' },
    { min: 500, max: 999.99, type: 'PERCENT', value: 50 },
    { min: 1000, max: null, type: 'FREE' },
  ];
}

export function calculateTieredShippingFee(params: {
  merchandiseAmount: number;
  baseFee: number;
  freeShippingMin: number;
  chargeMode: ShippingChargeMode;
  tiers?: ShippingTierRule[] | null;
}): {
  fee: number;
  baseFee: number;
  discountAmount: number;
  ruleApplied: ShippingTierRule | null;
  chargeMode: ShippingChargeMode;
} {
  const base = Math.max(0, Number(params.baseFee) || 0);
  const amount = Math.max(0, Number(params.merchandiseAmount) || 0);

  if (params.chargeMode === 'INCLUDED') {
    return {
      fee: 0,
      baseFee: base,
      discountAmount: base,
      ruleApplied: null,
      chargeMode: 'INCLUDED',
    };
  }

  const tiers = params.tiers?.length
    ? params.tiers
    : [
        {
          min: 0,
          max:
            Number(params.freeShippingMin) > 0
              ? Number(params.freeShippingMin) - 0.01
              : null,
          type: 'FULL' as const,
        },
        {
          min: Number(params.freeShippingMin) || 999999,
          max: null,
          type: 'FREE' as const,
        },
      ];

  const rule =
    tiers.find((t) => amount >= t.min && (t.max == null || amount <= t.max)) ??
    null;

  if (!rule) {
    const fee = amount >= Number(params.freeShippingMin) ? 0 : base;
    return {
      fee,
      baseFee: base,
      discountAmount: Math.max(0, base - fee),
      ruleApplied: null,
      chargeMode: 'EXCLUDED',
    };
  }

  let fee = base;
  if (rule.type === 'FREE') fee = 0;
  else if (rule.type === 'FULL') fee = base;
  else if (rule.type === 'FLAT') fee = Math.max(0, Number(rule.value ?? base));
  else if (rule.type === 'PERCENT') {
    const pct = Math.min(100, Math.max(0, Number(rule.value ?? 0)));
    fee = Math.round(((base * (100 - pct)) / 100) * 100) / 100;
  }

  return {
    fee: Math.max(0, fee),
    baseFee: base,
    discountAmount: Math.max(0, Math.round((base - fee) * 100) / 100),
    ruleApplied: rule,
    chargeMode: 'EXCLUDED',
  };
}

/** Convert store weight+unit to kg for Delhivery */
export function toWeightKg(weight: number | null | undefined, unit?: string | null) {
  const w = Number(weight ?? 0);
  if (w <= 0) return 0.5;
  const u = (unit || 'g').toLowerCase();
  if (u === 'kg' || u === 'kgs' || u === 'kilogram') return Math.max(0.1, w);
  if (u === 'g' || u === 'gm' || u === 'grams' || u === 'gram') {
    return Math.max(0.1, w / 1000);
  }
  return Math.max(0.1, w);
}

export function volumetricWeightKg(l?: number | null, w?: number | null, h?: number | null) {
  const L = Number(l ?? 0);
  const W = Number(w ?? 0);
  const H = Number(h ?? 0);
  if (L <= 0 || W <= 0 || H <= 0) return 0;
  // Delhivery typically uses /5000 for domestic
  return (L * W * H) / 5000;
}
