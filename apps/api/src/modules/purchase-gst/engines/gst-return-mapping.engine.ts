import {
  GstReturnClassification,
  GstTaxability,
  Gstr2bStatus,
  RegistrationType,
} from '@gumasta/database';
import type { SupplierGstContext, TaxRuleSnapshot } from './gst-types';

export function mapTaxabilityToReturnClassification(
  taxability: GstTaxability,
): GstReturnClassification {
  switch (taxability) {
    case GstTaxability.EXEMPT:
      return GstReturnClassification.EXEMPT_INWARD;
    case GstTaxability.NIL_RATED:
      return GstReturnClassification.NIL_RATED_INWARD;
    case GstTaxability.NON_GST:
      return GstReturnClassification.NON_GST_INWARD;
    default:
      return GstReturnClassification.NORMAL_REGISTERED_INWARD;
  }
}

export function resolveReturnClassification(input: {
  taxability: GstTaxability;
  rcmApplicable: boolean;
  supplier: SupplierGstContext;
  taxRule: TaxRuleSnapshot | null;
}): { classification: GstReturnClassification; gstr3bTableMapping: string | null } {
  const { taxability, rcmApplicable, supplier, taxRule } = input;

  if (taxRule) {
    return {
      classification: taxRule.returnClassification,
      gstr3bTableMapping: taxRule.gstr3bTableMapping,
    };
  }

  if (taxability !== GstTaxability.TAXABLE) {
    const classification = mapTaxabilityToReturnClassification(taxability);
    return {
      classification,
      gstr3bTableMapping: 'Table 5',
    };
  }

  if (rcmApplicable) {
    return {
      classification: GstReturnClassification.RCM_INWARD,
      gstr3bTableMapping: '3.1(d)+4(A)(3)',
    };
  }

  if (supplier.registrationType === RegistrationType.REGISTERED && supplier.gstin) {
    return {
      classification: GstReturnClassification.NORMAL_REGISTERED_INWARD,
      gstr3bTableMapping: '4(A)(5)',
    };
  }

  return {
    classification: GstReturnClassification.NORMAL_UNREGISTERED_INWARD,
    gstr3bTableMapping: null,
  };
}

/** GSTR-2B is NOT created for unregistered purchases — only reconciliation status. */
export function resolveGstr2bStatus(input: {
  classification: GstReturnClassification;
  supplierGstin: string | null;
}): Gstr2bStatus {
  const { classification, supplierGstin } = input;

  if (classification === GstReturnClassification.NORMAL_REGISTERED_INWARD && supplierGstin) {
    return Gstr2bStatus.PENDING;
  }

  if (classification === GstReturnClassification.RCM_INWARD) {
    return Gstr2bStatus.PENDING;
  }

  return Gstr2bStatus.NOT_APPLICABLE;
}

export function gstr3bLabel(classification: GstReturnClassification): string {
  switch (classification) {
    case GstReturnClassification.RCM_INWARD:
      return '3.1(d) + 4(A)(3)';
    case GstReturnClassification.EXEMPT_INWARD:
    case GstReturnClassification.NIL_RATED_INWARD:
    case GstReturnClassification.NON_GST_INWARD:
      return 'Table 5';
    case GstReturnClassification.NORMAL_REGISTERED_INWARD:
      return '4(A)(5)';
    default:
      return 'Internal only';
  }
}
