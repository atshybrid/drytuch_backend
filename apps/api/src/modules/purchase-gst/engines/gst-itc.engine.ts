import {
  GstReturnClassification,
  GstTaxability,
  RegistrationType,
} from '@gumasta/database';
import type { SupplierGstContext } from './gst-types';

export type ItcDecisionInput = {
  supplier: SupplierGstContext;
  taxability: GstTaxability;
  rcmApplicable: boolean;
  taxRuleItcEligible: boolean;
  gstAmount: number;
  rcmGstAmount: number;
};

/**
 * ITC eligibility — separate from supplier type and RCM flag alone.
 */
export function determineItcEligible(input: ItcDecisionInput): boolean {
  const { supplier, taxability, rcmApplicable, taxRuleItcEligible, gstAmount, rcmGstAmount } =
    input;

  if (taxability !== GstTaxability.TAXABLE) return false;

  // Composition inward — blocked ITC
  if (supplier.registrationType === RegistrationType.COMPOSITION) return false;

  // RCM: ITC on self-assessed RCM tax (Table 4(A)(3))
  if (rcmApplicable) {
    return taxRuleItcEligible && rcmGstAmount > 0;
  }

  // Normal registered supplier ITC (Table 4(A)(5)) — requires supplier GSTIN + tax charged
  if (supplier.registrationType === RegistrationType.REGISTERED && supplier.gstin) {
    return gstAmount > 0;
  }

  return false;
}

export function classificationImpliesItc(classification: GstReturnClassification): boolean {
  return (
    classification === GstReturnClassification.RCM_INWARD ||
    classification === GstReturnClassification.NORMAL_REGISTERED_INWARD
  );
}
