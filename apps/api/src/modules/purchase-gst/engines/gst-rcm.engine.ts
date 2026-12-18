import { GstTaxability, RegistrationType, SupplierType } from '@gumasta/database';
import type { ProductGstSnapshot, SupplierGstContext, TaxRuleSnapshot } from './gst-types';

export type RcmDecisionInput = {
  product: ProductGstSnapshot;
  supplier: SupplierGstContext;
  taxRule: TaxRuleSnapshot | null;
  /** Explicit user override — still requires product/rule support */
  forceRcm?: boolean;
  /** GST actually charged by supplier on invoice */
  supplierGstCharged: number;
};

/**
 * RCM is NEVER inferred from supplier type alone.
 * Requires: taxable product + applicable tax rule OR product default RCM flag + unregistered context.
 */
export function determineRcmApplicable(input: RcmDecisionInput): boolean {
  const { product, supplier, taxRule, forceRcm, supplierGstCharged } = input;

  if (product.taxability !== GstTaxability.TAXABLE) return false;
  if (product.gstRatePercent <= 0) return false;

  // Registered supplier charging GST → normal supply, not RCM
  if (supplier.registrationType === RegistrationType.REGISTERED && supplier.gstin) {
    if (supplierGstCharged > 0) return false;
  }

  // Composition dealers — inward supplies typically not normal ITC; RCM only if rule says so
  if (taxRule?.rcmApplicable === true) return true;

  if (forceRcm) {
    return product.defaultRcmApplicable || Boolean(taxRule?.rcmApplicable);
  }

  // Product-level RCM flag + unregistered/farmer without GST charge
  if (!product.defaultRcmApplicable) return false;

  const unregisteredLike =
    supplier.registrationType === RegistrationType.UNREGISTERED ||
    supplier.supplierType === SupplierType.FARMER_AGRICULTURIST ||
    supplier.supplierType === SupplierType.UNREGISTERED ||
    !supplier.gstin;

  return unregisteredLike && supplierGstCharged <= 0;
}
