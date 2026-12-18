import { GstTaxability, Prisma } from '@gumasta/database';
import type { ProductGstSnapshot } from './gst-types';

export function round2(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

type ClassificationRow = {
  id: string;
  hsnCode: string;
  gstRatePercent: Prisma.Decimal;
  taxability: GstTaxability;
  cessRatePercent: Prisma.Decimal;
  defaultRcmApplicable: boolean;
  taxRuleId: string | null;
  taxRule?: {
    id: string;
    version: number;
  } | null;
};

/** Resolve product GST classification for a transaction date — never from supplier type. */
export function mapClassificationRow(row: ClassificationRow): ProductGstSnapshot {
  return {
    classificationId: row.id,
    hsnCode: row.hsnCode,
    gstRatePercent: Number(row.gstRatePercent),
    taxability: row.taxability,
    cessRatePercent: Number(row.cessRatePercent),
    defaultRcmApplicable: row.defaultRcmApplicable,
    taxRuleId: row.taxRuleId,
    taxRuleVersion: row.taxRule?.version ?? null,
  };
}

/** Fallback from catalog master when no ProductGstClassification exists. */
export function fallbackFromCatalog(input: {
  hsnCode?: string | null;
  gstRatePercent?: number | null;
  taxability?: GstTaxability | null;
}): ProductGstSnapshot {
  const taxability = input.taxability ?? GstTaxability.TAXABLE;
  const gstRate =
    taxability === GstTaxability.TAXABLE ? Number(input.gstRatePercent ?? 18) : 0;
  return {
    hsnCode: input.hsnCode?.trim() || '0000',
    gstRatePercent: gstRate,
    taxability,
    cessRatePercent: 0,
    defaultRcmApplicable: false,
  };
}

export function isTaxableTaxability(taxability: GstTaxability) {
  return taxability === GstTaxability.TAXABLE;
}

export function taxabilityGstRate(taxability: GstTaxability, configuredRate: number) {
  if (!isTaxableTaxability(taxability)) return 0;
  return configuredRate;
}
